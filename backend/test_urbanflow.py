"""
Focused automated tests for UrbanFlow mathematics, simulation engine,
signal timing optimizer, and FastAPI endpoints.
"""

import numpy as np
import pytest
from fastapi.testclient import TestClient

from dataset import (
    DEFAULT_DIRECTIONAL_DISTRIBUTION,
    DEFAULT_TURNING_DISTRIBUTION,
    DatasetUnavailableError,
    NORMALIZATION_HOURS,
    get_dataset,
    get_historical_observation,
    parse_dataset_csv,
    resolve_dataset_path,
)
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


def test_historical_dataset_loading_and_dependent_options():
    dataset = get_dataset()
    assert dataset["total_records"] == 8936
    assert len(dataset["areas"]) == 8

    opts_resp = client.get("/api/v1/dataset/options")
    assert opts_resp.status_code == 200
    opts = opts_resp.json()
    assert opts["total_records"] == 8936
    assert opts["selected_area"] in opts["areas"]
    assert opts["selected_road"] in opts["roads"]
    assert len(opts["dates"]) > 0

    # Dependent filtering: Indiranagar -> 100 Feet Road, CMH Road
    ind_resp = client.get("/api/v1/dataset/options", params={"area": "Indiranagar"})
    assert ind_resp.status_code == 200
    assert ind_resp.json()["roads"] == ["100 Feet Road", "CMH Road"]

    # Invalid area / road returns 404
    assert client.get("/api/v1/dataset/options", params={"area": "Unknown Area"}).status_code == 404
    assert client.get("/api/v1/dataset/options", params={"area": "Indiranagar", "road": "Invalid Road"}).status_code == 404
    assert client.get(
        "/api/v1/dataset/observation",
        params={"area": "Indiranagar", "road": "100 Feet Road", "date": "1999-01-01"},
    ).status_code == 404


def test_historical_normalization_and_simulation_integration():
    # Inspect actual sample record: Indiranagar / 100 Feet Road / 2022-01-01 (Volume = 50590)
    obs_resp = client.get(
        "/api/v1/dataset/observation",
        params={"area": "Indiranagar", "road": "100 Feet Road", "date": "2022-01-01"},
    )
    assert obs_resp.status_code == 200
    payload = obs_resp.json()
    obs = payload["observation"]
    derived = payload["derived_inputs"]

    assert obs["traffic_volume"] == 50590.0
    expected_hourly = 50590.0 / NORMALIZATION_HOURS
    expected_total_vpm = expected_hourly / 60.0
    assert round(sum(DEFAULT_DIRECTIONAL_DISTRIBUTION.values()), 6) == 1.0
    assert (
        DEFAULT_TURNING_DISTRIBUTION["left_pct"]
        + DEFAULT_TURNING_DISTRIBUTION["straight_pct"]
        + DEFAULT_TURNING_DISTRIBUTION["right_pct"]
    ) == 100.0
    assert abs(derived["estimated_hourly_volume"] - round(expected_hourly, 2)) <= 0.02
    assert abs(sum(r["vehicles_per_minute"] for r in derived["roads"].values()) - expected_total_vpm) <= 0.01

    # Compare low vs high traffic volume records in actual simulation
    sim_high = client.post(
        "/api/v1/simulation/run",
        json={
            "roads": derived["roads"],
            "signal": derived["signal"],
            "duration_seconds": derived["duration_seconds"],
            "source_mode": "historical",
            "source_meta": {"area": obs["area"], "road": obs["road"], "date": obs["date"]},
        },
    )
    assert sim_high.status_code == 200
    high_data = sim_high.json()
    assert high_data["source_mode"] == "historical"
    assert high_data["summary"]["conservation_verified"] is True

    # Pick an actual low-volume record dynamically from Electronic City / Hosur Road
    ec_opts = client.get(
        "/api/v1/dataset/options",
        params={"area": "Electronic City", "road": "Hosur Road"},
    ).json()
    low_obs = get_historical_observation("Electronic City", "Hosur Road", ec_opts["default_date"])
    sim_low = client.post(
        "/api/v1/simulation/run",
        json={
            "roads": low_obs["derived_inputs"]["roads"],
            "signal": low_obs["derived_inputs"]["signal"],
            "duration_seconds": low_obs["derived_inputs"]["duration_seconds"],
            "source_mode": "historical",
        },
    )
    assert sim_low.status_code == 200
    low_data = sim_low.json()
    assert low_data["summary"]["conservation_verified"] is True
    assert high_data["summary"]["total_arrivals"] != low_data["summary"]["total_arrivals"]


def test_dataset_duplicates_malformed_and_missing_file(tmp_path):
    # Missing file check
    with pytest.raises(DatasetUnavailableError):
        resolve_dataset_path(tmp_path / "missing.csv")

    # Duplicate combination + malformed row handling
    sample_csv = tmp_path / "sample.csv"
    sample_csv.write_text(
        "Date,Area Name,Road/Intersection Name,Traffic Volume,Average Speed,Travel Time Index,Congestion Level,Road Capacity Utilization,Incident Reports,Weather Conditions,Roadwork and Construction Activity,Pedestrian and Cyclist Count\n"
        "2024-01-01,TestArea,TestRoad,14400,40.0,1.2,55.0,60.0,1,Clear,No,12\n"
        "2024-01-01,TestArea,TestRoad,28800,25.0,1.8,85.0,90.0,2,Rain,Yes,18\n"
        "2024-01-02,TestArea,TestRoad,BAD_NUM,30.0,1.5,50.0,50.0,0,Clear,No,10\n",
        encoding="utf-8",
    )
    parsed = parse_dataset_csv(sample_csv)
    assert parsed["total_records"] == 2
    assert parsed["malformed_rows_skipped"] == 1
    matches = parsed["records_by_key"][("TestArea", "TestRoad", "2024-01-01")]
    assert len(matches) == 2
    assert matches[0]["traffic_volume"] == 14400.0
    assert matches[1]["traffic_volume"] == 28800.0


def test_optimization_and_comparison_preserve_source_metadata():
    payload = {
        "roads": {
            "North": {"vehicles_per_minute": 24, "left_pct": 25, "straight_pct": 50, "right_pct": 25},
            "South": {"vehicles_per_minute": 24, "left_pct": 25, "straight_pct": 50, "right_pct": 25},
            "East": {"vehicles_per_minute": 14, "left_pct": 25, "straight_pct": 50, "right_pct": 25},
            "West": {"vehicles_per_minute": 14, "left_pct": 25, "straight_pct": 50, "right_pct": 25},
        },
        "signal": {"ns_sl": 20, "ns_r": 10, "ew_sl": 20, "ew_r": 10},
        "duration_seconds": 120,
        "seed": 42,
        "source_mode": "historical",
        "source_meta": {
            "area": "Indiranagar",
            "road": "100 Feet Road",
            "date": "2022-01-01",
            "traffic_volume": 50590.0,
        },
    }

    opt_res = client.post("/api/v1/optimization/run", json={"simulation": payload})
    assert opt_res.status_code == 200
    opt_data = opt_res.json()

    comp_res = client.post(
        "/api/v1/comparison/run",
        json={
            "baseline": payload,
            "recommended_signal": opt_data["recommended_signal"],
        },
    )
    assert comp_res.status_code == 200
    comp_data = comp_res.json()
    assert comp_data["baseline"]["source_mode"] == "historical"
    assert comp_data["baseline"]["source_meta"]["road"] == "100 Feet Road"
    assert comp_data["recommended"]["source_mode"] == "historical"
    assert comp_data["recommended"]["source_meta"] == payload["source_meta"]


def test_matrix_calculation_validation_and_zero_volumes():
    valid_props = [
        [0.0, 0.5, 0.25, 0.25],
        [0.5, 0.0, 0.25, 0.25],
        [0.25, 0.25, 0.0, 0.5],
        [0.25, 0.25, 0.5, 0.0],
    ]
    zeros_4x4 = [[0, 0, 0, 0] for _ in range(4)]

    # Valid zero-traffic scenario must succeed
    zero_res = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [0, 0, 0, 0],
            "proportions": valid_props,
            "queue": zeros_4x4,
            "arrivals": zeros_4x4,
            "capacity": zeros_4x4,
        },
    )
    assert zero_res.status_code == 200

    # Negative volumes rejected
    neg_vol = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [-5, 10, 10, 10],
            "proportions": valid_props,
            "queue": zeros_4x4,
            "arrivals": zeros_4x4,
            "capacity": zeros_4x4,
        },
    )
    assert neg_vol.status_code == 422

    # Proportions not summing to 1.0 rejected
    bad_sum_props = [
        [0.0, 0.2, 0.2, 0.2],
        [0.5, 0.0, 0.25, 0.25],
        [0.25, 0.25, 0.0, 0.5],
        [0.25, 0.25, 0.5, 0.0],
    ]
    bad_sum = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [10, 10, 10, 10],
            "proportions": bad_sum_props,
            "queue": zeros_4x4,
            "arrivals": zeros_4x4,
            "capacity": zeros_4x4,
        },
    )
    assert bad_sum.status_code == 422

    # Negative proportions rejected
    neg_props = [
        [0.0, -0.1, 0.6, 0.5],
        [0.5, 0.0, 0.25, 0.25],
        [0.25, 0.25, 0.0, 0.5],
        [0.25, 0.25, 0.5, 0.0],
    ]
    neg_p = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [10, 10, 10, 10],
            "proportions": neg_props,
            "queue": zeros_4x4,
            "arrivals": zeros_4x4,
            "capacity": zeros_4x4,
        },
    )
    assert neg_p.status_code == 422

    # Wrong matrix dimension rejected
    bad_dim = client.post(
        "/api/v1/matrices/calculate",
        json={
            "volumes": [10, 10, 10, 10],
            "proportions": valid_props,
            "queue": [[0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
            "arrivals": zeros_4x4,
            "capacity": zeros_4x4,
        },
    )
    assert bad_dim.status_code == 422


def test_dataset_empty_csv_and_recovery(tmp_path):
    empty_csv = tmp_path / "empty.csv"
    empty_csv.write_text(
        "Date,Area Name,Road/Intersection Name,Traffic Volume,Average Speed,Travel Time Index,Congestion Level,Road Capacity Utilization,Incident Reports,Weather Conditions,Roadwork and Construction Activity,Pedestrian and Cyclist Count\n",
        encoding="utf-8",
    )
    with pytest.raises(DatasetUnavailableError):
        parse_dataset_csv(empty_csv)

    # Confirm default production dataset recovers and loads normally after error checks
    opts = client.get("/api/v1/dataset/options")
    assert opts.status_code == 200
    assert opts.json()["total_records"] > 0
