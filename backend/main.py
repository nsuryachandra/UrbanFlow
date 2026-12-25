"""
FastAPI entrypoint for UrbanFlow.
Provides traffic validation, matrix calculations, discrete-time simulation,
scenario loading, timing optimization, and synchronized before/after comparison.
"""

import json
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from dataset import (
    DatasetUnavailableError,
    ObservationNotFoundError,
    get_dataset,
    get_dataset_options,
    get_historical_observation,
)

from matrices import (
    build_turning_proportion_matrix,
    build_volume_vector,
    calculate_all_matrix_operations,
    multiply_volume_and_proportions,
)
from models import (
    ComparisonRequest,
    MatrixCalculationRequest,
    OptimizationRequest,
    ROADS,
    SimulationRequest,
)
from optimizer import run_comparison, run_timing_optimization
from simulation import build_signal_schedule, run_simulation

BASE_DIR = Path(__file__).resolve().parent
SCENARIOS_PATH = BASE_DIR / "scenarios.json"

app = FastAPI(
    title="UrbanFlow API",
    description="Matrix-Based Traffic Congestion Analysis and Signal Timing Simulator",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def load_scenarios() -> List[Dict]:
    """Load predefined simulated scenarios from scenarios.json."""
    with SCENARIOS_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


@app.get("/api/v1/health")
def health_check() -> Dict:
    """Report backend readiness, dataset availability, and supported road order."""
    dataset_ready = False
    dataset_records = 0
    dataset_error = None
    try:
        ds = get_dataset()
        dataset_ready = True
        dataset_records = ds["total_records"]
    except DatasetUnavailableError as exc:
        dataset_error = str(exc)

    return {
        "status": "ok",
        "service": "UrbanFlow Simulation Engine",
        "roads": list(ROADS),
        "timestep_seconds": 1,
        "dataset_ready": dataset_ready,
        "dataset_records": dataset_records,
        "dataset_error": dataset_error,
    }


@app.get("/api/v1/scenarios")
def list_scenarios() -> Dict:
    """Return all predefined simulated traffic scenarios."""
    scenarios = load_scenarios()
    return {"scenarios": scenarios, "count": len(scenarios)}


@app.get("/api/v1/scenarios/{scenario_id}")
def get_scenario(scenario_id: str) -> Dict:
    """Return a single predefined scenario by ID."""
    for scenario in load_scenarios():
        if scenario["id"] == scenario_id:
            return scenario
    raise HTTPException(status_code=404, detail=f"Scenario '{scenario_id}' not found.")


@app.post("/api/v1/traffic/validate")
def validate_traffic_config(request: SimulationRequest) -> Dict:
    """Validate traffic demand, turning splits, and signal timing configuration."""
    volumes = build_volume_vector(request.roads, request.duration_seconds)
    proportions = build_turning_proportion_matrix(request.roads)
    flow_float, demand_matrix = multiply_volume_and_proportions(volumes, proportions)
    schedule = build_signal_schedule(request.signal)
    return {
        "valid": True,
        "roads": list(ROADS),
        "cycle_duration": request.signal.cycle_duration,
        "volumes": volumes.tolist(),
        "proportions": proportions.tolist(),
        "flow_float": flow_float.tolist(),
        "demand_matrix": demand_matrix.tolist(),
        "signal_schedule": schedule,
    }


@app.post("/api/v1/matrices/calculate")
def calculate_matrices(request: MatrixCalculationRequest) -> Dict:
    """Compute the 5 foundational matrix operations for the Matrix Laboratory."""
    return calculate_all_matrix_operations(
        volumes=request.volumes,
        proportions=request.proportions,
        queue=request.queue,
        arrivals=request.arrivals,
        capacity=request.capacity,
        discharge_rate=request.discharge_rate,
        green_duration=request.green_duration,
    )


@app.post("/api/v1/simulation/run")
def simulate_traffic(request: SimulationRequest) -> Dict:
    """Run the 1-second discrete-time junction simulation."""
    return run_simulation(request, include_timeline=True)


@app.post("/api/v1/optimization/run")
def optimize_timing(request: OptimizationRequest) -> Dict:
    """Test valid signal timing alternatives under identical arrival schedules."""
    return run_timing_optimization(request)


@app.post("/api/v1/comparison/run")
def compare_timing(request: ComparisonRequest) -> Dict:
    """Run synchronized baseline and recommended simulations with identical arrivals."""
    return run_comparison(request.baseline, request.recommended_signal)


@app.get("/api/v1/dataset/options")
def dataset_options(
    area: Optional[str] = Query(default=None),
    road: Optional[str] = Query(default=None),
) -> Dict:
    """Return available Bengaluru dataset areas, roads for area, and dates for road."""
    try:
        return get_dataset_options(area=area, road=road)
    except DatasetUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ObservationNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/api/v1/dataset/observation")
def dataset_observation(
    area: str = Query(...),
    road: str = Query(...),
    date: str = Query(...),
    record_index: int = Query(default=0, ge=0),
) -> Dict:
    """Return a single historical dataset record and its derived simulation inputs."""
    try:
        return get_historical_observation(
            area=area,
            road=road,
            date=date,
            record_index=record_index,
        )
    except DatasetUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ObservationNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


try:
    get_dataset()
except DatasetUnavailableError:
    # Keep Manual Simulation operational even if the CSV file is unavailable
    pass
