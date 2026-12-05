/**
 * Playback & visual state reconstruction helpers for UrbanFlow.
 * Separates backend 1-second mathematical snapshots from smooth 60 FPS canvas interpolation.
 */

export const ROADS = ["North", "South", "East", "West"];

// Indian Left-Hand Traffic (LHT) destination mapping per incoming road
export const TURN_MAP = {
  0: { left: 2, straight: 1, right: 3 }, // North -> E (L), S (S), W (R)
  1: { left: 3, straight: 0, right: 2 }, // South -> W (L), N (S), E (R)
  2: { left: 1, straight: 3, right: 0 }, // East  -> S (L), W (S), N (R)
  3: { left: 0, straight: 2, right: 1 }, // West  -> N (L), E (S), S (R)
};

export function getTurnType(fromIdx, toIdx) {
  const map = TURN_MAP[fromIdx];
  if (!map) return "straight";
  if (map.left === toIdx) return "left";
  if (map.right === toIdx) return "right";
  return "straight";
}

/**
 * Deterministic vehicle visual profile derived from vehicle_id.
 * Visual types (car, sedan, rickshaw, van, bus) do not alter mathematical discharge capacity.
 */
const VEHICLE_COLORS = [
  "#3B82F6",
  "#334155",
  "#0F766E",
  "#C2703F",
  "#64748B",
  "#DC4A42",
  "#E5E7EB",
];

export function getVehicleVisual(vehicleId) {
  const mod = vehicleId % 12;
  let kind = "car";
  let length = 20;
  let width = 11;
  let color = VEHICLE_COLORS[vehicleId % VEHICLE_COLORS.length];

  if (mod === 3 || mod === 9) {
    kind = "rickshaw";
    length = 15;
    width = 9;
    color = "#F59E0B";
  } else if (mod === 6) {
    kind = "van";
    length = 24;
    width = 12;
  } else if (mod === 11) {
    kind = "bus";
    length = 32;
    width = 13;
    color = "#007F73";
  }

  return { kind, length, width, color };
}

/**
 * Build an indexed lookup of vehicle lifecycles from backend arrival_events & departure_events.
 * Allows instant reconstruction at any continuous playback time t (seconds).
 */
export function buildVehicleIndex(simulation) {
  if (!simulation?.arrival_events) return [];
  const departureById = new Map();
  for (const dep of simulation.departure_events || []) {
    departureById.set(dep.vehicle_id, dep);
  }

  return simulation.arrival_events.map((arr) => {
    const dep = departureById.get(arr.vehicle_id);
    const turnType = getTurnType(arr.from_idx, arr.to_idx);
    const visual = getVehicleVisual(arr.vehicle_id);
    return {
      id: arr.vehicle_id,
      fromIdx: arr.from_idx,
      toIdx: arr.to_idx,
      turnType,
      isInitial: Boolean(arr.is_initial),
      arrivalTime: arr.time,
      departureTime: dep ? dep.time : null,
      visual,
    };
  });
}

/**
 * Reconstruct the active vehicles on the junction at continuous time `t` (float seconds).
 * Separates vehicles into:
 * - queued/approaching per road & lane group ('straight_left' vs 'right')
 * - crossing (actively traversing the intersection box between departureTime and departureTime + crossDuration)
 */
export function computeVehiclesAtTime(vehicleIndex, t, crossDuration = 2.4) {
  const queuesByRoadLane = [
    { straight_left: [], right: [] },
    { straight_left: [], right: [] },
    { straight_left: [], right: [] },
    { straight_left: [], right: [] },
  ];
  const crossing = [];

  for (let idx = 0; idx < vehicleIndex.length; idx += 1) {
    const v = vehicleIndex[idx];
    if (v.arrivalTime > t) continue;

    if (v.departureTime !== null && t >= v.departureTime) {
      const elapsed = t - v.departureTime;
      if (elapsed <= crossDuration + 1.8) {
        crossing.push({ ...v, elapsed, crossDuration });
      }
      continue;
    }

    const laneGroup = v.turnType === "right" ? "right" : "straight_left";
    queuesByRoadLane[v.fromIdx][laneGroup].push(v);
  }

  return { queuesByRoadLane, crossing };
}

export function formatSeconds(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
