"""
Historical traffic dataset loader and demand conversion utilities for UrbanFlow.
Reads Banglore_traffic_Dataset.csv once using Python's built-in csv module
and converts aggregate Traffic Volume records into 4-road simulation inputs
using transparent, documented modelling assumptions.
"""

import csv
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from models import ROADS, SignalConfig

# Explicit, configurable demand normalization and distribution assumptions
NORMALIZATION_HOURS = 24.0
DEFAULT_DIRECTIONAL_DISTRIBUTION: Dict[str, float] = {
    "North": 0.25,
    "South": 0.25,
    "East": 0.25,
    "West": 0.25,
}
# Reuse the application's standard valid RoadConfig default turning splits
DEFAULT_TURNING_DISTRIBUTION: Dict[str, float] = {
    "left_pct": 25.0,
    "straight_pct": 50.0,
    "right_pct": 25.0,
}
DEFAULT_HISTORICAL_DISCHARGE_RATE = 0.65
DEFAULT_HISTORICAL_INITIAL_QUEUE = 0
DEFAULT_HISTORICAL_DURATION_SECONDS = 300

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_DATASET_PATHS = [
    BASE_DIR.parent / "Banglore_traffic_Dataset.csv",
    BASE_DIR / "Banglore_traffic_Dataset.csv",
]

_DATASET_CACHE: Optional[Dict] = None


class DatasetUnavailableError(Exception):
    """Raised when the CSV dataset file is missing or unreadable."""


class ObservationNotFoundError(Exception):
    """Raised when an area, road, or date selection is invalid."""


def resolve_dataset_path(custom_path: Optional[Path] = None) -> Path:
    """Locate Banglore_traffic_Dataset.csv in expected workspace directories."""
    if custom_path is not None:
        if custom_path.exists():
            return custom_path
        raise DatasetUnavailableError(f"Dataset file not found: {custom_path.name}")

    for candidate in DEFAULT_DATASET_PATHS:
        if candidate.exists():
            return candidate
    raise DatasetUnavailableError(
        "Historical dataset file (Banglore_traffic_Dataset.csv) was not found."
    )


def _safe_float(raw: object, field_name: str) -> float:
    text = str(raw if raw is not None else "").strip()
    if not text:
        raise ValueError(f"Missing numeric value for '{field_name}'.")
    val = float(text)
    if val < 0:
        raise ValueError(f"Negative value in '{field_name}': {val}")
    return val


def _safe_int(raw: object, field_name: str) -> int:
    return int(round(_safe_float(raw, field_name)))


def parse_dataset_csv(csv_path: Path) -> Dict:
    """Parse the CSV file into indexed lookups for areas, roads, and dates."""
    if not csv_path.exists():
        raise DatasetUnavailableError(f"Dataset file not found: {csv_path.name}")

    records: List[Dict] = []
    malformed_rows = 0
    roads_by_area: Dict[str, set] = {}
    dates_by_area_road: Dict[Tuple[str, str], set] = {}
    records_by_key: Dict[Tuple[str, str, str], List[Dict]] = {}

    try:
        with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            required = {
                "Date",
                "Area Name",
                "Road/Intersection Name",
                "Traffic Volume",
                "Average Speed",
                "Travel Time Index",
                "Congestion Level",
                "Road Capacity Utilization",
            }
            if not reader.fieldnames or not required.issubset(set(reader.fieldnames)):
                raise DatasetUnavailableError(
                    "Banglore_traffic_Dataset.csv is missing required columns."
                )

            for row in reader:
                date_str = str(row.get("Date") or "").strip()
                area = str(row.get("Area Name") or "").strip()
                road = str(row.get("Road/Intersection Name") or "").strip()
                if not date_str or not area or not road:
                    malformed_rows += 1
                    continue

                try:
                    record = {
                        "date": date_str,
                        "area": area,
                        "road": road,
                        "traffic_volume": _safe_float(row.get("Traffic Volume"), "Traffic Volume"),
                        "average_speed": round(_safe_float(row.get("Average Speed"), "Average Speed"), 2),
                        "travel_time_index": round(_safe_float(row.get("Travel Time Index"), "Travel Time Index"), 2),
                        "congestion_level": round(_safe_float(row.get("Congestion Level"), "Congestion Level"), 2),
                        "road_capacity_utilization": round(
                            _safe_float(row.get("Road Capacity Utilization"), "Road Capacity Utilization"), 2
                        ),
                        "incident_reports": _safe_int(row.get("Incident Reports") or 0, "Incident Reports"),
                        "weather_conditions": str(row.get("Weather Conditions") or "Unknown").strip(),
                        "roadwork_activity": str(row.get("Roadwork and Construction Activity") or "No").strip(),
                        "pedestrian_cyclist_count": _safe_int(
                            row.get("Pedestrian and Cyclist Count") or 0, "Pedestrian and Cyclist Count"
                        ),
                    }
                except ValueError:
                    malformed_rows += 1
                    continue

                records.append(record)
                roads_by_area.setdefault(area, set()).add(road)
                dates_by_area_road.setdefault((area, road), set()).add(date_str)
                records_by_key.setdefault((area, road, date_str), []).append(record)
    except OSError as exc:
        raise DatasetUnavailableError(f"Unable to read dataset CSV: {exc}") from exc

    if not records:
        raise DatasetUnavailableError("Banglore_traffic_Dataset.csv contains no valid traffic records.")

    areas_sorted = sorted(roads_by_area.keys())
    return {
        "path": str(csv_path),
        "total_records": len(records),
        "malformed_rows_skipped": malformed_rows,
        "areas": areas_sorted,
        "roads_by_area": {area: sorted(r_set) for area, r_set in roads_by_area.items()},
        "dates_by_area_road": {key: sorted(d_set) for key, d_set in dates_by_area_road.items()},
        "records_by_key": records_by_key,
    }


def get_dataset(force_reload: bool = False) -> Dict:
    """Load the dataset once and cache it in memory."""
    global _DATASET_CACHE
    if _DATASET_CACHE is None or force_reload:
        path = resolve_dataset_path()
        _DATASET_CACHE = parse_dataset_csv(path)
    return _DATASET_CACHE


def get_dataset_options(area: Optional[str] = None, road: Optional[str] = None) -> Dict:
    """Return dependent Area -> Road -> Date options directly from the loaded CSV."""
    data = get_dataset()
    areas = data["areas"]

    selected_area = area if area is not None else areas[0]
    if selected_area not in data["roads_by_area"]:
        raise ObservationNotFoundError(f"Area '{selected_area}' does not exist in the dataset.")

    roads = data["roads_by_area"][selected_area]
    selected_road = road if road is not None else roads[0]
    if selected_road not in roads:
        raise ObservationNotFoundError(
            f"Road '{selected_road}' is not available in area '{selected_area}'."
        )

    dates = data["dates_by_area_road"][(selected_area, selected_road)]
    return {
        "source_label": "Bengaluru Traffic Dataset",
        "total_records": data["total_records"],
        "malformed_rows_skipped": data["malformed_rows_skipped"],
        "areas": areas,
        "selected_area": selected_area,
        "roads": roads,
        "selected_road": selected_road,
        "dates": dates,
        "default_date": dates[0],
    }


def convert_observation_to_simulation_inputs(record: Dict) -> Dict:
    """
    Convert an aggregate historical Traffic Volume observation into four-road
    simulation inputs using explicit normalization and distribution assumptions.
    """
    recorded_volume = float(record["traffic_volume"])
    estimated_hourly_volume = recorded_volume / NORMALIZATION_HOURS
    total_vehicles_per_minute = estimated_hourly_volume / 60.0
    estimated_vehicles_per_second = estimated_hourly_volume / 3600.0

    # Distribute aggregate demand across N, S, E, W approaches (sum = 100%)
    roads_config: Dict[str, Dict] = {}
    for road_name in ROADS:
        share = DEFAULT_DIRECTIONAL_DISTRIBUTION[road_name]
        approach_vpm = round(total_vehicles_per_minute * share, 4)
        roads_config[road_name] = {
            "vehicles_per_minute": approach_vpm,
            "left_pct": DEFAULT_TURNING_DISTRIBUTION["left_pct"],
            "straight_pct": DEFAULT_TURNING_DISTRIBUTION["straight_pct"],
            "right_pct": DEFAULT_TURNING_DISTRIBUTION["right_pct"],
            "discharge_rate": DEFAULT_HISTORICAL_DISCHARGE_RATE,
            "initial_queue": DEFAULT_HISTORICAL_INITIAL_QUEUE,
        }

    default_signal = SignalConfig().model_dump()

    return {
        "roads": roads_config,
        "signal": default_signal,
        "duration_seconds": DEFAULT_HISTORICAL_DURATION_SECONDS,
        "estimated_hourly_volume": round(estimated_hourly_volume, 2),
        "estimated_vehicles_per_minute": round(total_vehicles_per_minute, 2),
        "estimated_vehicles_per_second": round(estimated_vehicles_per_second, 4),
        "per_road_vehicles_per_minute": round(total_vehicles_per_minute * 0.25, 2),
    }


def get_historical_observation(
    area: str,
    road: str,
    date: str,
    record_index: int = 0,
) -> Dict:
    """Fetch a validated dataset observation and its derived simulation inputs."""
    data = get_dataset()
    key = (area, road, date)
    matches = data["records_by_key"].get(key)
    if not matches:
        raise ObservationNotFoundError(
            f"No dataset observation found for {area} / {road} on {date}."
        )

    if record_index < 0 or record_index >= len(matches):
        raise ObservationNotFoundError(
            f"Record index {record_index} out of range (found {len(matches)} matching record(s))."
        )

    selected = matches[record_index]
    derived = convert_observation_to_simulation_inputs(selected)

    return {
        "observation": {
            **selected,
            "duplicate_count": len(matches),
            "record_index": record_index,
        },
        "matching_records": matches if len(matches) > 1 else None,
        "derived_inputs": derived,
        "assumptions": {
            "source_label": "Bengaluru Traffic Dataset",
            "normalization_hours": NORMALIZATION_HOURS,
            "normalization_formula": "Estimated hourly volume = Traffic Volume / 24; arrivals/min = hourly volume / 60",
            "directional_distribution": {k: int(v * 100) for k, v in DEFAULT_DIRECTIONAL_DISTRIBUTION.items()},
            "turning_distribution": {
                "left_pct": DEFAULT_TURNING_DISTRIBUTION["left_pct"],
                "straight_pct": DEFAULT_TURNING_DISTRIBUTION["straight_pct"],
                "right_pct": DEFAULT_TURNING_DISTRIBUTION["right_pct"],
            },
            "discharge_rate": DEFAULT_HISTORICAL_DISCHARGE_RATE,
            "initial_queue": DEFAULT_HISTORICAL_INITIAL_QUEUE,
            "note": (
                "Traffic demand is estimated from the selected dataset record using "
                "assumed directional and turning proportions."
            ),
        },
    }
