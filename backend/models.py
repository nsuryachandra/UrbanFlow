"""
Pydantic models and validation rules for UrbanFlow.
Defines road traffic inputs, signal timing configurations,
congestion thresholds, and API request/response schemas.
"""

import math
from typing import Dict, List, Optional
from pydantic import BaseModel, Field, model_validator

ROADS = ("North", "South", "East", "West")


class RoadConfig(BaseModel):
    """Traffic configuration for a single incoming road."""

    vehicles_per_minute: float = Field(default=15.0, ge=0.0, le=120.0)
    left_pct: float = Field(default=25.0, ge=0.0, le=100.0)
    straight_pct: float = Field(default=50.0, ge=0.0, le=100.0)
    right_pct: float = Field(default=25.0, ge=0.0, le=100.0)
    discharge_rate: float = Field(default=0.6, ge=0.1, le=3.0)
    initial_queue: int = Field(default=0, ge=0, le=200)

    @model_validator(mode="after")
    def check_turning_percentages(self) -> "RoadConfig":
        total = round(self.left_pct + self.straight_pct + self.right_pct, 2)
        if abs(total - 100.0) > 0.1:
            raise ValueError(
                f"Turning percentages must sum to 100% (got {total}%)."
            )
        return self


class SignalConfig(BaseModel):
    """Four-phase conflict-free traffic signal timing configuration."""

    ns_straight_left_green: int = Field(default=25, ge=5, le=120)
    ns_right_green: int = Field(default=12, ge=5, le=90)
    ew_straight_left_green: int = Field(default=25, ge=5, le=120)
    ew_right_green: int = Field(default=12, ge=5, le=90)
    yellow_duration: int = Field(default=3, ge=2, le=8)
    all_red_duration: int = Field(default=2, ge=1, le=6)

    @property
    def cycle_duration(self) -> int:
        clearance = self.yellow_duration + self.all_red_duration
        return (
            self.ns_straight_left_green
            + self.ns_right_green
            + self.ew_straight_left_green
            + self.ew_right_green
            + 4 * clearance
        )


class CongestionThresholds(BaseModel):
    """Simulation-defined queue thresholds for congestion labels."""

    moderate: int = Field(default=12, ge=1, le=200)
    heavy: int = Field(default=28, ge=2, le=400)
    severe: int = Field(default=50, ge=3, le=600)

    @model_validator(mode="after")
    def check_order(self) -> "CongestionThresholds":
        if not (self.moderate < self.heavy < self.severe):
            raise ValueError(
                "Thresholds must satisfy moderate < heavy < severe."
            )
        return self


class SimulationRequest(BaseModel):
    """Complete request to run a discrete-time junction simulation."""

    roads: Dict[str, RoadConfig]
    signal: SignalConfig = Field(default_factory=SignalConfig)
    duration_seconds: int = Field(default=300, ge=30, le=1800)
    seed: int = Field(default=42, ge=0, le=999999)
    thresholds: CongestionThresholds = Field(default_factory=CongestionThresholds)
    scenario_id: Optional[str] = None
    scenario_name: Optional[str] = None
    source_mode: str = Field(default="manual")
    source_meta: Optional[Dict] = None

    @model_validator(mode="after")
    def check_roads(self) -> "SimulationRequest":
        missing = [r for r in ROADS if r not in self.roads]
        if missing:
            raise ValueError(f"Missing road configurations: {', '.join(missing)}")
        extra = [r for r in self.roads if r not in ROADS]
        if extra:
            raise ValueError(f"Unknown roads: {', '.join(extra)}")
        return self


class MatrixCalculationRequest(BaseModel):
    """Request to compute the 5 core matrix operations on custom or simulated inputs."""

    volumes: List[float] = Field(..., min_length=4, max_length=4)
    proportions: List[List[float]] = Field(..., min_length=4, max_length=4)
    queue: List[List[int]] = Field(..., min_length=4, max_length=4)
    arrivals: List[List[int]] = Field(..., min_length=4, max_length=4)
    capacity: List[List[int]] = Field(..., min_length=4, max_length=4)
    discharge_rate: float = Field(default=0.6, ge=0.0, le=5.0)
    green_duration: int = Field(default=25, ge=0, le=180)

    @model_validator(mode="after")
    def check_matrices(self) -> "MatrixCalculationRequest":
        if not math.isfinite(self.discharge_rate):
            raise ValueError("discharge_rate must be a finite number.")

        for i, v in enumerate(self.volumes):
            if not math.isfinite(v):
                raise ValueError(f"volumes[{i}] must be a finite number.")
            if v < 0:
                raise ValueError("volumes cannot contain negative values.")

        for name, mat in [
            ("proportions", self.proportions),
            ("queue", self.queue),
            ("arrivals", self.arrivals),
            ("capacity", self.capacity),
        ]:
            for i, row in enumerate(mat):
                if len(row) != 4:
                    raise ValueError(f"{name} row {i} must have 4 columns.")
                for v in row:
                    if not math.isfinite(v):
                        raise ValueError(f"{name} row {i} contains non-finite values.")
                    if v < 0:
                        raise ValueError(f"{name} cannot contain negative values.")
                    if name == "proportions" and v > 1.0:
                        raise ValueError("proportions values cannot exceed 1.0.")
                if name == "proportions" and abs(sum(row) - 1.0) > 0.02:
                    raise ValueError(
                        f"proportions row {i} must sum to 1.0 (got {sum(row):.4f})."
                    )
            if mat[0][0] != 0 or mat[1][1] != 0 or mat[2][2] != 0 or mat[3][3] != 0:
                raise ValueError(f"{name} diagonal must be 0 (U-turns excluded).")
        return self


class OptimizationRequest(BaseModel):
    """Request to test alternative green-time allocations with identical traffic demand."""

    simulation: SimulationRequest
    step_seconds: int = Field(default=5, ge=5, le=15)
    min_green: int = Field(default=10, ge=5, le=30)
    max_candidates: int = Field(default=36, ge=4, le=80)


class ComparisonRequest(BaseModel):
    """Request to compare two signal configs under identical traffic demand."""

    baseline: SimulationRequest
    recommended_signal: SignalConfig
