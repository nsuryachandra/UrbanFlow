"""
Focused automated tests for UrbanFlow mathematics, simulation engine,
signal timing optimizer, and FastAPI endpoints.
"""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from main import app
from matrices import (
    add_queue_and_arrivals,
    build_turning_proportion_matrix,
    multiply_volume_and_proportions,
    scalar_capacity,
    subtract_departures,
)
from models import OptimizationRequest, RoadConfig, SignalConfig, SimulationRequest
from optimizer import compute_improvement_pct, run_comparison, run_timing_optimization
from simulation import generate_arrival_schedule, run_simulation

client = TestClient(app)


def make_roads(vpm=12.0, discharge=0.6, initial=0):
    return {
        "North": RoadConfig(vehicles_per_minute=vpm, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=discharge, initial_queue=initial),
        "South": RoadConfig(vehicles_per_minute=vpm, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=discharge, initial_queue=initial),
        "East": RoadConfig(vehicles_per_minute=vpm, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=discharge, initial_queue=initial),
        "West": RoadConfig(vehicles_per_minute=vpm, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=discharge, initial_queue=initial),
    }


def test_matrix_representation_and_zero_diagonal():
    roads = make_roads()
    p = build_turning_proportion_matrix(roads)
    assert p.shape == (4, 4)
    assert np.allclose(np.diag(p), 0.0)
    assert np.allclose(p.sum(axis=1), 1.0)


def test_matrix_addition_and_subtraction():
    q = np.array([[0, 4, 2, 1], [3, 0, 1, 2], [2, 1, 0, 5], [1, 2, 4, 0]])
    a = np.array([[0, 2, 1, 0], [1, 0, 0, 1], [0, 1, 0, 2], [0, 0, 1, 0]])
    c = np.array([[0, 3, 2, 0], [2, 0, 0, 1], [0, 0, 0, 0], [0, 0, 0, 0]])

    available = add_queue_and_arrivals(q, a)
    assert available.shape == (4, 4)
    assert available[0, 1] == 6

    departures, next_q = subtract_departures(available, c)
    assert departures[0, 1] == 3
    assert next_q[0, 1] == 3
    assert (next_q >= 0).all()
    assert (departures <= available).all()


def test_scalar_multiplication_and_matrix_multiplication():
    assert scalar_capacity(0.5, 30) == 15.0
    roads = make_roads()
    p = build_turning_proportion_matrix(roads)
    volumes = np.array([100.0, 80.0, 120.0, 90.0])
    flow_float, flow_int = multiply_volume_and_proportions(volumes, p)
    assert flow_float.shape == (4, 4)
    assert flow_int.shape == (4, 4)
    assert np.all(np.diag(flow_int) == 0)
    assert list(flow_int.sum(axis=1)) == [100, 80, 120, 90]


def test_simulation_conservation_and_fifo_waits():
    req = SimulationRequest(roads=make_roads(vpm=15.0, discharge=0.6, initial=4), duration_seconds=180, seed=42)
    res = run_simulation(req, include_timeline=True)
    summ = res["summary"]

    assert summ["conservation_verified"] is True
    assert summ["initial_vehicles"] + summ["total_arrivals"] == summ["total_departures"] + summ["remaining_vehicles"]
    assert len(res["steps"]) == 180
    assert all(s["total_queue"] >= 0 for s in res["steps"])

    # Verify departure events have consistent non-negative waiting time and no duplicate vehicle IDs
    dep_ids = [e["vehicle_id"] for e in res["departure_events"]]
    assert len(dep_ids) == len(set(dep_ids))
    for ev in res["departure_events"]:
        assert ev["wait_seconds"] == ev["time"] - ev["arrival_time"]
        assert ev["wait_seconds"] >= 0


def test_fractional_discharge_rate_and_no_red_departures():
    # Rate 0.5 veh/s -> should allow 1 vehicle every 2 green seconds, 0 during yellow/all_red
    roads = make_roads(vpm=0.0, discharge=0.5, initial=20)
    signal = SignalConfig(
        ns_straight_left_green=10,
        ns_right_green=6,
        ew_straight_left_green=10,
        ew_right_green=6,
        yellow_duration=3,
        all_red_duration=2,
    )
    req = SimulationRequest(roads=roads, signal=signal, duration_seconds=42, seed=1)
    res = run_simulation(req, include_timeline=True)

    for step in res["steps"]:
        dep_mat = np.array(step["departures_matrix"])
        if step["signal_state"] != "green":
            assert dep_mat.sum() == 0
        # Phase 0 (t=0..9): only North & South straight/left can depart
        if step["phase_index"] == 0 and step["signal_state"] == "green":
            assert dep_mat[2].sum() == 0 and dep_mat[3].sum() == 0
            assert dep_mat[0].sum() <= 1 and dep_mat[1].sum() <= 1


def test_zero_traffic_demand():
    req = SimulationRequest(roads=make_roads(vpm=0.0, initial=0), duration_seconds=60, seed=5)
    res = run_simulation(req)
    summ = res["summary"]
    assert summ["total_arrivals"] == 0
    assert summ["total_departures"] == 0
    assert summ["remaining_vehicles"] == 0
    assert summ["avg_waiting_time"] == 0.0
    assert summ["final_congestion_level"] == "Free Flow"


def test_reproducible_arrivals_across_signal_timings():
    roads = make_roads(vpm=18.0, initial=5)
    sched_a, _, _, _ = generate_arrival_schedule(roads, 120, seed=99)
    sched_b, _, _, _ = generate_arrival_schedule(roads, 120, seed=99)
    assert np.array_equal(sched_a, sched_b)


def test_optimization_and_comparison_honesty():
    # Heavily skewed North-South traffic with bad initial EW-biased signal
    roads = {
        "North": RoadConfig(vehicles_per_minute=26, left_pct=15, straight_pct=65, right_pct=20, discharge_rate=0.7, initial_queue=8),
        "South": RoadConfig(vehicles_per_minute=22, left_pct=15, straight_pct=65, right_pct=20, discharge_rate=0.7, initial_queue=6),
        "East": RoadConfig(vehicles_per_minute=6, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=0.65, initial_queue=1),
        "West": RoadConfig(vehicles_per_minute=6, left_pct=25, straight_pct=50, right_pct=25, discharge_rate=0.65, initial_queue=1),
    }
    bad_signal = SignalConfig(ns_straight_left_green=12, ns_right_green=10, ew_straight_left_green=32, ew_right_green=10)
    sim_req = SimulationRequest(roads=roads, signal=bad_signal, duration_seconds=180, seed=7)
    opt_res = run_timing_optimization(OptimizationRequest(simulation=sim_req, step_seconds=5, min_green=10, max_candidates=30))

    assert opt_res["tested_count"] >= 4
    assert opt_res["improved"] is True
    assert opt_res["recommended_summary"]["total_accumulated_delay"] < opt_res["baseline_summary"]["total_accumulated_delay"]

    rec_signal = SignalConfig(**opt_res["recommended_signal"])
    comp = run_comparison(sim_req, rec_signal)
    assert comp["baseline"]["summary"]["total_arrivals"] == comp["recommended"]["summary"]["total_arrivals"]

    # Safe zero-baseline improvement check
    assert compute_improvement_pct(0.0, 0.0, lower_is_better=True) == 0.0
    assert compute_improvement_pct(100.0, 120.0, lower_is_better=True) == -20.0


def test_api_endpoints_and_validation_errors():
    assert client.get("/api/v1/health").status_code == 200
    scen_resp = client.get("/api/v1/scenarios")
    assert scen_resp.status_code == 200
    scenarios = scen_resp.json()["scenarios"]
    assert len(scenarios) == 7

    # Invalid turning sum -> 422
    bad_payload = scenarios[0].copy()
    bad_payload["roads"] = dict(bad_payload["roads"])
    bad_payload["roads"]["North"] = {
        "vehicles_per_minute": 10,
        "left_pct": 50,
        "straight_pct": 40,
        "right_pct": 20,
        "discharge_rate": 0.6,
        "initial_queue": 0,
    }
    assert client.post("/api/v1/simulation/run", json=bad_payload).status_code == 422

    # Valid simulation run
    good_resp = client.post("/api/v1/simulation/run", json=scenarios[0])
    assert good_resp.status_code == 200
    assert good_resp.json()["summary"]["conservation_verified"] is True

    # Matrix calculation endpoint
    mat_resp = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [60, 40, 50, 30],
            "proportions": [
                [0, 0.5, 0.25, 0.25],
                [0.5, 0, 0.25, 0.25],
                [0.25, 0.25, 0, 0.5],
                [0.25, 0.25, 0.5, 0],
            ],
            "queue": [[0, 3, 1, 2], [2, 0, 1, 1], [1, 2, 0, 3], [1, 1, 2, 0]],
            "arrivals": [[0, 1, 0, 1], [1, 0, 0, 0], [0, 1, 0, 1], [0, 0, 1, 0]],
            "capacity": [[0, 2, 1, 0], [2, 0, 1, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
            "discharge_rate": 0.6,
            "green_duration": 25,
        },
    )
    assert mat_resp.status_code == 200
    assert mat_resp.json()["scalar_multiplication"]["theoretical_capacity"] == 15.0
