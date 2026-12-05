"""
Core matrix mathematics for UrbanFlow.
Implements the five foundational operations using simple NumPy arrays:
1. Matrix Representation (4x4 junction movement matrices, N/S/E/W order)
2. Matrix Multiplication (F = diag(v) @ P)
3. Scalar Multiplication (Capacity = discharge_rate * green_duration)
4. Matrix Addition (Available = Queue + Arrivals)
5. Matrix Subtraction (Queue_next = Available - Departures)
"""

from typing import Dict, List, Tuple
import numpy as np

from models import ROADS, RoadConfig

# Indian left-hand traffic movement mapping:
# For each incoming road index (0=N, 1=S, 2=E, 3=W), maps turn -> outgoing road index.
TURN_DESTINATION: Dict[int, Dict[str, int]] = {
    0: {"left": 2, "straight": 1, "right": 3},  # North -> E (L), S (S), W (R)
    1: {"left": 3, "straight": 0, "right": 2},  # South -> W (L), N (S), E (R)
    2: {"left": 1, "straight": 3, "right": 0},  # East  -> S (L), W (S), N (R)
    3: {"left": 0, "straight": 2, "right": 1},  # West  -> N (L), E (S), S (R)
}


def empty_matrix(dtype=int) -> np.ndarray:
    """Return a 4x4 zero matrix representing no vehicles on any movement."""
    return np.zeros((4, 4), dtype=dtype)


def build_turning_proportion_matrix(roads: Dict[str, RoadConfig]) -> np.ndarray:
    """
    Build the 4x4 turning proportion matrix P.
    Row i corresponds to incoming road i; column j to outgoing road j.
    Diagonal entries remain 0.0 because U-turns are excluded.
    """
    proportions = np.zeros((4, 4), dtype=float)
    for idx, road_name in enumerate(ROADS):
        cfg = roads[road_name]
        mapping = TURN_DESTINATION[idx]
        proportions[idx, mapping["left"]] = cfg.left_pct / 100.0
        proportions[idx, mapping["straight"]] = cfg.straight_pct / 100.0
        proportions[idx, mapping["right"]] = cfg.right_pct / 100.0
    return np.round(proportions, 4)


def build_volume_vector(roads: Dict[str, RoadConfig], duration_seconds: int) -> np.ndarray:
    """Compute total incoming vehicle volumes v over the simulation duration."""
    volumes = np.zeros(4, dtype=float)
    minutes = duration_seconds / 60.0
    for idx, road_name in enumerate(ROADS):
        volumes[idx] = roads[road_name].vehicles_per_minute * minutes
    return volumes


def round_matrix_preserving_row_totals(float_matrix: np.ndarray) -> np.ndarray:
    """
    Convert a 4x4 non-negative float flow matrix into integers using the
    largest-remainder method per row so total vehicles per road are preserved.
    """
    result = np.zeros((4, 4), dtype=int)
    for i in range(4):
        row = float_matrix[i].copy()
        row[i] = 0.0
        target_total = int(round(float(row.sum())))
        floors = np.floor(row).astype(int)
        deficit = target_total - int(floors.sum())
        if deficit > 0:
            remainders = row - floors
            order = [j for j in np.argsort(-remainders) if j != i]
            for j in order[:deficit]:
                floors[j] += 1
        result[i] = floors
    return result


def build_initial_queue_matrix(roads: Dict[str, RoadConfig]) -> np.ndarray:
    """Distribute each road's initial queue across movements using its turning proportions."""
    initial_vec = np.array([roads[r].initial_queue for r in ROADS], dtype=float)
    proportions = build_turning_proportion_matrix(roads)
    float_initial = np.diag(initial_vec) @ proportions
    return round_matrix_preserving_row_totals(float_initial)


def multiply_volume_and_proportions(
    volumes: np.ndarray, proportions: np.ndarray
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Matrix Multiplication: F = diag(v) @ P
    Returns both the exact floating-point flow matrix and the integer demand matrix.
    """
    flow_float = np.diag(volumes) @ proportions
    flow_int = round_matrix_preserving_row_totals(flow_float)
    return np.round(flow_float, 3), flow_int


def add_queue_and_arrivals(queue: np.ndarray, arrivals: np.ndarray) -> np.ndarray:
    """Matrix Addition: V = Q + A."""
    return queue + arrivals


def subtract_departures(available: np.ndarray, capacity: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Matrix Subtraction:
    D = min(V, C)
    Q_next = V - D
    """
    departures = np.minimum(available, capacity)
    next_queue = available - departures
    return departures, next_queue


def scalar_capacity(discharge_rate: float, green_duration: int) -> float:
    """Scalar Multiplication: Capacity = Discharge Rate * Green Duration."""
    return round(float(discharge_rate) * float(green_duration), 3)


def calculate_all_matrix_operations(
    volumes: List[float],
    proportions: List[List[float]],
    queue: List[List[int]],
    arrivals: List[List[int]],
    capacity: List[List[int]],
    discharge_rate: float,
    green_duration: int,
) -> Dict:
    """
    Execute all five core matrix operations on provided inputs and return
    a transparent breakdown for the Matrix Laboratory.
    """
    v_arr = np.array(volumes, dtype=float)
    p_arr = np.array(proportions, dtype=float)
    q_arr = np.array(queue, dtype=int)
    a_arr = np.array(arrivals, dtype=int)
    c_arr = np.array(capacity, dtype=int)

    flow_float, flow_int = multiply_volume_and_proportions(v_arr, p_arr)
    available = add_queue_and_arrivals(q_arr, a_arr)
    departures, next_queue = subtract_departures(available, c_arr)
    cap_scalar = scalar_capacity(discharge_rate, green_duration)

    return {
        "roads": list(ROADS),
        "matrix_multiplication": {
            "formula": "F = diag(v) × P",
            "volumes": v_arr.tolist(),
            "volume_matrix": np.diag(v_arr).tolist(),
            "proportions": p_arr.tolist(),
            "flow_float": flow_float.tolist(),
            "flow_integer": flow_int.tolist(),
        },
        "matrix_addition": {
            "formula": "V = Q + A",
            "queue": q_arr.tolist(),
            "arrivals": a_arr.tolist(),
            "available": available.tolist(),
        },
        "matrix_subtraction": {
            "formula": "Q_next = V - D, where D = min(V, C)",
            "available": available.tolist(),
            "permitted_capacity": c_arr.tolist(),
            "departures": departures.tolist(),
            "next_queue": next_queue.tolist(),
        },
        "scalar_multiplication": {
            "formula": "Capacity = Discharge Rate × Green Duration",
            "discharge_rate": discharge_rate,
            "green_duration": green_duration,
            "theoretical_capacity": cap_scalar,
            "integer_vehicles": int(np.floor(cap_scalar)),
        },
    }
