import React, { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronDown,
  ChevronUp,
  Database,
  Gauge,
  Info,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sliders,
  Timer,
  Trash2,
} from "lucide-react";
import { usePlayback, useSimulation } from "../context/SimulationContext";
import TrafficCanvas from "../components/TrafficCanvas";
import { CustomSelect, NumberStepper, SegmentedControl, SoftSlider } from "../components/ui";
import { formatSeconds, ROADS } from "../lib/playback";
import { MOTION_EASE, MOTION_SPRING, PAGE_TRANSITION } from "../lib/motion";

const SPEEDS = [0.5, 1, 2, 4];

const ROAD_TONE = {
  North: "#007F73",
  South: "#3B82F6",
  East: "#F59E0B",
  West: "#64748B",
};

const SIGNAL_ROWS = [
  { key: "ns_straight_left_green", label: "N/S straight + left", short: "N/S S+L", max: 90, color: "#007F73" },
  { key: "ns_right_green", label: "N/S protected right", short: "N/S R", max: 45, color: "#22C55E" },
  { key: "ew_straight_left_green", label: "E/W straight + left", short: "E/W S+L", max: 90, color: "#3B82F6" },
  { key: "ew_right_green", label: "E/W protected right", short: "E/W R", max: 45, color: "#60A5FA" },
];

const DURATION_OPTIONS = [
  { value: 120, label: "2m" },
  { value: 300, label: "5m" },
  { value: 600, label: "10m" },
  { value: 900, label: "15m" },
  { value: 1800, label: "30m" },
];

function congestionStyle(level) {
  const key = String(level || "").toLowerCase();
  if (key.includes("free")) {
    return { background: "var(--uf-accent-mist)", color: "var(--uf-accent)", borderColor: "rgba(0,127,115,0.18)" };
  }
  if (key.includes("moderate")) {
    return { background: "rgba(245,158,11,0.10)", color: "#B45309", borderColor: "rgba(245,158,11,0.28)" };
  }
  if (key.includes("heavy")) {
    return { background: "rgba(249,115,22,0.10)", color: "#C2410C", borderColor: "rgba(249,115,22,0.26)" };
  }
  if (key.includes("severe")) {
    return { background: "rgba(239,68,68,0.08)", color: "#DC2626", borderColor: "rgba(239,68,68,0.24)" };
  }
  return { background: "var(--uf-surface-2)", color: "var(--uf-muted)", borderColor: "var(--uf-line)" };
}

function PlaybackDock({
  simulationResult,
  playbackTime,
  maxT,
  isPlaying,
  setIsPlaying,
  stepForward,
  resetPlayback,
  playbackSpeed,
  setPlaybackSpeed,
  scrubTo,
  isFullscreen,
  toggleFullscreen,
}) {
  const disabled = !simulationResult;

  return (
    <div className="pointer-events-auto uf-glass--dark rounded-[16px] px-2.5 py-2 flex flex-wrap items-center gap-2 sm:gap-2.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setIsPlaying((p) => !p)}
          className="w-9 h-9 rounded-[11px] bg-[#F8FAFC] text-[#16181D] flex items-center justify-center shadow-[0_4px_14px_-6px_rgba(0,0,0,0.55)] hover:bg-white disabled:opacity-40 transition-colors"
          aria-label={isPlaying ? "Pause playback" : "Play simulation"}
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={stepForward}
          className="w-8 h-8 rounded-[9px] text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-35 flex items-center justify-center transition-colors"
          title="Step forward 1 second"
          aria-label="Step forward 1 second"
        >
          <SkipForward className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={resetPlayback}
          className="w-8 h-8 rounded-[9px] text-white/70 hover:text-white hover:bg-white/10 disabled:opacity-35 flex items-center justify-center transition-colors"
          title="Reset playback"
          aria-label="Reset playback"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 min-w-[150px] flex items-center gap-2">
        <span className="font-mono-num text-[10.5px] font-semibold text-white/90 w-10">
          {formatSeconds(playbackTime)}
        </span>
        <SoftSlider
          value={Math.floor(playbackTime)}
          min={0}
          max={maxT}
          step={1}
          disabled={disabled}
          onChange={scrubTo}
          accent="#5EEAD4"
          label="Simulation timeline"
          className="flex-1"
        />
        <span className="font-mono-num text-[10px] text-white/45 w-10 text-right">
          {formatSeconds(maxT)}
        </span>
      </div>

      <div className="flex items-center gap-0.5 rounded-[10px] bg-white/10 p-0.5">
        {SPEEDS.map((speed) => (
          <button
            key={speed}
            type="button"
            disabled={disabled}
            onClick={() => setPlaybackSpeed(speed)}
            className={`px-1.5 sm:px-2 py-1 rounded-[8px] font-mono-num text-[10px] font-semibold transition-colors disabled:opacity-40 ${
              playbackSpeed === speed
                ? "bg-[#F8FAFC] text-[#16181D]"
                : "text-white/60 hover:text-white"
            }`}
            aria-label={`Playback speed ${speed} times`}
          >
            {speed}×
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={toggleFullscreen}
        className="w-8 h-8 rounded-[9px] text-white/70 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
        aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
      >
        {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}

function LiveStrip({ currentStep, highlightRoad, setHighlightRoad }) {
  return (
    <div className="uf-card px-2.5 py-2 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1">
        {ROADS.map((road, idx) => {
          const active = highlightRoad === idx;
          return (
            <button
              key={road}
              type="button"
              onClick={() => setHighlightRoad((prev) => (prev === idx ? null : idx))}
              className={`uf-chip transition-colors ${active ? "uf-chip--accent" : ""}`}
              title={`Highlight ${road} approach`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: active ? "var(--uf-accent)" : ROAD_TONE[road] }}
              />
              <span>{road}</span>
              <span className="font-mono-num text-[11px] font-semibold">
                {currentStep?.road_queues?.[road] ?? "—"}
              </span>
            </button>
          );
        })}
      </div>

      {currentStep && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[10.5px] text-[var(--uf-muted)]">
          <span>
            Cleared{" "}
            <strong className="font-mono-num font-semibold text-[var(--uf-ink)]">
              {currentStep.cumulative_departures}
            </strong>
          </span>
          <span>
            Waiting{" "}
            <strong className="font-mono-num font-semibold text-[var(--uf-ink)]">
              {currentStep.total_queue}
            </strong>
          </span>
          {currentStep.congestion_level && (
            <span
              className="inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[10px] font-bold"
              style={congestionStyle(currentStep.congestion_level)}
            >
              {currentStep.congestion_level}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function SystemStatusStrip({
  backendStatus,
  backendError,
  datasetHealth,
  datasetError,
  datasetLoading,
  onRetry,
}) {
  const isOffline = backendStatus === "offline";
  const isChecking = backendStatus === "checking";
  const dsReady = !isOffline && datasetHealth?.status === "ready" && !datasetError;
  const dsChecking = !isOffline && (datasetHealth?.status === "checking" || datasetLoading);

  const backendDot = isOffline
    ? "bg-[#EF4444]"
    : isChecking
    ? "bg-[#F59E0B] animate-pulse"
    : "bg-[#22C55E]";
  const backendLabel = isOffline
    ? "Backend not loaded"
    : isChecking
    ? "Checking backend…"
    : "Backend ready";

  const dsDot = isOffline
    ? "bg-[#94A3B8]"
    : dsChecking
    ? "bg-[#F59E0B] animate-pulse"
    : dsReady
    ? "bg-[#22C55E]"
    : "bg-[#EF4444]";
  const dsLabel = isOffline
    ? "Dataset waiting for backend"
    : dsChecking
    ? "Checking dataset…"
    : dsReady
    ? `Dataset ready (${Number(datasetHealth.records || 0).toLocaleString()} rows)`
    : "Dataset not loaded";

  const allReady = backendStatus === "online" && dsReady;

  return (
    <div className="uf-panel px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--uf-ink-soft)]" title={backendError || undefined}>
          <span className={`w-1.5 h-1.5 rounded-full ${backendDot}`} />
          <span className={isOffline ? "text-[#DC2626]" : ""}>{backendLabel}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--uf-ink-soft)]" title={datasetError || datasetHealth?.error || undefined}>
          <span className={`w-1.5 h-1.5 rounded-full ${dsDot}`} />
          <span className={!isOffline && !dsChecking && !dsReady ? "text-[#DC2626]" : ""}>{dsLabel}</span>
        </span>
      </div>

      <div className="flex items-center gap-2">
        {allReady ? (
          <span className="font-mono-num text-[10.5px] font-semibold text-[var(--uf-accent)]">
            All systems ready
          </span>
        ) : (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#DC2626] hover:underline"
          >
            <RefreshCw className="w-3 h-3" />
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

function SimulatorViewportColumn({
  simulationResult,
  activeRunSource,
  scenarioName,
  maxT,
  highlightRoad,
  setHighlightRoad,
  backendStatus,
  backendError,
  datasetHealth,
  datasetError,
  datasetLoading,
  checkHealthAndScenarios,
  retryDatasetLoad,
}) {
  const {
    playbackTime,
    isPlaying,
    setIsPlaying,
    playbackSpeed,
    setPlaybackSpeed,
    stepForward,
    resetPlayback,
    scrubTo,
    currentStep,
  } = usePlayback();

  return (
    <div className="lg:col-span-7 min-w-0 space-y-2.5">
      <TrafficCanvas
        simulation={simulationResult}
        playbackTime={playbackTime}
        title={activeRunSource?.mode === "historical" ? `${activeRunSource.road} · ${activeRunSource.date}` : simulationResult?.scenario_name || scenarioName}
        highlightRoad={highlightRoad}
        fitMode="contain"
        heightClass="h-[min(620px,calc(100vh-275px))] min-h-[420px]"
        bottomOverlay={({ toggleFullscreen, isFullscreen }) => (
          <PlaybackDock
            simulationResult={simulationResult}
            playbackTime={playbackTime}
            maxT={maxT}
            isPlaying={isPlaying}
            setIsPlaying={setIsPlaying}
            stepForward={stepForward}
            resetPlayback={resetPlayback}
            playbackSpeed={playbackSpeed}
            setPlaybackSpeed={setPlaybackSpeed}
            scrubTo={scrubTo}
            isFullscreen={isFullscreen}
            toggleFullscreen={toggleFullscreen}
          />
        )}
      />
      <LiveStrip
        currentStep={currentStep}
        highlightRoad={highlightRoad}
        setHighlightRoad={setHighlightRoad}
      />
      <SystemStatusStrip
        backendStatus={backendStatus}
        backendError={backendError}
        datasetHealth={datasetHealth}
        datasetError={datasetError}
        datasetLoading={datasetLoading}
        onRetry={() => {
          checkHealthAndScenarios();
          if (datasetError) retryDatasetLoad();
        }}
      />
    </div>
  );
}

export default function Simulator() {
  const {
    backendStatus,
    backendError,
    datasetHealth,
    checkHealthAndScenarios,
    allScenarios,
    customScenarios,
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
    retryDatasetLoad,
    scenarioId,
    roads,
    signal,
    durationSeconds,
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
    scenarioName,
  } = useSimulation();

  const [moreOpen, setMoreOpen] = useState(false);
  const [assumptionsOpen, setAssumptionsOpen] = useState(false);
  const [advRoad, setAdvRoad] = useState("North");
  const [presetName, setPresetName] = useState("");
  const [highlightRoad, setHighlightRoad] = useState(null);

  const maxT = Math.max(0, (simulationResult?.summary?.duration_seconds || durationSeconds) - 1);
  const cycleDuration =
    signal.ns_straight_left_green +
    signal.ns_right_green +
    signal.ew_straight_left_green +
    signal.ew_right_green +
    4 * (signal.yellow_duration + signal.all_red_duration);
  const greenTotal =
    signal.ns_straight_left_green +
    signal.ns_right_green +
    signal.ew_straight_left_green +
    signal.ew_right_green;
  const clearanceTotal = 4 * (signal.yellow_duration + signal.all_red_duration);

  const allTurnsValid = ROADS.every((r) => {
    const c = roads[r];
    return Math.abs(c.left_pct + c.straight_pct + c.right_pct - 100) <= 0.1;
  });

  const advCfg = roads[advRoad];
  const advSum = Number((advCfg.left_pct + advCfg.straight_pct + advCfg.right_pct).toFixed(1));
  const activeScenario = allScenarios.find((s) => s.id === scenarioId);
  const isCustom = customScenarios.some((s) => s.id === scenarioId);
  const isHistorical = inputMode === "historical";
  const historicalObs = historicalPayload?.observation;
  const historicalDerived = historicalPayload?.derived_inputs;
  const historicalAssumptions = historicalPayload?.assumptions;
  const canRunHistorical = !isHistorical || (Boolean(historicalObs) && !datasetLoading && !datasetError);

  const scenarioOptions = (
    allScenarios.length > 0
      ? allScenarios
      : [{ id: scenarioId, name: scenarioName, category: "Simulated Input" }]
  ).map((scenario) => ({
    value: scenario.id,
    label: `${scenario.name} (${scenario.category})`,
  }));

  const areaOptions = (datasetOptions.areas || []).map((area) => ({
    value: area,
    label: area,
  }));

  const roadOptions = (datasetOptions.roads || []).map((road) => ({
    value: road,
    label: road,
  }));

  const dateOptions = (datasetOptions.dates || []).map((dt) => ({
    value: dt,
    label: dt,
  }));

  const duplicateRecordOptions = (historicalPayload?.matching_records || []).map((rec, idx) => ({
    value: idx,
    label: `Record #${idx + 1} · Vol ${Math.round(rec.traffic_volume).toLocaleString()} · Speed ${rec.average_speed}`,
  }));

  return (
    <motion.div {...PAGE_TRANSITION} className="max-w-[1420px] mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="uf-kicker uf-kicker--accent">Simulator · one-second timesteps</div>
          <h1 className="font-display text-[clamp(30px,3.6vw,46px)] leading-[1.02] font-extrabold tracking-[-0.04em] text-[var(--uf-ink)] mt-1.5">
            Tune the junction.
          </h1>
          <p className="mt-2 max-w-[620px] text-[12.5px] leading-relaxed text-[var(--uf-muted)]">
            {isHistorical
              ? "Select a Bengaluru traffic observation to derive four-road arrival demand automatically."
              : activeScenario?.description ||
                "Adjust demand and green time, then watch every vehicle follow the same matrix."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isHistorical ? (
            <div className="uf-panel flex items-center gap-2 rounded-[13px] px-2.5 py-1.5">
              <span className="uf-kicker uf-kicker--xs hidden sm:block">Scenario</span>
              <CustomSelect
                value={scenarioId}
                options={scenarioOptions}
                onChange={(val) => {
                  const found = allScenarios.find((s) => s.id === val);
                  if (found) loadScenario(found, true, false);
                }}
                variant="ghost"
                ariaLabel="Traffic scenario"
                className="w-[clamp(220px,24vw,300px)] max-w-full"
              />
              {configDirty && (
                <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-md bg-[#F59E0B]/20 text-[#B45309]">
                  edited
                </span>
              )}
              {isCustom && (
                <button
                  type="button"
                  onClick={() => deleteCustomScenario(scenarioId)}
                  className="p-1 rounded-md text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                  title="Delete saved preset"
                  aria-label="Delete saved preset"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="uf-panel flex items-center gap-2 rounded-[13px] px-3 py-2">
              <span className="uf-kicker uf-kicker--xs">Observation</span>
              <span className="text-[12.5px] font-bold text-[var(--uf-ink)] truncate max-w-[240px]">
                {historicalObs ? `${historicalObs.road} · ${historicalObs.date}` : "Loading…"}
              </span>
              {configDirty && (
                <span className="text-[9px] font-extrabold uppercase tracking-[0.12em] px-1.5 py-0.5 rounded-md bg-[#F59E0B]/20 text-[#B45309]">
                  ready
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={!allTurnsValid || !canRunHistorical || simLoading}
            onClick={() => runSimulation(null, true)}
            className="uf-btn uf-btn-primary uf-btn--lg"
          >
            {simLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Play className="w-4 h-4" />
            )}
            {simLoading ? "Simulating…" : configDirty ? "Apply & simulate" : "Run simulation"}
          </button>
        </div>
      </header>

      {simError && (
        <div className="rounded-[14px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-[12px] font-medium text-[#DC2626]">
          {simError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-start">
        <SimulatorViewportColumn
          simulationResult={simulationResult}
          activeRunSource={activeRunSource}
          scenarioName={scenarioName}
          maxT={maxT}
          highlightRoad={highlightRoad}
          setHighlightRoad={setHighlightRoad}
          backendStatus={backendStatus}
          backendError={backendError}
          datasetHealth={datasetHealth}
          datasetError={datasetError}
          datasetLoading={datasetLoading}
          checkHealthAndScenarios={checkHealthAndScenarios}
          retryDatasetLoad={retryDatasetLoad}
        />

        <div className="lg:col-span-5 min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <SegmentedControl
              options={[
                { value: "manual", label: "Manual Simulation", icon: <Sliders className="w-3.5 h-3.5" /> },
                { value: "historical", label: "Historical Traffic", icon: <Database className="w-3.5 h-3.5" /> },
              ]}
              value={inputMode}
              onChange={setInputMode}
              layoutId="sim-input-mode"
              className="w-full justify-between"
            />
          </div>

          <section className="uf-card p-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[11px] uf-clay flex items-center justify-center text-[var(--uf-accent)]">
                {isHistorical ? <Database className="w-4 h-4" /> : <Gauge className="w-4 h-4" />}
              </span>
              <div className="min-w-0">
                <div className="uf-kicker uf-kicker--xs">
                  {isHistorical ? "Historical observation" : "Demand"}
                </div>
                <h2 className="font-display text-[15.5px] font-bold tracking-[-0.02em] text-[var(--uf-ink)]">
                  {isHistorical ? "Bengaluru dataset" : "Traffic density"}
                </h2>
              </div>
              <span className="uf-chip ml-auto">
                {isHistorical
                  ? historicalDerived
                    ? `${historicalDerived.per_road_vehicles_per_minute} veh/min/road`
                    : "CSV"
                  : "veh/min"}
              </span>
            </div>

            {!isHistorical ? (
              <div className="mt-3.5 space-y-3">
                {ROADS.map((road) => (
                  <div key={road}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--uf-ink-soft)]">
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: ROAD_TONE[road] }}
                        />
                        {road}
                      </span>
                      <span className="font-mono-num text-[11px] font-semibold text-[var(--uf-ink)]">
                        {roads[road].vehicles_per_minute}
                      </span>
                    </div>
                    <SoftSlider
                      value={Math.min(50, roads[road].vehicles_per_minute)}
                      min={0}
                      max={50}
                      step={1}
                      accent={ROAD_TONE[road]}
                      label={`${road} vehicles per minute`}
                      onChange={(value) => updateRoad(road, { vehicles_per_minute: value })}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-3.5 space-y-3">
                {datasetError ? (
                  <div className="rounded-[12px] border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-[11.5px] text-[#DC2626] space-y-2">
                    <div className="font-semibold">{datasetError}</div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={retryDatasetLoad}
                        className="uf-btn uf-btn-ghost px-2.5 py-1 text-[11px]"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Retry dataset
                      </button>
                      <button
                        type="button"
                        onClick={() => setInputMode("manual")}
                        className="text-[11px] font-semibold underline"
                      >
                        Use Manual Simulation
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="block">
                        <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">Area</span>
                        <CustomSelect
                          value={selectedArea}
                          options={areaOptions}
                          disabled={datasetLoading || !areaOptions.length}
                          onChange={selectHistoricalArea}
                          ariaLabel="Dataset area"
                          className="mt-1"
                        />
                      </div>

                      <div className="block">
                        <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                          Road / Intersection
                        </span>
                        <CustomSelect
                          value={selectedRoad}
                          options={roadOptions}
                          disabled={datasetLoading || !roadOptions.length}
                          onChange={selectHistoricalRoad}
                          ariaLabel="Dataset road or intersection"
                          className="mt-1"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                      <div className="block sm:col-span-2">
                        <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                          Observation Date ({datasetOptions.dates?.length || 0} available)
                        </span>
                        <CustomSelect
                          value={selectedDate}
                          options={dateOptions}
                          disabled={datasetLoading || !dateOptions.length}
                          onChange={(dt) => selectHistoricalDate(dt, 0)}
                          mono
                          ariaLabel="Observation date"
                          className="mt-1"
                        />
                      </div>
                    </div>

                    {historicalObs?.duplicate_count > 1 && (
                      <div className="block">
                        <span className="text-[9.5px] font-semibold text-[#B45309]">
                          Multiple records on {selectedDate} ({historicalObs.duplicate_count} entries)
                        </span>
                        <CustomSelect
                          value={selectedRecordIndex}
                          options={duplicateRecordOptions}
                          disabled={datasetLoading}
                          onChange={(idx) => selectHistoricalDate(selectedDate, Number(idx))}
                          mono
                          ariaLabel="Matching observation record"
                          className="mt-1"
                        />
                      </div>
                    )}

                    {datasetLoading && !historicalObs ? (
                      <div className="py-4 text-center text-[11.5px] text-[var(--uf-muted)]">
                        Loading observation…
                      </div>
                    ) : (
                      historicalObs && (
                        <div className="rounded-[13px] uf-inset p-3 space-y-2.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-semibold text-[var(--uf-ink-soft)]">
                              Source: {historicalAssumptions?.source_label || "Bengaluru Traffic Dataset"}
                            </span>
                            <span className="font-mono-num text-[var(--uf-muted)]">
                              {historicalObs.date}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 text-[11px]">
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Traffic Volume</div>
                              <div className="font-mono-num font-bold text-[var(--uf-ink)]">
                                {Math.round(historicalObs.traffic_volume).toLocaleString()}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Avg Speed</div>
                              <div className="font-mono-num font-bold text-[var(--uf-ink)]">
                                {historicalObs.average_speed}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Congestion</div>
                              <div className="font-mono-num font-bold text-[var(--uf-ink)]">
                                {historicalObs.congestion_level}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Travel Time Idx</div>
                              <div className="font-mono-num font-semibold text-[var(--uf-ink-soft)]">
                                {historicalObs.travel_time_index}
                              </div>
                            </div>
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Capacity Util.</div>
                              <div className="font-mono-num font-semibold text-[var(--uf-ink-soft)]">
                                {historicalObs.road_capacity_utilization}%
                              </div>
                            </div>
                            <div>
                              <div className="text-[9.5px] text-[var(--uf-faint)]">Est. Total/min</div>
                              <div className="font-mono-num font-semibold text-[var(--uf-accent)]">
                                {historicalDerived?.estimated_vehicles_per_minute}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[rgba(22,24,29,0.08)] text-[10px] text-[var(--uf-muted)]">
                            <span className="uf-chip py-0.5 px-2 text-[10px]">
                              Weather: {historicalObs.weather_conditions}
                            </span>
                            <span className="uf-chip py-0.5 px-2 text-[10px]">
                              Incidents: {historicalObs.incident_reports}
                            </span>
                          </div>

                          <div className="pt-1 border-t border-[rgba(22,24,29,0.08)]">
                            <button
                              type="button"
                              onClick={() => setAssumptionsOpen((v) => !v)}
                              className="flex items-start gap-1.5 text-left text-[10.5px] text-[var(--uf-muted)] hover:text-[var(--uf-ink)]"
                            >
                              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[var(--uf-accent)]" />
                              <span>
                                Traffic demand is estimated from the selected dataset record using assumed directional and turning proportions.
                              </span>
                            </button>
                            {assumptionsOpen && historicalAssumptions && (
                              <div className="mt-2 rounded-[9px] bg-white/80 p-2 text-[10px] leading-relaxed text-[var(--uf-muted)] space-y-1">
                                <div>{historicalAssumptions.normalization_formula}</div>
                                <div className="font-mono-num">
                                  Directional: N 25% · S 25% · E 25% · W 25% | Turns: L 25% · S 50% · R 25%
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    )}
                  </>
                )}
              </div>
            )}
          </section>

          <section className="uf-card p-4">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-[11px] uf-clay flex items-center justify-center text-[var(--uf-accent)]">
                <Timer className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="uf-kicker uf-kicker--xs">Signal timing</div>
                <h2 className="font-display text-[15.5px] font-bold tracking-[-0.02em] text-[var(--uf-ink)]">
                  Green split
                </h2>
              </div>
              <span className="uf-chip ml-auto">{cycleDuration}s cycle</span>
            </div>

            <div className="mt-3.5">
              <div className="flex h-2.5 w-full rounded-full overflow-hidden uf-inset">
                {SIGNAL_ROWS.map((row) => (
                  <motion.div
                    key={row.key}
                    layout
                    transition={MOTION_SPRING}
                    style={{
                      width: `${(signal[row.key] / cycleDuration) * 100}%`,
                      backgroundColor: row.color,
                    }}
                    title={`${row.label}: ${signal[row.key]}s`}
                  />
                ))}
                <motion.div
                  layout
                  transition={MOTION_SPRING}
                  className="bg-[#F59E0B]"
                  style={{ width: `${(signal.yellow_duration * 4 / cycleDuration) * 100}%` }}
                  title={`Yellow clearance: ${signal.yellow_duration}s per transition`}
                />
                <motion.div
                  layout
                  transition={MOTION_SPRING}
                  className="bg-[#CBD3DD]"
                  style={{ width: `${(signal.all_red_duration * 4 / cycleDuration) * 100}%` }}
                  title={`All-red clearance: ${signal.all_red_duration}s per transition`}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[9.5px] text-[var(--uf-faint)]">
                <span>Green {greenTotal}s</span>
                <span>Clearance {clearanceTotal}s</span>
              </div>
            </div>

            <div className="mt-3.5">
              {SIGNAL_ROWS.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-2 py-1.5 border-b border-[var(--uf-line)] last:border-0"
                >
                  <span className="flex items-center gap-2 text-[11.5px] font-semibold text-[var(--uf-ink-soft)] min-w-0">
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="truncate">{row.label}</span>
                  </span>
                  <NumberStepper
                    value={signal[row.key]}
                    min={5}
                    max={row.max}
                    step={1}
                    suffix="s"
                    width="w-10"
                    ariaLabel={row.label}
                    onChange={(value) => updateSignal({ [row.key]: value })}
                  />
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="mt-3.5 w-full flex items-center justify-between gap-2 pt-3 border-t border-[var(--uf-line)] text-[11.5px] font-semibold text-[var(--uf-muted)] hover:text-[var(--uf-ink)] transition-colors"
              aria-expanded={moreOpen}
            >
              <span>{isHistorical ? "Clearance & simulation length" : "Turning splits, clearance & presets"}</span>
              {moreOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            <AnimatePresence initial={false}>
              {moreOpen && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{
                    opacity: 1,
                    height: "auto",
                    transition: { duration: 0.24, ease: MOTION_EASE },
                  }}
                  exit={{ opacity: 0, height: 0, transition: { duration: 0.16, ease: MOTION_EASE } }}
                  className="overflow-hidden"
                >
                  <div className="pt-3 space-y-3.5">
                    {!isHistorical && (
                      <>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="uf-kicker uf-kicker--xs">Turning splits · {advRoad}</span>
                            <span
                              className={`font-mono-num text-[10.5px] font-semibold ${
                                Math.abs(advSum - 100) <= 0.1 ? "text-[var(--uf-accent)]" : "text-[#DC2626]"
                              }`}
                            >
                              {advSum}%
                            </span>
                          </div>
                          <SegmentedControl
                            options={ROADS.map((road) => ({ value: road, label: road }))}
                            value={advRoad}
                            onChange={setAdvRoad}
                            layoutId="sim-adv-road"
                            className="w-full justify-between"
                          />
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                          {[
                            { key: "left_pct", label: "Left %" },
                            { key: "straight_pct", label: "Straight %" },
                            { key: "right_pct", label: "Right %" },
                          ].map((turn) => (
                            <div key={turn.key}>
                              <div className="text-[9.5px] font-semibold text-[var(--uf-faint)] mb-1">
                                {turn.label}
                              </div>
                              <NumberStepper
                                value={advCfg[turn.key]}
                                min={0}
                                max={100}
                                step={1}
                                width="w-9"
                                ariaLabel={`${advRoad} ${turn.label}`}
                                onChange={(value) => updateRoad(advRoad, { [turn.key]: value })}
                              />
                            </div>
                          ))}
                        </div>

                        {Math.abs(advSum - 100) > 0.1 && (
                          <div className="text-[10.5px] font-medium text-[#DC2626]">
                            Turning splits total {advSum}% — adjust to exactly 100% before running.
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <label className="block">
                            <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                              Discharge (veh/s)
                            </span>
                            <input
                              type="number"
                              step={0.05}
                              min={0.1}
                              max={3}
                              value={advCfg.discharge_rate}
                              onChange={(e) =>
                                updateRoad(advRoad, {
                                  discharge_rate: Math.max(0.1, Math.min(3, Number(e.target.value))),
                                })
                              }
                              className="uf-field mt-1 font-mono-num text-[11.5px]"
                              aria-label={`${advRoad} discharge rate`}
                            />
                          </label>
                          <div>
                            <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                              Initial queue
                            </span>
                            <div className="mt-1">
                              <NumberStepper
                                value={advCfg.initial_queue}
                                min={0}
                                max={200}
                                step={1}
                                width="w-10"
                                ariaLabel={`${advRoad} initial queue`}
                                onChange={(value) => updateRoad(advRoad, { initial_queue: value })}
                              />
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">Yellow (s)</span>
                        <div className="mt-1">
                          <NumberStepper
                            value={signal.yellow_duration}
                            min={2}
                            max={8}
                            step={1}
                            suffix="s"
                            width="w-8"
                            ariaLabel="Yellow duration"
                            onChange={(value) => updateSignal({ yellow_duration: value })}
                          />
                        </div>
                      </div>
                      <div>
                        <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                          All-red (s)
                        </span>
                        <div className="mt-1">
                          <NumberStepper
                            value={signal.all_red_duration}
                            min={1}
                            max={6}
                            step={1}
                            suffix="s"
                            width="w-8"
                            ariaLabel="All-red duration"
                            onChange={(value) => updateSignal({ all_red_duration: value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[9.5px] font-semibold text-[var(--uf-faint)] mb-1">
                        Simulation length
                      </div>
                      <SegmentedControl
                        options={DURATION_OPTIONS}
                        value={durationSeconds}
                        onChange={(value) => updateDuration(value)}
                        layoutId="sim-duration"
                        className="w-full justify-between"
                      />
                    </div>

                    {!isHistorical && (
                      <div className="pt-1">
                        <div className="text-[9.5px] font-semibold text-[var(--uf-faint)] mb-1">
                          Save as preset
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            placeholder="Preset name"
                            value={presetName}
                            onChange={(e) => setPresetName(e.target.value)}
                            className="uf-field flex-1"
                          />
                          <button
                            type="button"
                            disabled={!presetName.trim()}
                            onClick={() => {
                              saveCustomScenario(presetName);
                              setPresetName("");
                            }}
                            className="uf-btn uf-btn-ink px-3 py-2 text-[11px]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Save
                          </button>
                        </div>
                        <p className="mt-1.5 text-[9.5px] text-[var(--uf-faint)]">
                          Presets stay in this browser.
                        </p>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>
      </div>
    </motion.div>
  );
}
