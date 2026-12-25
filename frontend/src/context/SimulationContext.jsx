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
const PlaybackContext = createContext(null);

export function SimulationProvider({ children }) {
  const [backendStatus, setBackendStatus] = useState("checking");
  const [backendError, setBackendError] = useState(null);
  const [datasetHealth, setDatasetHealth] = useState({
    status: "checking",
    records: 0,
    error: null,
  });

  const [predefinedScenarios, setPredefinedScenarios] = useState([]);
  const [customScenarios, setCustomScenarios] = useState(() => {
    const saved = safeReadStorage(STORAGE_CUSTOM_KEY, []);
    return Array.isArray(saved) ? saved : [];
  });

  // Dual traffic input mode: "manual" (default) | "historical"
  const [inputMode, setInputModeState] = useState("manual");

  const [scenarioId, setScenarioId] = useState("balanced");
  const [scenarioName, setScenarioName] = useState("Balanced Traffic");
  const [roads, setRoads] = useState(DEFAULT_ROADS);
  const [signal, setSignal] = useState(DEFAULT_SIGNAL);
  const [durationSeconds, setDurationSeconds] = useState(300);
  const [seed, setSeed] = useState(42);
  const [thresholds, setThresholds] = useState(DEFAULT_THRESHOLDS);

  // Historical dataset selection & preview state
  const [datasetOptions, setDatasetOptions] = useState({
    areas: [],
    roads: [],
    dates: [],
    total_records: 0,
  });
  const [selectedArea, setSelectedArea] = useState("");
  const [selectedRoad, setSelectedRoad] = useState("");
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedRecordIndex, setSelectedRecordIndex] = useState(0);
  const [historicalPayload, setHistoricalPayload] = useState(null); // { observation, matching_records, derived_inputs, assumptions }
  const [datasetLoading, setDatasetLoading] = useState(false);
  const [datasetError, setDatasetError] = useState(null);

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
  const datasetReqSeqRef = useRef(0);

  // Separate preserved drafts for Manual vs Historical mode switching
  const manualDraftRef = useRef({
    scenarioId: "balanced",
    scenarioName: "Balanced Traffic",
    roads: DEFAULT_ROADS,
    signal: DEFAULT_SIGNAL,
    durationSeconds: 300,
    seed: 42,
    thresholds: DEFAULT_THRESHOLDS,
  });
  const historicalSignalRef = useRef(DEFAULT_SIGNAL);
  const historicalDurationRef = useRef(300);

  const checkHealthAndScenarios = useCallback(async () => {
    setBackendStatus("checking");
    setBackendError(null);
    setDatasetHealth((prev) => ({ ...prev, status: "checking", error: null }));
    try {
      const health = await api.health();
      setDatasetHealth({
        status: health?.dataset_ready ? "ready" : "error",
        records: Number(health?.dataset_records || 0),
        error: health?.dataset_error || null,
      });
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
        manualDraftRef.current = {
          scenarioId: first.id,
          scenarioName: first.name,
          roads: first.roads,
          signal: first.signal,
          durationSeconds: first.duration_seconds || 300,
          seed: first.seed ?? 42,
          thresholds: first.thresholds || DEFAULT_THRESHOLDS,
        };
        const initialSim = await api.runSimulation({
          roads: first.roads,
          signal: first.signal,
          duration_seconds: first.duration_seconds || 300,
          seed: first.seed ?? 42,
          thresholds: first.thresholds || DEFAULT_THRESHOLDS,
          scenario_id: first.id,
          scenario_name: first.name,
          source_mode: "manual",
          source_meta: { mode: "manual", label: first.name },
        });
        setSimulationResult(initialSim);
        setConfigDirty(false);
      }
    } catch (err) {
      setBackendStatus("offline");
      setBackendError(err.message || "Backend not loaded");
      setDatasetHealth({
        status: "error",
        records: 0,
        error: "Backend not loaded",
      });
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

  // Apply historical observation inputs without touching manualDraftRef
  const applyHistoricalObservationToDraft = useCallback((obsPayload, resetSignal = true) => {
    if (!obsPayload) return;
    const { observation, derived_inputs } = obsPayload;
    setIsPlaying(false);
    setRoads(derived_inputs.roads);
    if (resetSignal) {
      setSignal(derived_inputs.signal);
      historicalSignalRef.current = derived_inputs.signal;
    } else {
      setSignal(historicalSignalRef.current);
    }
    setDurationSeconds(historicalDurationRef.current || derived_inputs.duration_seconds);
    setScenarioId("historical");
    setScenarioName(`${observation.road} · ${observation.date}`);
    setConfigDirty(true);
  }, []);

  const fetchHistoricalState = useCallback(
    async ({ area, road, date, recordIndex = 0, resetSignal = true } = {}) => {
      const seq = ++datasetReqSeqRef.current;
      setDatasetLoading(true);
      setDatasetError(null);
      try {
        const opts = await api.getDatasetOptions({ area, road });
        if (seq !== datasetReqSeqRef.current) return null;

        const nextArea = opts.selected_area;
        const nextRoad = opts.selected_road;
        const nextDate =
          date && opts.dates.includes(date) ? date : opts.default_date;

        setDatasetOptions(opts);
        setSelectedArea(nextArea);
        setSelectedRoad(nextRoad);
        setSelectedDate(nextDate);
        setSelectedRecordIndex(recordIndex);

        const obsData = await api.getDatasetObservation({
          area: nextArea,
          road: nextRoad,
          date: nextDate,
          recordIndex,
        });
        if (seq !== datasetReqSeqRef.current) return null;

        setHistoricalPayload(obsData);
        applyHistoricalObservationToDraft(obsData, resetSignal);
        return obsData;
      } catch (err) {
        if (seq !== datasetReqSeqRef.current) return null;
        setDatasetError(err.message || "Unable to load historical dataset observation.");
        return null;
      } finally {
        if (seq === datasetReqSeqRef.current) {
          setDatasetLoading(false);
        }
      }
    },
    [applyHistoricalObservationToDraft]
  );

  const setInputMode = useCallback(
    async (nextMode) => {
      if (nextMode === inputMode) return;
      setIsPlaying(false);
      setSimError(null);

      if (nextMode === "historical") {
        // Save manual configuration draft before switching
        manualDraftRef.current = {
          scenarioId,
          scenarioName,
          roads,
          signal,
          durationSeconds,
          seed,
          thresholds,
        };
        setInputModeState("historical");

        if (historicalPayload) {
          applyHistoricalObservationToDraft(historicalPayload, false);
        } else {
          await fetchHistoricalState({ resetSignal: true });
        }
      } else {
        // Save historical signal/duration tweaks and restore manual draft
        historicalSignalRef.current = signal;
        historicalDurationRef.current = durationSeconds;
        setInputModeState("manual");

        const saved = manualDraftRef.current;
        setScenarioId(saved.scenarioId);
        setScenarioName(saved.scenarioName);
        setRoads(saved.roads);
        setSignal(saved.signal);
        setDurationSeconds(saved.durationSeconds);
        setSeed(saved.seed);
        setThresholds(saved.thresholds);
        setConfigDirty(
          simulationResult?.source_mode !== "manual" ||
            simulationResult?.scenario_id !== saved.scenarioId
        );
      }
    },
    [
      inputMode,
      scenarioId,
      scenarioName,
      roads,
      signal,
      durationSeconds,
      seed,
      thresholds,
      historicalPayload,
      applyHistoricalObservationToDraft,
      fetchHistoricalState,
      simulationResult,
    ]
  );

  const selectHistoricalArea = useCallback(
    (area) => fetchHistoricalState({ area, resetSignal: true }),
    [fetchHistoricalState]
  );

  const selectHistoricalRoad = useCallback(
    (road) => fetchHistoricalState({ area: selectedArea, road, resetSignal: true }),
    [fetchHistoricalState, selectedArea]
  );

  const selectHistoricalDate = useCallback(
    async (date, recordIndex = 0) => {
      const seq = ++datasetReqSeqRef.current;
      setDatasetLoading(true);
      setDatasetError(null);
      setSelectedDate(date);
      setSelectedRecordIndex(recordIndex);
      try {
        const obsData = await api.getDatasetObservation({
          area: selectedArea,
          road: selectedRoad,
          date,
          recordIndex,
        });
        if (seq !== datasetReqSeqRef.current) return null;
        setHistoricalPayload(obsData);
        applyHistoricalObservationToDraft(obsData, true);
        return obsData;
      } catch (err) {
        if (seq !== datasetReqSeqRef.current) return null;
        setDatasetError(err.message || "Unable to load selected observation.");
        return null;
      } finally {
        if (seq === datasetReqSeqRef.current) {
          setDatasetLoading(false);
        }
      }
    },
    [selectedArea, selectedRoad, applyHistoricalObservationToDraft]
  );

  const updateRoad = useCallback((roadName, patch) => {
    setRoads((prev) => ({ ...prev, [roadName]: { ...prev[roadName], ...patch } }));
    setConfigDirty(true);
  }, []);

  const updateSignal = useCallback(
    (patch) => {
      setSignal((prev) => {
        const next = { ...prev, ...patch };
        if (inputMode === "historical") {
          historicalSignalRef.current = next;
        }
        return next;
      });
      setConfigDirty(true);
    },
    [inputMode]
  );

  const updateDuration = useCallback(
    (val) => {
      setDurationSeconds(val);
      if (inputMode === "historical") {
        historicalDurationRef.current = val;
      }
      setConfigDirty(true);
    },
    [inputMode]
  );

  const buildRequestPayload = useCallback(
    (overrideSignal = null) => {
      if (inputMode === "historical" && historicalPayload) {
        const { observation, derived_inputs, assumptions } = historicalPayload;
        return {
          roads,
          signal: overrideSignal || signal,
          duration_seconds: durationSeconds,
          seed,
          thresholds,
          scenario_id: "historical",
          scenario_name: `${observation.road} · ${observation.date}`,
          source_mode: "historical",
          source_meta: {
            mode: "historical",
            area: observation.area,
            road: observation.road,
            date: observation.date,
            record_index: observation.record_index,
            observation,
            derived_inputs,
            assumptions,
            label: `Historical Traffic · ${observation.road} · ${observation.date}`,
          },
        };
      }

      return {
        roads,
        signal: overrideSignal || signal,
        duration_seconds: durationSeconds,
        seed,
        thresholds,
        scenario_id: scenarioId,
        scenario_name: scenarioName,
        source_mode: "manual",
        source_meta: {
          mode: "manual",
          label: scenarioName,
        },
      };
    },
    [
      inputMode,
      historicalPayload,
      roads,
      signal,
      durationSeconds,
      seed,
      thresholds,
      scenarioId,
      scenarioName,
    ]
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
      setInputModeState("manual");
      setScenarioId(scenario.id);
      setScenarioName(scenario.name);
      setRoads(scenario.roads);
      setSignal(scenario.signal);
      setDurationSeconds(scenario.duration_seconds || 300);
      setSeed(scenario.seed ?? 42);
      setThresholds(scenario.thresholds || DEFAULT_THRESHOLDS);
      manualDraftRef.current = {
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        roads: scenario.roads,
        signal: scenario.signal,
        durationSeconds: scenario.duration_seconds || 300,
        seed: scenario.seed ?? 42,
        thresholds: scenario.thresholds || DEFAULT_THRESHOLDS,
      };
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
            source_mode: "manual",
            source_meta: { mode: "manual", label: scenario.name },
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
      // Optimize against the active simulation run's configuration when available so
      // Analysis never mixes an un-applied draft selection with displayed results.
      const simPayload = simulationResult?.config
        ? {
            ...simulationResult.config,
            source_mode: simulationResult.source_mode || "manual",
            source_meta: simulationResult.source_meta || null,
          }
        : buildRequestPayload();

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
  }, [simulationResult, buildRequestPayload]);

  const applyRecommendedSignal = useCallback(
    async (recommendedSignal) => {
      if (!recommendedSignal) return;
      setSignal(recommendedSignal);
      if (inputMode === "historical") {
        historicalSignalRef.current = recommendedSignal;
      }
      const baseConfig = simulationResult?.config
        ? {
            ...simulationResult.config,
            signal: recommendedSignal,
            source_mode: simulationResult.source_mode || "manual",
            source_meta: simulationResult.source_meta || null,
          }
        : buildRequestPayload(recommendedSignal);
      await runSimulation(baseConfig);
    },
    [inputMode, simulationResult, buildRequestPayload, runSimulation]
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

  // Provenance strictly tied to the currently displayed simulationResult
  const activeRunSource = useMemo(() => {
    if (!simulationResult) return null;
    if (simulationResult.source_mode === "historical" && simulationResult.source_meta) {
      return simulationResult.source_meta;
    }
    return {
      mode: "manual",
      label: simulationResult.scenario_name || "Manual Simulation",
    };
  }, [simulationResult]);

  const simValue = useMemo(
    () => ({
      backendStatus,
      backendError,
      datasetHealth,
      checkHealthAndScenarios,
      predefinedScenarios,
      customScenarios,
      allScenarios,
      inputMode,
      setInputMode,
      datasetOptions,
      selectedArea,
      selectedRoad,
      selectedDate,
      selectedRecordIndex,
      historicalPayload,
      datasetLoading,
      datasetError,
      selectHistoricalArea,
      selectHistoricalRoad,
      selectHistoricalDate,
      retryDatasetLoad: () => fetchHistoricalState({ resetSignal: true }),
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
      activeRunSource,
      simLoading,
      simError,
      runSimulation,
      optimizationResult,
      comparisonResult,
      optLoading,
      optError,
      runOptimization,
      applyRecommendedSignal,
    }),
    [
      backendStatus,
      backendError,
      datasetHealth,
      checkHealthAndScenarios,
      predefinedScenarios,
      customScenarios,
      allScenarios,
      inputMode,
      setInputMode,
      datasetOptions,
      selectedArea,
      selectedRoad,
      selectedDate,
      selectedRecordIndex,
      historicalPayload,
      datasetLoading,
      datasetError,
      selectHistoricalArea,
      selectHistoricalRoad,
      selectHistoricalDate,
      fetchHistoricalState,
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
      activeRunSource,
      simLoading,
      simError,
      runSimulation,
      optimizationResult,
      comparisonResult,
      optLoading,
      optError,
      runOptimization,
      applyRecommendedSignal,
    ]
  );

  const playbackValue = useMemo(
    () => ({
      playbackTime,
      isPlaying,
      setIsPlaying,
      playbackSpeed,
      setPlaybackSpeed,
      stepForward,
      resetPlayback,
      scrubTo,
      currentStep,
    }),
    [
      playbackTime,
      isPlaying,
      playbackSpeed,
      stepForward,
      resetPlayback,
      scrubTo,
      currentStep,
    ]
  );

  return (
    <SimulationContext.Provider value={simValue}>
      <PlaybackContext.Provider value={playbackValue}>{children}</PlaybackContext.Provider>
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  const ctx = useContext(SimulationContext);
  if (!ctx) throw new Error("useSimulation must be used inside SimulationProvider");
  return ctx;
}

export function usePlayback() {
  const ctx = useContext(PlaybackContext);
  if (!ctx) throw new Error("usePlayback must be used inside SimulationProvider");
  return ctx;
}
