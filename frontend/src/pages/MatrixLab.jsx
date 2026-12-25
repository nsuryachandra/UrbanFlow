import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Activity, ArrowRight, Calculator, Loader2, Play } from "lucide-react";
import { usePlayback, useSimulation } from "../context/SimulationContext";
import MatrixBracket from "../components/MatrixBracket";
import TrafficCanvas from "../components/TrafficCanvas";
import { SegmentedControl, SoftSlider } from "../components/ui";
import { api } from "../lib/api";
import { MOTION_SPRING, PAGE_TRANSITION } from "../lib/motion";
import { getTurnType, ROADS } from "../lib/playback";

const ROAD_TONES = {
  North: "#007F73",
  South: "#3B82F6",
  East: "#F59E0B",
  West: "#64748B",
};

const CONCEPTS = [
  {
    id: "representation",
    short: "Representation",
    title: "Matrix representation",
    formula: "M[i, j] = vehicles from road i to road j",
    blurb:
      "Every movement becomes one cell in a 4×4 matrix. Rows are incoming roads, columns are outgoing roads, and diagonal cells stay at zero because U-turns are excluded.",
  },
  {
    id: "addition",
    short: "Addition",
    title: "Matrix addition",
    formula: "V = Q + A",
    blurb:
      "Each second, new arrivals A are added element-wise to the existing queue Q. The result V is the total set of vehicles available to depart.",
  },
  {
    id: "subtraction",
    short: "Subtraction",
    title: "Matrix subtraction",
    formula: "Q′ = V − D",
    blurb:
      "Permitted departures D are the smaller of available vehicles V and permitted capacity C. Subtracting them leaves the next queue Q′ — never below zero.",
  },
  {
    id: "scalar",
    short: "Scalar",
    title: "Scalar multiplication",
    formula: "Capacity = discharge rate × green duration",
    blurb:
      "Discharge rate in vehicles per second is a scalar. Multiply it by the green phase length to see the theoretical number of vehicles a single phase can clear.",
  },
  {
    id: "multiplication",
    short: "Multiplication",
    title: "Matrix multiplication",
    formula: "F = diag(v) × P",
    blurb:
      "The diagonal volume matrix diag(v) distributes each road's demand through the turning proportion matrix P to produce movement flows F.",
  },
];

function Operator({ children }) {
  return (
    <span className="w-8 h-8 shrink-0 rounded-full uf-clay flex items-center justify-center font-mono-num text-[15px] font-semibold text-[var(--uf-muted)]">
      {children}
    </span>
  );
}

function StatTile({ label, value, accent = false }) {
  return (
    <div
      className={`rounded-[10px] px-1.5 py-2 text-center ${
        accent ? "uf-clay--accent rounded-[10px]" : "uf-inset rounded-[10px]"
      }`}
    >
      <div className="text-[8.5px] font-extrabold uppercase tracking-[0.12em] text-[var(--uf-faint)]">
        {label}
      </div>
      <div
        className={`font-mono-num text-[14px] font-semibold mt-0.5 ${
          accent ? "text-[var(--uf-accent)]" : "text-[var(--uf-ink)]"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export default function MatrixLab() {
  const {
    simulationResult,
    activeRunSource,
    simLoading,
    runSimulation,
    signal,
    roads,
  } = useSimulation();
  const { playbackTime, scrubTo } = usePlayback();

  const [activeConcept, setActiveConcept] = useState("addition");
  const [selectedCell, setSelectedCell] = useState([0, 1]);
  const [selectedRoad, setSelectedRoad] = useState(null);
  const [manualMode, setManualMode] = useState(false);

  const [manualVolumes, setManualVolumes] = useState([100, 80, 120, 90]);
  const [manualProps] = useState([
    [0.0, 0.5, 0.25, 0.25],
    [0.5, 0.0, 0.25, 0.25],
    [0.25, 0.25, 0.0, 0.5],
    [0.25, 0.25, 0.5, 0.0],
  ]);
  const [manualQ, setManualQ] = useState([
    [0, 5, 2, 3],
    [4, 0, 1, 2],
    [2, 2, 0, 6],
    [1, 2, 4, 0],
  ]);
  const [manualA, setManualA] = useState([
    [0, 2, 1, 0],
    [1, 0, 0, 1],
    [0, 1, 0, 2],
    [0, 0, 1, 0],
  ]);
  const [manualC, setManualC] = useState([
    [0, 4, 2, 0],
    [3, 0, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ]);
  const [manualRate, setManualRate] = useState(0.6);
  const [manualGreen, setManualGreen] = useState(25);
  const [manualResult, setManualResult] = useState(null);
  const [manualError, setManualError] = useState(null);
  const manualReqSeqRef = useRef(0);

  const steps = simulationResult?.steps || [];
  const selectedT = Math.min(Math.max(0, Math.floor(playbackTime)), Math.max(0, steps.length - 1));
  const step = steps[selectedT] || null;

  const runManualCalculation = async () => {
    const reqId = ++manualReqSeqRef.current;
    setManualError(null);
    try {
      const result = await api.calculateMatrices({
        volumes: manualVolumes,
        proportions: manualProps,
        queue: manualQ,
        arrivals: manualA,
        capacity: manualC,
        discharge_rate: manualRate,
        green_duration: manualGreen,
      });
      if (reqId !== manualReqSeqRef.current) return;
      setManualResult(result);
    } catch (error) {
      if (reqId !== manualReqSeqRef.current) return;
      setManualError(error.message);
    }
  };

  useEffect(() => {
    if (manualMode) {
      runManualCalculation();
    }
  }, [manualMode, manualVolumes, manualQ, manualA, manualC, manualRate, manualGreen]);

  const activeVolumes = manualMode
    ? manualVolumes
    : simulationResult?.matrices?.volumes || manualVolumes;
  const diagVolumesMatrix = [
    [Math.round(activeVolumes[0]), 0, 0, 0],
    [0, Math.round(activeVolumes[1]), 0, 0],
    [0, 0, Math.round(activeVolumes[2]), 0],
    [0, 0, 0, Math.round(activeVolumes[3])],
  ];

  const movementInfo = (() => {
    if (!selectedCell) return null;
    if (!manualMode && !step) return null;

    const [row, column] = selectedCell;
    const turn = getTurnType(row, column);
    const live = !manualMode;

    return {
      from: ROADS[row],
      to: ROADS[column],
      turn: turn.charAt(0).toUpperCase() + turn.slice(1),
      q: live ? step.queue_matrix[row][column] : manualQ[row][column],
      a: live ? step.arrivals_matrix[row][column] : manualA[row][column],
      v: live
        ? step.available_matrix[row][column]
        : manualResult?.matrix_addition?.available?.[row]?.[column] ??
          manualQ[row][column] + manualA[row][column],
      c: live ? step.capacity_matrix[row][column] : manualC[row][column],
      d: live
        ? step.departures_matrix[row][column]
        : manualResult?.matrix_subtraction?.departures?.[row]?.[column] ?? 0,
      qNext: live
        ? step.next_queue_matrix[row][column]
        : manualResult?.matrix_subtraction?.next_queue?.[row]?.[column] ?? 0,
    };
  })();

  const activeMeta = CONCEPTS.find((concept) => concept.id === activeConcept) || CONCEPTS[0];
  const conceptIndex = CONCEPTS.findIndex((concept) => concept.id === activeConcept);

  return (
    <motion.div {...PAGE_TRANSITION} className="max-w-[1420px] mx-auto px-4 sm:px-6 py-7 space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="uf-kicker uf-kicker--accent">
            {activeRunSource?.mode === "historical"
              ? `Matrix Lab · Historical Traffic · ${activeRunSource.road} · ${activeRunSource.date}`
              : "Matrix Lab · NumPy 4×4 operations"}
          </div>
          <h1 className="font-display text-[clamp(30px,3.6vw,46px)] leading-[1.02] font-extrabold tracking-[-0.04em] text-[var(--uf-ink)] mt-1.5">
            See the arithmetic.
          </h1>
          <p className="mt-2 max-w-[640px] text-[12.5px] leading-relaxed text-[var(--uf-muted)]">
            Click any matrix cell to trace that exact vehicle movement on the junction. Every
            number below is the same value the simulation engine uses.
          </p>
        </div>

        <SegmentedControl
          options={[
            { value: "live", label: "Live simulation", icon: <Activity className="w-3.5 h-3.5" /> },
            { value: "manual", label: "Manual inputs", icon: <Calculator className="w-3.5 h-3.5" /> },
          ]}
          value={manualMode ? "manual" : "live"}
          onChange={(value) => setManualMode(value === "manual")}
          layoutId="matrix-mode"
        />
      </header>

      <div className="uf-inset rounded-[16px] p-1 flex gap-0.5 overflow-x-auto">
        {CONCEPTS.map((concept, index) => {
          const active = activeConcept === concept.id;
          return (
            <button
              key={concept.id}
              type="button"
              onClick={() => setActiveConcept(concept.id)}
              className={`relative shrink-0 rounded-[11px] px-3 py-2 text-[11.5px] sm:text-[12px] font-semibold transition-colors ${
                active ? "text-[var(--uf-ink)]" : "text-[var(--uf-muted)] hover:text-[var(--uf-ink)]"
              }`}
              aria-pressed={active}
            >
              {active && (
                <motion.span
                  layoutId="matrix-concept-pill"
                  transition={MOTION_SPRING}
                  className="absolute inset-0 rounded-[11px] bg-white border border-[rgba(22,24,29,0.07)] shadow-[0_1px_2px_rgba(16,24,40,0.10)]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                <span className="font-mono-num text-[9.5px] opacity-55">0{index + 1}</span>
                {concept.short}
              </span>
            </button>
          );
        })}
      </div>

      {!manualMode && (
        <div className="uf-panel px-3.5 py-2.5 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--uf-accent)] uf-signal-pulse" />
            <span className="uf-kicker uf-kicker--xs">Live timestep</span>
          </div>
          {steps.length > 0 ? (
            <>
              <span className="font-mono-num text-[11.5px] font-semibold text-[var(--uf-ink)]">
                t = {selectedT}s
              </span>
              <SoftSlider
                value={selectedT}
                min={0}
                max={steps.length - 1}
                step={1}
                onChange={(value) => scrubTo(value)}
                label="Simulation timestep"
                className="flex-1 min-w-[160px]"
              />
              <span className="font-mono-num text-[10px] text-[var(--uf-faint)]">
                / {steps.length - 1}s
              </span>
              {step && (
                <span className="uf-chip">
                  {step.phase_label} · {step.signal_state.toUpperCase()}
                </span>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={simLoading}
              onClick={() => runSimulation()}
              className="uf-btn uf-btn-ghost"
            >
              {simLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
              {simLoading ? "Running…" : "Run simulation"}
            </button>
          )}
        </div>
      )}

      {manualMode && manualError && (
        <div className="rounded-[14px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-[12px] font-medium text-[#DC2626]">
          {manualError}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
        <section className="xl:col-span-8 min-w-0 uf-card p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="uf-kicker uf-kicker--accent">Concept 0{conceptIndex + 1}</div>
              <h2 className="font-display text-[22px] sm:text-[26px] font-bold tracking-[-0.03em] text-[var(--uf-ink)] mt-0.5">
                {activeMeta.title}
              </h2>
              <p className="mt-1.5 max-w-[650px] text-[12px] leading-relaxed text-[var(--uf-muted)]">
                {activeMeta.blurb}
              </p>
            </div>
            <div className="uf-clay--accent rounded-[13px] px-3.5 py-2.5 font-mono-num text-[11px] font-semibold text-[var(--uf-accent)] max-w-full overflow-x-auto">
              {activeMeta.formula}
            </div>
          </div>

          <div className="uf-hairline mt-5" />

          {activeConcept === "scalar" ? (
            manualMode ? (
              <div className="mt-5 flex flex-wrap items-end gap-3">
                <label className="block">
                  <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                    Discharge rate (veh/s)
                  </span>
                  <div className="w-[124px] mt-1">
                    <input
                      type="number"
                      step={0.05}
                      min={0}
                      max={3}
                      value={manualRate}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        setManualRate(Number.isFinite(next) ? Math.max(0, next) : 0);
                      }}
                      className="uf-field font-mono-num"
                      aria-label="Manual discharge rate"
                    />
                  </div>
                </label>
                <Operator>×</Operator>
                <label className="block">
                  <span className="text-[9.5px] font-semibold text-[var(--uf-faint)]">
                    Green duration (s)
                  </span>
                  <div className="w-[124px] mt-1">
                    <input
                      type="number"
                      step={1}
                      min={0}
                      max={120}
                      value={manualGreen}
                      onChange={(event) => {
                        const next = Number(event.target.value);
                        setManualGreen(Number.isFinite(next) ? Math.max(0, Math.round(next)) : 0);
                      }}
                      className="uf-field font-mono-num"
                      aria-label="Manual green duration"
                    />
                  </div>
                </label>
                <Operator>=</Operator>
                <div className="uf-clay--accent rounded-[16px] px-4 py-3">
                  <div className="uf-kicker uf-kicker--xs">Theoretical capacity</div>
                  <div className="font-mono-num text-[24px] font-semibold tracking-[-0.03em] text-[var(--uf-ink)] mt-0.5">
                    {manualResult?.scalar_multiplication?.theoretical_capacity ??
                      (manualRate * manualGreen).toFixed(2)}
                    <span className="text-[10px] font-semibold text-[var(--uf-muted)] ml-1">veh</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-5 grid sm:grid-cols-2 gap-2.5">
                {ROADS.map((road) => {
                  const simRoads = simulationResult?.config?.roads || roads;
                  const simSignal = simulationResult?.config?.signal || signal;
                  const rate = simRoads[road].discharge_rate;
                  const green =
                    road === "North" || road === "South"
                      ? simSignal.ns_straight_left_green
                      : simSignal.ew_straight_left_green;
                  return (
                    <div
                      key={road}
                      className="uf-inset rounded-[14px] p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--uf-ink)]">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: ROAD_TONES[road] }}
                          />
                          {road}
                        </div>
                        <div className="mt-0.5 text-[9.5px] text-[var(--uf-faint)]">
                          straight + left phase
                        </div>
                      </div>
                      <div className="font-mono-num text-[10.5px] text-[var(--uf-muted)] whitespace-nowrap">
                        {rate} × {green}s
                      </div>
                      <div className="font-mono-num text-[16px] font-semibold text-[var(--uf-accent)] whitespace-nowrap">
                        {(rate * green).toFixed(1)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <>
              {manualMode && activeConcept === "multiplication" && (
                <div className="mt-4 rounded-[14px] uf-inset p-3">
                  <div className="uf-kicker uf-kicker--xs">Incoming volumes</div>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ROADS.map((road, index) => (
                      <label key={road} className="block">
                        <span className="flex items-center gap-1 text-[9.5px] font-semibold text-[var(--uf-muted)]">
                          <span
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: ROAD_TONES[road] }}
                          />
                          {road}
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={2000}
                          value={manualVolumes[index]}
                          onChange={(event) => {
                            const next = [...manualVolumes];
                            const raw = Number(event.target.value);
                            next[index] = Number.isFinite(raw) ? Math.max(0, raw) : 0;
                            setManualVolumes(next);
                          }}
                          className="uf-field mt-1 font-mono-num text-[11.5px]"
                          aria-label={`${road} manual volume`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5 overflow-x-auto pb-1">
                <div className="flex items-start gap-3 sm:gap-4 w-max mx-auto">
                  {activeConcept === "representation" && (
                    <>
                      <MatrixBracket
                        symbol="P"
                        label="Turning proportions"
                        matrix={
                          manualMode
                            ? manualProps
                            : simulationResult?.matrices?.proportions || manualProps
                        }
                        decimals={2}
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="neutral"
                      />
                      <MatrixBracket
                        symbol="Q"
                        label={manualMode ? "Sample queue" : `Queue at t = ${selectedT}s`}
                        matrix={manualMode ? manualQ : step?.queue_matrix || manualQ}
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="amber"
                      />
                    </>
                  )}

                  {activeConcept === "addition" && (
                    <>
                      <MatrixBracket
                        symbol="Q"
                        label="Queue"
                        matrix={manualMode ? manualQ : step?.queue_matrix || manualQ}
                        editable={manualMode}
                        onChangeCell={(row, column, value) => {
                          const next = manualQ.map((r) => [...r]);
                          next[row][column] = Math.max(0, Math.round(value));
                          setManualQ(next);
                        }}
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="neutral"
                      />
                      <Operator>+</Operator>
                      <MatrixBracket
                        symbol="A"
                        label="Arrivals"
                        matrix={manualMode ? manualA : step?.arrivals_matrix || manualA}
                        editable={manualMode}
                        onChangeCell={(row, column, value) => {
                          const next = manualA.map((r) => [...r]);
                          next[row][column] = Math.max(0, Math.round(value));
                          setManualA(next);
                        }}
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="green"
                      />
                      <Operator>=</Operator>
                      <MatrixBracket
                        symbol="V"
                        label="Available"
                        matrix={
                          manualMode
                            ? manualResult?.matrix_addition?.available || manualQ
                            : step?.available_matrix || manualQ
                        }
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="teal"
                      />
                    </>
                  )}

                  {activeConcept === "subtraction" && (
                    <>
                      <MatrixBracket
                        symbol="V"
                        label="Available"
                        matrix={
                          manualMode
                            ? manualResult?.matrix_addition?.available || manualQ
                            : step?.available_matrix || manualQ
                        }
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="neutral"
                      />
                      <Operator>−</Operator>
                      <MatrixBracket
                        symbol="D"
                        label="Departed"
                        matrix={
                          manualMode
                            ? manualResult?.matrix_subtraction?.departures || manualC
                            : step?.departures_matrix || manualC
                        }
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="green"
                      />
                      <Operator>=</Operator>
                      <MatrixBracket
                        symbol="Q′"
                        label="Remaining queue"
                        matrix={
                          manualMode
                            ? manualResult?.matrix_subtraction?.next_queue || manualQ
                            : step?.next_queue_matrix || manualQ
                        }
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="amber"
                      />
                    </>
                  )}

                  {activeConcept === "multiplication" && (
                    <>
                      <MatrixBracket
                        symbol="diag(v)"
                        label="Volumes"
                        matrix={diagVolumesMatrix}
                        showDiagonal
                        selectedRoad={selectedRoad}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="neutral"
                      />
                      <Operator>×</Operator>
                      <MatrixBracket
                        symbol="P"
                        label="Proportions"
                        matrix={
                          manualMode
                            ? manualProps
                            : simulationResult?.matrices?.proportions || manualProps
                        }
                        decimals={2}
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="neutral"
                      />
                      <Operator>=</Operator>
                      <MatrixBracket
                        symbol="F"
                        label="Demand flow"
                        matrix={
                          manualMode
                            ? manualResult?.matrix_multiplication?.flow_integer || manualQ
                            : simulationResult?.matrices?.demand_matrix || manualQ
                        }
                        selectedCell={selectedCell}
                        selectedRoad={selectedRoad}
                        onSelectCell={setSelectedCell}
                        onSelectRoad={setSelectedRoad}
                        highlightTone="teal"
                      />
                    </>
                  )}
                </div>
              </div>

              {manualMode && activeConcept === "subtraction" && (
                <div className="mt-5 pt-4 border-t border-[var(--uf-line)]">
                  <div className="uf-kicker uf-kicker--xs mb-2">
                    Edit permitted capacity C
                  </div>
                  <div className="overflow-x-auto pb-1">
                    <MatrixBracket
                      symbol="C"
                      label="Permitted capacity"
                      matrix={manualC}
                      editable
                      onChangeCell={(row, column, value) => {
                        const next = manualC.map((r) => [...r]);
                        next[row][column] = Math.max(0, Math.round(value));
                        setManualC(next);
                      }}
                      selectedCell={selectedCell}
                      selectedRoad={selectedRoad}
                      onSelectCell={setSelectedCell}
                      onSelectRoad={setSelectedRoad}
                      highlightTone="neutral"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="uf-chip">rows = incoming</span>
            <span className="uf-chip">columns = outgoing</span>
            <span className="uf-chip">diagonal = no U-turn</span>
            {manualMode && <span className="uf-chip uf-chip--accent">manual values</span>}
          </div>
        </section>

        <aside className="xl:col-span-4 min-w-0 space-y-4">
          <TrafficCanvas
            simulation={simulationResult}
            playbackTime={selectedT}
            compact
            highlightRoad={selectedRoad}
            highlightMovement={selectedCell}
            heightClass="h-[300px] sm:h-[320px]"
            title={manualMode ? "Matrix → junction · preview" : "Matrix → junction"}
          />

          {movementInfo ? (
            <div className="uf-card p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="uf-kicker uf-kicker--xs">Selected movement</div>
                <span className="uf-chip">
                  Cell {selectedCell[0]}, {selectedCell[1]}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-display text-[20px] font-bold tracking-[-0.03em] text-[var(--uf-ink)]">
                  {movementInfo.from}
                </span>
                <ArrowRight className="w-4 h-4 text-[var(--uf-accent)]" />
                <span className="font-display text-[20px] font-bold tracking-[-0.03em] text-[var(--uf-ink)]">
                  {movementInfo.to}
                </span>
                <span className="uf-chip uf-chip--accent ml-auto">{movementInfo.turn}</span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                <StatTile label="Q" value={movementInfo.q} />
                <StatTile label="A" value={movementInfo.a} />
                <StatTile label="D" value={movementInfo.d} />
                <StatTile label="Q′" value={movementInfo.qNext} accent />
              </div>

              <div className="font-mono-num text-[10.5px] text-[var(--uf-muted)]">
                Q({movementInfo.q}) + A({movementInfo.a}) − D({movementInfo.d}) ={" "}
                <strong className="text-[var(--uf-accent)]">Q′({movementInfo.qNext})</strong>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="uf-chip">available {movementInfo.v}</span>
                <span className="uf-chip">capacity {movementInfo.c}</span>
              </div>

              <p className="text-[10.5px] leading-relaxed text-[var(--uf-muted)]">
                {manualMode
                  ? "Manual matrices drive this panel. The junction canvas remains a visual preview."
                  : `At t = ${selectedT}s, ${movementInfo.q} vehicles were queued and ${movementInfo.a} arrived.`}
              </p>
            </div>
          ) : (
            <div className="uf-card p-4 text-[11.5px] leading-relaxed text-[var(--uf-muted)]">
              Run a simulation to inspect live cell values, or switch to manual inputs to edit the
              matrices directly.
            </div>
          )}

          <div className="uf-clay--accent rounded-[18px] p-4">
            <div className="uf-kicker uf-kicker--xs">The update rule</div>
            <div className="font-mono-num text-[17px] font-semibold tracking-[-0.03em] text-[var(--uf-ink)] mt-1">
              Q′ = Q + A − D
            </div>
            <p className="mt-1 text-[10.5px] leading-relaxed text-[var(--uf-ink-soft)]">
              Arrivals join, permitted departures leave. The same rule runs in NumPy and drives
              every vehicle on the canvas.
            </p>
          </div>
        </aside>
      </div>
    </motion.div>
  );
}
