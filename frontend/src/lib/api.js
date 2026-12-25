/**
 * API client for UrbanFlow FastAPI backend (/api/v1).
 * Handles timeouts, structured error extraction, and offline fallbacks.
 */

const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000/api/v1";

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), options.timeoutMs || 20000);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      signal: controller.signal,
      ...options,
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      if (data?.detail) {
        if (Array.isArray(data.detail)) {
          detail = data.detail.map((item) => item.msg || JSON.stringify(item)).join("; ");
        } else {
          detail = String(data.detail);
        }
      }
      throw new Error(detail);
    }

    return data;
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("Backend request timed out. Please verify the simulation server is running.");
    }
    if (err instanceof TypeError) {
      throw new Error("Unable to reach UrbanFlow backend at " + API_BASE);
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  health: () => request("/health", { timeoutMs: 4000 }),
  getScenarios: () => request("/scenarios"),
  calculateMatrices: (payload) =>
    request("/matrices/calculate", { method: "POST", body: JSON.stringify(payload) }),
  runSimulation: (payload) =>
    request("/simulation/run", { method: "POST", body: JSON.stringify(payload) }),
  runOptimization: (payload) =>
    request("/optimization/run", { method: "POST", body: JSON.stringify(payload), timeoutMs: 45000 }),
  runComparison: (payload) =>
    request("/comparison/run", { method: "POST", body: JSON.stringify(payload), timeoutMs: 30000 }),
  getDatasetOptions: ({ area, road } = {}) => {
    const params = new URLSearchParams();
    if (area) params.set("area", area);
    if (road) params.set("road", road);
    const qs = params.toString();
    return request(`/dataset/options${qs ? `?${qs}` : ""}`);
  },
  getDatasetObservation: ({ area, road, date, recordIndex = 0 }) => {
    const params = new URLSearchParams({
      area,
      road,
      date,
      record_index: String(recordIndex),
    });
    return request(`/dataset/observation?${params.toString()}`);
  },
};
