"""
Signal timing comparison and recommendation engine for UrbanFlow.
Uses straightforward Python loops to evaluate valid green-time allocations
in 5-second increments under identical traffic arrivals and initial queues.
"""

from typing import Dict, List, Tuple

from models import OptimizationRequest, SignalConfig, SimulationRequest
from simulation import generate_arrival_schedule, run_simulation


def compute_improvement_pct(baseline_val: float, recommended_val: float, lower_is_better: bool = True) -> float:
    """
    Calculate percentage improvement safely, returning 0.0 when baseline is 0.
    Negative values honestly indicate worse performance.
    """
    if baseline_val == 0:
        if recommended_val == 0:
            return 0.0
        return -100.0 if lower_is_better else 100.0
    if lower_is_better:
        return round(((baseline_val - recommended_val) / baseline_val) * 100.0, 2)
    return round(((recommended_val - baseline_val) / baseline_val) * 100.0, 2)


def generate_candidate_signals(
    base_signal: SignalConfig,
    step_seconds: int = 5,
    min_green: int = 10,
    max_candidates: int = 36,
) -> List[SignalConfig]:
    """
    Generate valid alternative 4-phase green allocations preserving total green budget
    (and thus total cycle length) in step_seconds increments.
    """
    total_green = (
        base_signal.ns_straight_left_green
        + base_signal.ns_right_green
        + base_signal.ew_straight_left_green
        + base_signal.ew_right_green
    )

    # Ensure min_green is feasible for the current total_green budget
    effective_min = min(min_green, total_green // 4)
    effective_min = max(effective_min, 5)

    # Split budget across main (straight+left) and protected right phases
    candidates: List[Tuple[int, int, int, int]] = []
    seen = set()

    # Keep protected right turns reasonable (between effective_min and 35s) while
    # reallocating green time between NS and EW approaches.
    right_min = max(5, min(effective_min, base_signal.ns_right_green, base_signal.ew_right_green))
    right_options = list(range(right_min, min(36, total_green - 2 * effective_min) + 1, step_seconds))
    if base_signal.ns_right_green not in right_options:
        right_options.append(base_signal.ns_right_green)
    if base_signal.ew_right_green not in right_options:
        right_options.append(base_signal.ew_right_green)
    right_options = sorted(set(right_options))

    for ns_r in right_options:
        for ew_r in right_options:
            remaining_for_sl = total_green - ns_r - ew_r
            if remaining_for_sl < 2 * effective_min:
                continue
            for ns_sl in range(effective_min, remaining_for_sl - effective_min + 1, step_seconds):
                ew_sl = remaining_for_sl - ns_sl
                if ew_sl < effective_min or ew_sl > 120 or ns_sl > 120:
                    continue
                combo = (ns_sl, ns_r, ew_sl, ew_r)
                if combo not in seen:
                    seen.add(combo)
                    candidates.append(combo)

    # Prioritize candidates near the current configuration + balanced/skewed ratios
    base_tuple = (
        base_signal.ns_straight_left_green,
        base_signal.ns_right_green,
        base_signal.ew_straight_left_green,
        base_signal.ew_right_green,
    )
    if base_tuple not in seen:
        candidates.insert(0, base_tuple)

    # Evenly sample up to max_candidates if there are many combinations
    if len(candidates) > max_candidates:
        step = len(candidates) / max_candidates
        sampled = [candidates[int(i * step)] for i in range(max_candidates)]
        if base_tuple not in sampled:
            sampled[0] = base_tuple
        candidates = sampled

    result: List[SignalConfig] = []
    for ns_sl, ns_r, ew_sl, ew_r in candidates:
        result.append(
            SignalConfig(
                ns_straight_left_green=ns_sl,
                ns_right_green=ns_r,
                ew_straight_left_green=ew_sl,
                ew_right_green=ew_r,
                yellow_duration=base_signal.yellow_duration,
                all_red_duration=base_signal.all_red_duration,
            )
        )
    return result


def selection_score(summary: Dict) -> Tuple[int, int, int, float]:
    """
    Transparent lexicographic ranking key (lower tuple is better):
    1. Lower total accumulated queue delay (departed + remaining)
    2. Fewer remaining vehicles in queue
    3. Higher total departures (negated)
    4. Lower overall average waiting time
    """
    return (
        summary["total_accumulated_delay"],
        summary["remaining_vehicles"],
        -summary["total_departures"],
        summary["avg_overall_wait"],
    )


def build_comparison_metrics(baseline_summary: Dict, recommended_summary: Dict) -> Dict:
    """Compute honest side-by-side comparison metrics between two simulation runs."""
    return {
        "avg_waiting_time": {
            "baseline": baseline_summary["avg_waiting_time"],
            "recommended": recommended_summary["avg_waiting_time"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["avg_waiting_time"],
                recommended_summary["avg_waiting_time"],
                lower_is_better=True,
            ),
        },
        "total_accumulated_delay": {
            "baseline": baseline_summary["total_accumulated_delay"],
            "recommended": recommended_summary["total_accumulated_delay"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["total_accumulated_delay"],
                recommended_summary["total_accumulated_delay"],
                lower_is_better=True,
            ),
        },
        "max_queue_length": {
            "baseline": baseline_summary["max_queue_length"],
            "recommended": recommended_summary["max_queue_length"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["max_queue_length"],
                recommended_summary["max_queue_length"],
                lower_is_better=True,
            ),
        },
        "remaining_vehicles": {
            "baseline": baseline_summary["remaining_vehicles"],
            "recommended": recommended_summary["remaining_vehicles"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["remaining_vehicles"],
                recommended_summary["remaining_vehicles"],
                lower_is_better=True,
            ),
        },
        "total_departures": {
            "baseline": baseline_summary["total_departures"],
            "recommended": recommended_summary["total_departures"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["total_departures"],
                recommended_summary["total_departures"],
                lower_is_better=False,
            ),
        },
        "cycle_duration": {
            "baseline": baseline_summary["cycle_duration"],
            "recommended": recommended_summary["cycle_duration"],
            "improvement_pct": compute_improvement_pct(
                baseline_summary["cycle_duration"],
                recommended_summary["cycle_duration"],
                lower_is_better=True,
            ),
        },
    }


def run_timing_optimization(request: OptimizationRequest) -> Dict:
    """
    Evaluate baseline and valid candidate signal timings under identical arrivals.
    Returns full tested alternatives table and best-performing tested configuration.
    """
    sim_req = request.simulation
    precomputed = generate_arrival_schedule(
        sim_req.roads, sim_req.duration_seconds, sim_req.seed
    )

    baseline_result = run_simulation(sim_req, precomputed_arrivals=precomputed, include_timeline=False)
    baseline_summary = baseline_result["summary"]
    baseline_score = selection_score(baseline_summary)

    candidates = generate_candidate_signals(
        sim_req.signal,
        step_seconds=request.step_seconds,
        min_green=request.min_green,
        max_candidates=request.max_candidates,
    )

    tested_results: List[Dict] = []
    best_signal = sim_req.signal
    best_summary = baseline_summary
    best_score = baseline_score

    for idx, candidate in enumerate(candidates):
        cand_req = SimulationRequest(
            roads=sim_req.roads,
            signal=candidate,
            duration_seconds=sim_req.duration_seconds,
            seed=sim_req.seed,
            thresholds=sim_req.thresholds,
            scenario_id=sim_req.scenario_id,
            scenario_name=sim_req.scenario_name,
            source_mode=sim_req.source_mode,
            source_meta=sim_req.source_meta,
        )
        res = run_simulation(cand_req, precomputed_arrivals=precomputed, include_timeline=False)
        summ = res["summary"]
        score = selection_score(summ)

        is_baseline = (
            candidate.ns_straight_left_green == sim_req.signal.ns_straight_left_green
            and candidate.ns_right_green == sim_req.signal.ns_right_green
            and candidate.ew_straight_left_green == sim_req.signal.ew_straight_left_green
            and candidate.ew_right_green == sim_req.signal.ew_right_green
        )

        tested_results.append(
            {
                "candidate_id": idx + 1,
                "is_baseline": is_baseline,
                "signal": candidate.model_dump(),
                "cycle_duration": candidate.cycle_duration,
                "total_accumulated_delay": summ["total_accumulated_delay"],
                "avg_waiting_time": summ["avg_waiting_time"],
                "avg_overall_wait": summ["avg_overall_wait"],
                "remaining_vehicles": summ["remaining_vehicles"],
                "total_departures": summ["total_departures"],
                "max_queue_length": summ["max_queue_length"],
                "delay_improvement_pct": compute_improvement_pct(
                    baseline_summary["total_accumulated_delay"],
                    summ["total_accumulated_delay"],
                    lower_is_better=True,
                ),
            }
        )

        if score < best_score:
            best_score = score
            best_signal = candidate
            best_summary = summ

    improved = best_score < baseline_score
    if not improved:
        best_signal = sim_req.signal
        best_summary = baseline_summary
        note = (
            "No tested alternative improved the primary delay metric; "
            "existing configuration performs best among tested alternatives."
        )
    else:
        note = "Best performing configuration among tested alternatives."

    tested_results.sort(
        key=lambda item: (
            item["total_accumulated_delay"],
            item["remaining_vehicles"],
            -item["total_departures"],
        )
    )

    return {
        "methodology_label": note,
        "improved": improved,
        "tested_count": len(tested_results),
        "baseline_signal": sim_req.signal.model_dump(),
        "recommended_signal": best_signal.model_dump(),
        "baseline_summary": baseline_summary,
        "recommended_summary": best_summary,
        "comparison_metrics": build_comparison_metrics(baseline_summary, best_summary),
        "tested_alternatives": tested_results,
    }


def run_comparison(baseline_req: SimulationRequest, recommended_signal: SignalConfig) -> Dict:
    """Run synchronized baseline and recommended simulations with identical arrivals."""
    precomputed = generate_arrival_schedule(
        baseline_req.roads, baseline_req.duration_seconds, baseline_req.seed
    )
    baseline_sim = run_simulation(
        baseline_req, precomputed_arrivals=precomputed, include_timeline=True
    )
    rec_req = SimulationRequest(
        roads=baseline_req.roads,
        signal=recommended_signal,
        duration_seconds=baseline_req.duration_seconds,
        seed=baseline_req.seed,
        thresholds=baseline_req.thresholds,
        scenario_id=baseline_req.scenario_id,
        scenario_name=baseline_req.scenario_name,
        source_mode=baseline_req.source_mode,
        source_meta=baseline_req.source_meta,
    )
    recommended_sim = run_simulation(
        rec_req, precomputed_arrivals=precomputed, include_timeline=True
    )

    return {
        "baseline": baseline_sim,
        "recommended": recommended_sim,
        "comparison_metrics": build_comparison_metrics(
            baseline_sim["summary"], recommended_sim["summary"]
        ),
    }
