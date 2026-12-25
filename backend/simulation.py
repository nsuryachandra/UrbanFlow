"""
Discrete-time (1-second timestep) traffic simulation engine for UrbanFlow.
Uses Indian left-hand traffic conventions across a four-road intersection
(North, South, East, West) with an explicit four-phase conflict-free signal plan.
"""

from collections import deque
from typing import Dict, List, Optional, Tuple
import numpy as np

from models import CongestionThresholds, ROADS, RoadConfig, SignalConfig, SimulationRequest
from matrices import (
    add_queue_and_arrivals,
    build_initial_queue_matrix,
    build_turning_proportion_matrix,
    build_volume_vector,
    empty_matrix,
    multiply_volume_and_proportions,
    scalar_capacity,
    subtract_departures,
)

# Four conflict-free signal phases under Indian left-hand traffic:
# - Straight and left turns from opposite approaches do not cross.
# - Protected right-turn phases handle opposing right turns separately.
PHASE_DEFINITIONS = [
    {
        "key": "NS_STRAIGHT_LEFT",
        "label": "N/S Straight & Left",
        "movements": [(0, 1), (0, 2), (1, 0), (1, 3)],
        "roads": [0, 1],
        "turn_group": "straight_left",
    },
    {
        "key": "NS_RIGHT",
        "label": "N/S Protected Right",
        "movements": [(0, 3), (1, 2)],
        "roads": [0, 1],
        "turn_group": "right",
    },
    {
        "key": "EW_STRAIGHT_LEFT",
        "label": "E/W Straight & Left",
        "movements": [(2, 3), (2, 1), (3, 2), (3, 0)],
        "roads": [2, 3],
        "turn_group": "straight_left",
    },
    {
        "key": "EW_RIGHT",
        "label": "E/W Protected Right",
        "movements": [(2, 0), (3, 1)],
        "roads": [2, 3],
        "turn_group": "right",
    },
]


def classify_congestion(total_queue: int, thresholds: CongestionThresholds) -> str:
    """Classify simulation congestion level from total waiting vehicles."""
    if total_queue < thresholds.moderate:
        return "Free Flow"
    if total_queue < thresholds.heavy:
        return "Moderate"
    if total_queue < thresholds.severe:
        return "Heavy"
    return "Severe"


def build_signal_schedule(signal: SignalConfig) -> List[Dict]:
    """Build the ordered 4-phase schedule for one complete signal cycle."""
    green_durations = [
        signal.ns_straight_left_green,
        signal.ns_right_green,
        signal.ew_straight_left_green,
        signal.ew_right_green,
    ]
    schedule = []
    cursor = 0
    for idx, phase_def in enumerate(PHASE_DEFINITIONS):
        green = green_durations[idx]
        yellow = signal.yellow_duration
        all_red = signal.all_red_duration
        total = green + yellow + all_red
        schedule.append(
            {
                "phase_index": idx,
                "key": phase_def["key"],
                "label": phase_def["label"],
                "movements": phase_def["movements"],
                "roads": phase_def["roads"],
                "turn_group": phase_def["turn_group"],
                "start": cursor,
                "green_duration": green,
                "yellow_duration": yellow,
                "all_red_duration": all_red,
                "total_duration": total,
            }
        )
        cursor += total
    return schedule


def get_phase_state_at_second(second: int, schedule: List[Dict], cycle_duration: int) -> Dict:
    """Determine the active phase, signal color, remaining time, and road aspects at second t."""
    pos = second % cycle_duration
    active_entry = schedule[-1]
    for entry in schedule:
        if entry["start"] <= pos < entry["start"] + entry["total_duration"]:
            active_entry = entry
            break

    offset = pos - active_entry["start"]
    green_end = active_entry["green_duration"]
    yellow_end = green_end + active_entry["yellow_duration"]

    if offset < green_end:
        state = "green"
        state_remaining = green_end - offset
    elif offset < yellow_end:
        state = "yellow"
        state_remaining = yellow_end - offset
    else:
        state = "all_red"
        state_remaining = active_entry["total_duration"] - offset

    phase_remaining = active_entry["total_duration"] - offset
    next_entry = schedule[(active_entry["phase_index"] + 1) % len(schedule)]

    # Per-road signal aspects for visual display (straight_left and right)
    road_signals = {}
    for r_idx, r_name in enumerate(ROADS):
        sl_aspect = "red"
        r_aspect = "red"
        if r_idx in active_entry["roads"]:
            if active_entry["turn_group"] == "straight_left":
                sl_aspect = "green" if state == "green" else ("yellow" if state == "yellow" else "red")
            else:
                r_aspect = "green" if state == "green" else ("yellow" if state == "yellow" else "red")
        road_signals[r_name] = {
            "straight_left": sl_aspect,
            "right": r_aspect,
        }

    return {
        "phase_index": active_entry["phase_index"],
        "phase_key": active_entry["key"],
        "phase_label": active_entry["label"],
        "signal_state": state,
        "state_remaining": state_remaining,
        "phase_remaining": phase_remaining,
        "next_phase_label": next_entry["label"],
        "permitted_movements": active_entry["movements"] if state == "green" else [],
        "green_duration": active_entry["green_duration"],
        "road_signals": road_signals,
    }


def generate_arrival_schedule(
    roads: Dict[str, RoadConfig],
    duration_seconds: int,
    seed: int,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """
    Generate a reproducible 1-second arrival schedule (shape: duration x 4 x 4)
    from configured road demands and turning proportions.
    Returns (schedule, volumes, proportions, demand_matrix).
    """
    volumes = build_volume_vector(roads, duration_seconds)
    proportions = build_turning_proportion_matrix(roads)
    _, demand_matrix = multiply_volume_and_proportions(volumes, proportions)

    rng = np.random.default_rng(seed)
    arrival_schedule = np.zeros((duration_seconds, 4, 4), dtype=int)

    for i in range(4):
        for j in range(4):
            count = int(demand_matrix[i, j])
            if count <= 0:
                continue
            # Spread arrivals across the duration with slight jitter for natural spacing
            base_times = np.linspace(0, duration_seconds - 1, count, endpoint=False)
            jitter = rng.uniform(-0.8, 0.8, size=count)
            slots = np.clip(np.round(base_times + jitter).astype(int), 0, duration_seconds - 1)
            for s in slots:
                arrival_schedule[s, i, j] += 1

    return arrival_schedule, volumes, proportions, demand_matrix


def run_simulation(
    request: SimulationRequest,
    precomputed_arrivals: Optional[Tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]] = None,
    include_timeline: bool = True,
) -> Dict:
    """
    Run the complete discrete-time simulation and return metrics, events,
    and optional per-second matrix snapshots for playback and inspection.
    """
    duration = request.duration_seconds
    signal = request.signal
    schedule = build_signal_schedule(signal)
    cycle_duration = signal.cycle_duration

    if precomputed_arrivals is not None:
        arrival_schedule, volumes, proportions, demand_matrix = precomputed_arrivals
    else:
        arrival_schedule, volumes, proportions, demand_matrix = generate_arrival_schedule(
            request.roads, duration, request.seed
        )

    initial_queue = build_initial_queue_matrix(request.roads)
    queue = initial_queue.copy()

    # FIFO arrival-timestamp queues for each (i, j) movement
    fifo_queues: List[List[deque]] = [[deque() for _ in range(4)] for _ in range(4)]
    next_vehicle_id = 1
    initial_events: List[Dict] = []

    for i in range(4):
        for j in range(4):
            for _ in range(int(initial_queue[i, j])):
                vid = next_vehicle_id
                next_vehicle_id += 1
                fifo_queues[i][j].append((vid, 0))
                if include_timeline:
                    initial_events.append(
                        {
                            "vehicle_id": vid,
                            "time": 0,
                            "from_idx": i,
                            "to_idx": j,
                            "from_road": ROADS[i],
                            "to_road": ROADS[j],
                            "is_initial": True,
                        }
                    )

    # Fractional discharge capacity accumulator per incoming road
    road_credit = np.zeros(4, dtype=float)
    discharge_rates = np.array([request.roads[r].discharge_rate for r in ROADS], dtype=float)

    departed_waits: List[int] = []
    road_departed_waits: List[List[int]] = [[] for _ in range(4)]
    road_departures_count = [0, 0, 0, 0]
    road_arrivals_count = [0, 0, 0, 0]

    arrival_events: List[Dict] = list(initial_events)
    departure_events: List[Dict] = []
    steps: List[Dict] = []

    cumulative_arrivals = 0
    cumulative_departures = 0
    max_queue_total = int(queue.sum())
    max_road_queues = [int(queue[i].sum()) for i in range(4)]

    for second in range(duration):
        phase_info = get_phase_state_at_second(second, schedule, cycle_duration)
        permitted = phase_info["permitted_movements"]
        permitted_by_road: Dict[int, List[Tuple[int, int]]] = {0: [], 1: [], 2: [], 3: []}
        for i, j in permitted:
            permitted_by_road[i].append((i, j))

        # 1. Arrivals at this second
        arrivals = arrival_schedule[second]
        for i in range(4):
            for j in range(4):
                cnt = int(arrivals[i, j])
                if cnt > 0:
                    road_arrivals_count[i] += cnt
                    cumulative_arrivals += cnt
                    for _ in range(cnt):
                        vid = next_vehicle_id
                        next_vehicle_id += 1
                        fifo_queues[i][j].append((vid, second))
                        if include_timeline:
                            arrival_events.append(
                                {
                                    "vehicle_id": vid,
                                    "time": second,
                                    "from_idx": i,
                                    "to_idx": j,
                                    "from_road": ROADS[i],
                                    "to_road": ROADS[j],
                                    "is_initial": False,
                                }
                            )

        # 2. Matrix Addition: V = Q + A
        available = add_queue_and_arrivals(queue, arrivals)

        # 3. Calculate permitted capacity matrix C respecting fractional rates & shared road cap
        capacity = empty_matrix(dtype=int)
        for i in range(4):
            active_moves = permitted_by_road[i]
            if not active_moves:
                # Never accumulate unused discharge capacity during red/yellow/all-red
                road_credit[i] = 0.0
                continue

            road_credit[i] += discharge_rates[i]
            whole_cap = int(np.floor(road_credit[i]))
            road_credit[i] -= whole_cap

            if whole_cap <= 0:
                continue

            # Allocate available whole-vehicle capacity fairly to waiting permitted movements (FIFO)
            remaining_to_allocate = whole_cap
            temp_avail = {move: int(available[move[0], move[1]]) for move in active_moves}
            while remaining_to_allocate > 0:
                candidates = [m for m in active_moves if temp_avail[m] > 0]
                if not candidates:
                    break
                # Pick movement with earliest waiting vehicle, breaking ties by longest queue
                candidates.sort(
                    key=lambda m: (
                        fifo_queues[m[0]][m[1]][0][1] if fifo_queues[m[0]][m[1]] else second,
                        -temp_avail[m],
                        m[1],
                    )
                )
                chosen = candidates[0]
                capacity[chosen[0], chosen[1]] += 1
                temp_avail[chosen] -= 1
                remaining_to_allocate -= 1

        # 4. Matrix Subtraction: D = min(V, C), Q_next = V - D
        departures, next_queue = subtract_departures(available, capacity)

        # 5. Record FIFO departures & waiting times
        for i in range(4):
            for j in range(4):
                dep_cnt = int(departures[i, j])
                if dep_cnt > 0:
                    road_departures_count[i] += dep_cnt
                    cumulative_departures += dep_cnt
                    for _ in range(dep_cnt):
                        vid, arr_t = fifo_queues[i][j].popleft()
                        wait = second - arr_t
                        departed_waits.append(wait)
                        road_departed_waits[i].append(wait)
                        if include_timeline:
                            departure_events.append(
                                {
                                    "vehicle_id": vid,
                                    "time": second,
                                    "arrival_time": arr_t,
                                    "wait_seconds": wait,
                                    "from_idx": i,
                                    "to_idx": j,
                                    "from_road": ROADS[i],
                                    "to_road": ROADS[j],
                                }
                            )

        total_q = int(next_queue.sum())
        road_q = [int(next_queue[i].sum()) for i in range(4)]
        if total_q > max_queue_total:
            max_queue_total = total_q
        for idx in range(4):
            if road_q[idx] > max_road_queues[idx]:
                max_road_queues[idx] = road_q[idx]

        congestion = classify_congestion(total_q, request.thresholds)

        if include_timeline:
            # Scalar capacity preview for active green road(s)
            active_green_roads = (
                [ROADS[r] for r in PHASE_DEFINITIONS[phase_info["phase_index"]]["roads"]]
                if phase_info["signal_state"] == "green"
                else []
            )
            sample_rate = (
                float(discharge_rates[PHASE_DEFINITIONS[phase_info["phase_index"]]["roads"][0]])
                if active_green_roads
                else 0.0
            )
            steps.append(
                {
                    "t": second,
                    "phase_index": phase_info["phase_index"],
                    "phase_key": phase_info["phase_key"],
                    "phase_label": phase_info["phase_label"],
                    "signal_state": phase_info["signal_state"],
                    "state_remaining": phase_info["state_remaining"],
                    "phase_remaining": phase_info["phase_remaining"],
                    "next_phase_label": phase_info["next_phase_label"],
                    "road_signals": phase_info["road_signals"],
                    "queue_matrix": queue.tolist(),
                    "arrivals_matrix": arrivals.tolist(),
                    "available_matrix": available.tolist(),
                    "capacity_matrix": capacity.tolist(),
                    "departures_matrix": departures.tolist(),
                    "next_queue_matrix": next_queue.tolist(),
                    "total_queue": total_q,
                    "road_queues": {ROADS[i]: road_q[i] for i in range(4)},
                    "congestion_level": congestion,
                    "cumulative_arrivals": cumulative_arrivals,
                    "cumulative_departures": cumulative_departures,
                    "scalar_capacity_example": {
                        "discharge_rate": sample_rate,
                        "green_duration": phase_info["green_duration"],
                        "theoretical_capacity": scalar_capacity(sample_rate, phase_info["green_duration"]),
                    },
                }
            )

        queue = next_queue

    # 6. Compute waiting time metrics for BOTH departed and remaining queued vehicles
    remaining_waits: List[int] = []
    road_remaining_waits: List[List[int]] = [[] for _ in range(4)]
    for i in range(4):
        for j in range(4):
            for _, arr_t in fifo_queues[i][j]:
                w = duration - arr_t
                remaining_waits.append(w)
                road_remaining_waits[i].append(w)

    initial_total = int(initial_queue.sum())
    total_arrivals = int(arrival_schedule.sum())
    total_departures = cumulative_departures
    remaining_total = int(queue.sum())
    conservation_ok = (initial_total + total_arrivals) == (total_departures + remaining_total)

    departed_wait_sum = int(sum(departed_waits))
    remaining_wait_sum = int(sum(remaining_waits))
    total_accumulated_delay = departed_wait_sum + remaining_wait_sum

    avg_departed_wait = round(departed_wait_sum / len(departed_waits), 2) if departed_waits else 0.0
    avg_remaining_wait = round(remaining_wait_sum / len(remaining_waits), 2) if remaining_waits else 0.0
    all_waits_count = len(departed_waits) + len(remaining_waits)
    avg_overall_wait = round(total_accumulated_delay / all_waits_count, 2) if all_waits_count > 0 else 0.0
    max_wait = max(departed_waits + remaining_waits) if (departed_waits or remaining_waits) else 0

    road_metrics = {}
    for i, r_name in enumerate(ROADS):
        r_dep = road_departed_waits[i]
        r_rem = road_remaining_waits[i]
        r_all_sum = sum(r_dep) + sum(r_rem)
        r_all_cnt = len(r_dep) + len(r_rem)
        road_metrics[r_name] = {
            "initial_queue": int(initial_queue[i].sum()),
            "arrivals": road_arrivals_count[i],
            "departures": road_departures_count[i],
            "remaining_queue": int(queue[i].sum()),
            "max_queue": max_road_queues[i],
            "avg_departed_wait": round(sum(r_dep) / len(r_dep), 2) if r_dep else 0.0,
            "avg_remaining_wait": round(sum(r_rem) / len(r_rem), 2) if r_rem else 0.0,
            "avg_overall_wait": round(r_all_sum / r_all_cnt, 2) if r_all_cnt > 0 else 0.0,
            "accumulated_delay": int(r_all_sum),
            "max_wait": max(r_dep + r_rem) if (r_dep or r_rem) else 0,
        }

    most_congested_road = max(ROADS, key=lambda r: road_metrics[r]["remaining_queue"])
    final_congestion = classify_congestion(remaining_total, request.thresholds)

    summary = {
        "duration_seconds": duration,
        "cycle_duration": cycle_duration,
        "initial_vehicles": initial_total,
        "total_arrivals": total_arrivals,
        "total_departures": total_departures,
        "remaining_vehicles": remaining_total,
        "conservation_verified": conservation_ok,
        "avg_waiting_time": avg_departed_wait,
        "avg_remaining_wait": avg_remaining_wait,
        "avg_overall_wait": avg_overall_wait,
        "max_waiting_time": int(max_wait),
        "departed_delay_sum": departed_wait_sum,
        "remaining_delay_sum": remaining_wait_sum,
        "total_accumulated_delay": total_accumulated_delay,
        "max_queue_length": max_queue_total,
        "most_congested_road": most_congested_road if remaining_total > 0 else "None",
        "final_congestion_level": final_congestion,
        "throughput_per_minute": round((total_departures / duration) * 60.0, 2),
        "road_metrics": road_metrics,
    }

    result = {
        "roads": list(ROADS),
        "scenario_id": request.scenario_id,
        "scenario_name": request.scenario_name,
        "source_mode": request.source_mode,
        "source_meta": request.source_meta,
        "config": request.model_dump(),
        "matrices": {
            "volumes": volumes.tolist(),
            "proportions": proportions.tolist(),
            "demand_matrix": demand_matrix.tolist(),
            "initial_queue": initial_queue.tolist(),
            "final_queue": queue.tolist(),
        },
        "signal_schedule": schedule,
        "summary": summary,
    }

    if include_timeline:
        result["arrival_events"] = arrival_events
        result["departure_events"] = departure_events
        result["steps"] = steps

    return result
