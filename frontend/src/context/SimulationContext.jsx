import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../lib/api";

const STORAGE_CUSTOM_KEY = "urbanflow_custom_scenarios_v1";

export const DEFAULT_ROADS = {
  North: { vehicles_per_minute: 14, left_pct: 25, straight_pct: 50, right_pct: 25, discharge_rate: 0.65, initial_queue: 3 },
  South: { vehicles_per_minute: 14, left_pct: 25, straight_pct: 50, right_pct: 25, discharge_rate: 0.65, initial_queue: 3 },
  East: { vehicles_per_minute: 14, left_pct: 25, straight_pct: 50, right_pct: 25, discharge_rate: 0.65, initial_queue: 3 },
  West: { vehicles_per_minute: 14, left_pct: 25, straight_pct: 50, right_pct: 25, discharge_rate: 0.65, initial_queue: 3 },
};

export const DEFAULT_SIGNAL = {
  ns_straight_left_green: 25,
  ns_right_green: 12,
  ew_straight_left_green: 25,
  ew_right_green: 12,
  yellow_duration: 3,
  all_red_duration: 2,
};

export const DEFAULT_THRESHOLDS = {
  moderate: 12,
  heavy: 28,
  severe: 50,
};

function safeReadStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) ?? fallback : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors
  }
}

const SimulationContext = createContext(null);

export function SimulationProvider({ children }) {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [backendError, setBackendError] = useState(null);

  const [predefinedScenarios, setPredefinedScenarios] = useState([]);
  const [customScenarios, setCustomScenarios] = useState(() => {
    const saved = safeReadStorage(STORAGE_CUSTOM_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [scenarioId, setScenarioId] = useState("balanced");
  const [scenarioName, setScenarioName] = useState("Balanced Traffic");
  const [roads, setRoads] = useState(DEFAULT_ROADS);
  const [signal, setSignal] = useState(DEFAULT_SIGNAL);
  const [durationSeconds, setDurationSeconds] = useState(300);
  const [seed, setSeed] = useState(42);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);

  const [configDirty, setConfigDirty] = useState(false);
  const [simulationResult, setSimulationResult] = useState(null);
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState(null);

  const [optimizationResult, setOptimizationResult] = useState(null);
  const [comparisonResult, setComparisonResult] = useState(null);
  const [optLoading, setOptLoading] = useState(false);
  const [optError, setOptError] = useState(null);

  const [playbackTime, setPlaybackTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);

  const rafRef = useRef(null);
  const lastFrameRef = useRef(null);
  const didBootSimRef = useRef(false);

  const checkHealthAndScenarios = useCallback(async () => {
    setBackendStatus("checking");
    setBackendError(null);
    try {
      await api.health();
      const scenData = await api.getScenarios();
      const list = scenData?.scenarios || [];
      setPredefinedScenarios(list);
      setBackendStatus("online");

      if (!didBootSimRef.current && list.length > 0) {
        didBootSimRef.current = true;
        const first = list[0];
        setScenarioId(first.id);
        setScenarioName(first.name);
        setRoads(first.roads);
        setSignal(first.signal);
        setDurationSeconds(first.duration_seconds || 300);
        setSeed(first.seed ?? 42);
        setThresholds(first.thresholds || DEFAULT_THRESHOLDS);
        const initialSim = await api.runSimulation({
          roads: first.roads,
          signal: first.signal,
          duration_seconds: first.duration_seconds || 300,
          seed: first.seed ?? 42,
          thresholds: first.thresholds || DEFAULT_THRESHOLDS,
          scenario_id: first.id,
          scenario_name: first.name,
        });
        setSimulationResult(initialSim);
        setConfigDirty(false);
      }
    } catch (err) {
      setBackendStatus("offline");
      setBackendError(err.message || "Backend unavailable");
    }
  }, []);

  useEffect(() => {
    checkHealthAndScenarios();
  }, [checkHealthAndScenarios]);

  useEffect(() => {
    safeWriteStorage(STORAGE_CUSTOM_KEY, customScenarios);
  }, [customScenarios]);

  useEffect(() => {
    if (!isPlaying || !simulationResult) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
      return;
    }

    const maxTime = Math.max(0, (simulationResult.summary?.duration_seconds || 1) - 1);
    const tick = (now) => {
      if (lastFrameRef.current === null) lastFrameRef.current = now;
      const dt = Math.min((now - lastFrameRef.current) / 1000, 0.1);
      lastFrameRef.current = now;

      setPlaybackTime((prev) => {
        const next = prev + dt * playbackSpeed;
        if (next >= maxTime) {
          setIsPlaying(false);
          return maxTime;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastFrameRef.current = null;
    };
  }, [isPlaying, playbackSpeed, simulationResult]);

  const updateRoad = useCallback((roadName, patch) => {
    setRoads((prev) => ({ ...prev, [roadName]: { ...prev[roadName], ...patch } }));
    setConfigDirty(true);
  }, []);

  const updateSignal = useCallback((patch) => {
    setSignal((prev) => ({ ...prev, ...patch }));
    setConfigDirty(true);
  }, []);

  const updateDuration = useCallback((val) => {
    setDurationSeconds(val);
    setConfigDirty(true);
  }, []);

  const buildRequestPayload = useCallback(
    (overrideSignal = null) => ({
      roads,
      signal: overrideSignal || signal,
      duration_seconds: durationSeconds,
      seed,
      thresholds,
      scenario_id: scenarioId,
      scenario_name: scenarioName,
    }),
    [roads, signal, durationSeconds, seed, thresholds, scenarioId, scenarioName]
  );

  const runSimulation = useCallback(
    async (overridePayload = null, autoPlay = false) => {
      setSimLoading(true);
      setSimError(null);
      setIsPlaying(false);
      try {
        const payload = overridePayload || buildRequestPayload();
        const data = await api.runSimulation(payload);
        setSimulationResult(data);
        setPlaybackTime(0);
        setConfigDirty(false);
        setOptimizationResult(null);
        setComparisonResult(null);
        setBackendStatus("online");
        if (autoPlay) setIsPlaying(true);
        return data;
      } catch (err) {
        setSimError(err.message || "Simulation failed.");
        return null;
      } finally {
        setSimLoading(false);
      }
    },
    [buildRequestPayload]
  );

  const loadScenario = useCallback(
    async (scenario, autoRun = true, autoPlay = false) => {
      if (!scenario) return null;
      setScenarioId(scenario.id);
      setScenarioName(scenario.name);
      setRoads(scenario.roads);
      setSignal(scenario.signal);
      setDurationSeconds(scenario.duration_seconds || 300);
      setSeed(scenario.seed ?? 42);
      setThresholds(scenario.thresholds || DEFAULT_THRESHOLDS);
      setConfigDirty(!autoRun);
      setOptimizationResult(null);
      setComparisonResult(null);

      if (autoRun) {
        return runSimulation(
          {
            roads: scenario.roads,
            signal: scenario.signal,
            duration_seconds: scenario.duration_seconds || 300,
            seed: scenario.seed ?? 42,
            thresholds: scenario.thresholds || DEFAULT_THRESHOLDS,
            scenario_id: scenario.id,
            scenario_name: scenario.name,
          },
          autoPlay
        );
      }
      return null;
    },
    [runSimulation]
  );

  const saveCustomScenario = useCallback(
    (name) => {
      const id = `custom-${Date.now()}`;
      const newEntry = {
        id,
        name: name.trim() || "Saved Preset",
        category: "Saved Custom",
        description: "User-saved configuration.",
        duration_seconds: durationSeconds,
        seed,
        roads,
        signal,
        thresholds,
      };
      setCustomScenarios((prev) => [newEntry, ...prev]);
      setScenarioId(id);
      setScenarioName(newEntry.name);
      return newEntry;
    },
    [durationSeconds, seed, roads, signal, thresholds]
  );

  const deleteCustomScenario = useCallback((id) => {
    setCustomScenarios((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const runOptimization = useCallback(async () => {
    setOptLoading(true);
    setOptError(null);
    try {
      const simPayload = buildRequestPayload();
      const optData = await api.runOptimization({
        simulation: simPayload,
        step_seconds: 5,
        min_green: 10,
        max_candidates: 32,
      });
      setOptimizationResult(optData);

      const compData = await api.runComparison({
        baseline: simPayload,
        recommended_signal: optData.recommended_signal,
      });
      setComparisonResult(compData);
      setBackendStatus("online");
      return { optData, compData };
    } catch (err) {
      setOptError(err.message || "Signal timing analysis failed.");
      return null;
    } finally {
      setOptLoading(false);
    }
  }, [buildRequestPayload]);

  const applyRecommendedSignal = useCallback(
    async (recommendedSignal) => {
      if (!recommendedSignal) return;
      setSignal(recommendedSignal);
      await runSimulation(buildRequestPayload(recommendedSignal));
    },
    [buildRequestPayload, runSimulation]
  );

  const stepForward = useCallback(() => {
    if (!simulationResult) return;
    setIsPlaying(false);
    const maxTime = Math.max(0, (simulationResult.summary?.duration_seconds || 1) - 1);
    setPlaybackTime((prev) => Math.min(maxTime, Math.floor(prev) + 1));
  }, [simulationResult]);

  const resetPlayback = useCallback(() => {
    setIsPlaying(false);
    setPlaybackTime(0);
  }, []);

  const scrubTo = useCallback(
    (t) => {
      if (!simulationResult) return;
      const maxTime = Math.max(0, (simulationResult.summary?.duration_seconds || 1) - 1);
      setPlaybackTime(Math.max(0, Math.min(maxTime, t)));
    },
    [simulationResult]
  );

  const allScenarios = useMemo(
    () => [...predefinedScenarios, ...customScenarios],
    [predefinedScenarios, customScenarios]
  );

  const currentStep = useMemo(() => {
    if (!simulationResult?.steps?.length) return null;
    const idx = Math.min(simulationResult.steps.length - 1, Math.max(0, Math.floor(playbackTime)));
    return simulationResult.steps[idx];
  }, [simulationResult, playbackTime]);

  return (
    <SimulationContext.Provider
      value={{
        backendStatus,
        backendError,
        checkHealthAndScenarios,
        predefinedScenarios,
        customScenarios,
        allScenarios,
        scenarioId,
        scenarioName,
        roads,
        signal,
        durationSeconds,
        thresholds,
        configDirty,
        updateRoad,
        updateSignal,
        updateDuration,
        loadScenario,
        saveCustomScenario,
        deleteCustomScenario,
        simulationResult,
        simLoading,
        simError,
        runSimulation,
        optimizationResult,
        comparisonResult,
        optLoading,
        optError,
        runOptimization,
        applyRecommendedSignal,
        playbackTime,
        isPlaying,
        setIsPlaying,
        playbackSpeed,
        setPlaybackSpeed,
        stepForward,
        resetPlayback,
        scrubTo,
        currentStep,
      }}
    >
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error("useSimulation must be used inside SimulationProvider");
  return ctx;
}
