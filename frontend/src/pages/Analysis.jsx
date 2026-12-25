import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  CarFront,
  ChartLine,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Eye,
  Loader2,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { usePlayback, useSimulation } from "../context/SimulationContext";
import {
  ComparisonBarChart,
  QueueOverTimeChart,
  ROAD_COLORS,
  WaitByRoadChart,
} from "../components/Charts";
import TrafficCanvas from "../components/TrafficCanvas";
import { AnimatedNumber, LegendDot } from "../components/ui";
import { formatSeconds, ROADS } from "../lib/playback";
import { MOTION_EASE, PAGE_TRANSITION } from "../lib/motion";

function formatDelta(pct) {
  const value = Number(pct);
  if (!Number.isFinite(value) || value === 0) return "no change";
  return value > 0 ? `+${value}% better` : `${value}% worse`;
}

function deltaStyle(pct) {
  const value = Number(pct);
  if (Number.isFinite(value) && value > 0) {
    return { background: "var(--uf-accent-mist)", color: "var(--uf-accent)", borderColor: "rgba(0,127,115,0.18)" };
  }
  if (Number.isFinite(value) && value < 0) {
    return { background: "rgba(239,68,68,0.08)", color: "#DC2626", borderColor: "rgba(239,68,68,0.24)" };
  }
  return { background: "var(--uf-surface-2)", color: "var(--uf-muted)", borderColor: "var(--uf-line)" };
}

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

function DeltaChip({ pct }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-[7px] border px-2 py-0.5 text-[9.5px] font-bold whitespace-nowrap"
      style={deltaStyle(pct)}
    >
      {formatDelta(pct)}
    </span>
  );
}

function MetricCard({ icon: Icon, kicker, tone = "default", delay = 0, children }) {
  const surface = tone === "accent" ? "uf-clay--accent rounded-[24px]" : "uf-card";
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay, ease: MOTION_EASE }}
      className={`${surface} p-4 sm:p-5 min-w-0`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="uf-kicker uf-kicker--xs">{kicker}</div>
        <span className="w-7 h-7 rounded-[9px] uf-clay flex items-center justify-center text-[var(--uf-accent)]">
          <Icon className="w-3.5 h-3.5" />
        </span>
      </div>
      {children}
    </motion.div>
  );
}

function LivePlayheadChip() {
  const { playbackTime } = usePlayback();
  return <span className="uf-chip">playhead {formatSeconds(playbackTime)}</span>;
}

function LiveQueueChartCard({ steps }) {
  const { playbackTime } = usePlayback();
  return <QueueOverTimeChart steps={steps} currentT={playbackTime} />;
}

export default function Analysis() {
  const {
    scenarioName,
    signal,
    simulationResult,
    activeRunSource,
    simLoading,
    runSimulation,
    optimizationResult,
    comparisonResult,
    optLoading,
    optError,
    runOptimization,
    applyRecommendedSignal,
  } = useSimulation();

  const [showCandidates, setShowCandidates] = useState(false);
  const [showDualCanvas, setShowDualCanvas] = useState(false);

  const [compTime, setCompTime] = useState(0);
  const [compPlaying, setCompPlaying] = useState(false);
  const rafRef = useRef(null);
  const lastRef = useRef(null);

  useEffect(() => {
    setCompTime(0);
    setCompPlaying(false);
  }, [comparisonResult]);

  useEffect(() => {
    if (!compPlaying || !comparisonResult || !showDualCanvas) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastRef.current = null;
      return;
    }
    const maxT = Math.max(0, (comparisonResult.baseline.summary.duration_seconds || 1) - 1);
    const tick = (now) => {
      if (lastRef.current === null) lastRef.current = now;
      const dt = Math.min((now - lastRef.current) / 1000, 0.1);
      lastRef.current = now;
      setCompTime((prev) => {
        const next = prev + dt * 2;
        if (next >= maxT) {
          setCompPlaying(false);
          return maxT;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      lastRef.current = null;
    };
  }, [compPlaying, comparisonResult, showDualCanvas]);

  const summary = simulationResult?.summary;
  const steps = simulationResult?.steps;

  const totalVehicles = summary ? summary.initial_vehicles + summary.total_arrivals : 0;
  const clearedRatio = totalVehicles > 0 ? (summary.total_departures / totalVehicles) * 100 : 0;
  const waitRatio =
    summary?.max_waiting_time > 0
      ? Math.min(100, (summary.avg_waiting_time / summary.max_waiting_time) * 100)
      : 0;
  const congestedRoad = summary?.most_congested_road;
  const hasCongestion = Boolean(summary) && congestedRoad !== "None";
  const maxRoadRemaining = summary
    ? Math.max(...ROADS.map((road) => summary.road_metrics?.[road]?.remaining_queue ?? 0), 1)
    : 1;

  const waitMetric = optimizationResult?.comparison_metrics?.avg_waiting_time;
  const comparisonRows = [
    { key: "avg_waiting_time", label: "Average wait", unit: "s" },
    { key: "remaining_vehicles", label: "Waiting vehicles", unit: "" },
    { key: "total_departures", label: "Vehicles cleared", unit: "" },
    { key: "max_queue_length", label: "Peak queue", unit: " veh" },
    { key: "cycle_duration", label: "Cycle length", unit: "s" },
  ];

  const activeSignal = simulationResult?.config?.signal || signal;
  const timingRows = optimizationResult
    ? [
        {
          label: "N/S straight + left",
          base: activeSignal.ns_straight_left_green,
          rec: optimizationResult.recommended_signal.ns_straight_left_green,
        },
        {
          label: "N/S protected right",
          base: activeSignal.ns_right_green,
          rec: optimizationResult.recommended_signal.ns_right_green,
        },
        {
          label: "E/W straight + left",
          base: activeSignal.ew_straight_left_green,
          rec: optimizationResult.recommended_signal.ew_straight_left_green,
        },
        {
          label: "E/W protected right",
          base: activeSignal.ew_right_green,
          rec: optimizationResult.recommended_signal.ew_right_green,
        },
      ]
    : [];
  const maxTiming = Math.max(...timingRows.flatMap((row) => [row.base, row.rec]), 1);
  const maxCompT = comparisonResult
    ? Math.max(0, (comparisonResult.baseline.summary.duration_seconds || 1) - 1)
    : 0;

  return (
    <motion.div
      {...PAGE_TRANSITION}
      className="max-w-[1420px] mx-auto px-4 sm:px-6 py-7 space-y-6"
    >
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="uf-kicker uf-kicker--accent">
            {activeRunSource?.mode === "historical"
              ? `Historical Traffic · ${activeRunSource.road} · ${activeRunSource.date}`
              : `Analysis · ${activeRunSource?.label || scenarioName}`}
          </div>
          <h1 className="font-display text-[clamp(30px,3.6vw,46px)] leading-[1.02] font-extrabold tracking-[-0.04em] text-[var(--uf-ink)] mt-1.5">
            Read the junction.
          </h1>
          <p className="mt-2 max-w-[620px] text-[12.5px] leading-relaxed text-[var(--uf-muted)]">
            {activeRunSource?.mode === "historical" && activeRunSource.observation
              ? `Simulated outputs derived from ${activeRunSource.area} (${activeRunSource.road}, ${activeRunSource.date}; recorded volume ${Math.round(activeRunSource.observation.traffic_volume).toLocaleString()}). Dataset speed and congestion are not substituted for simulated results.`
              : "One simulation, measured honestly. Waiting times, queues and signal trade-offs — all read from the same run, never estimated for display."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {summary && (
            <span className="uf-chip">
              {formatSeconds(summary.duration_seconds)} run · {summary.cycle_duration}s cycle
            </span>
          )}
          {!summary && (
            <button
              type="button"
              disabled={simLoading}
              onClick={() => runSimulation()}
              className="uf-btn uf-btn-ghost uf-btn--lg"
            >
              {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {simLoading ? "Running…" : "Run simulation"}
            </button>
          )}
          <button
            type="button"
            disabled={optLoading || !summary}
            onClick={runOptimization}
            className="uf-btn uf-btn-primary uf-btn--lg"
          >
            {optLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <SlidersHorizontal className="w-4 h-4" />
            )}
            {optLoading ? "Testing timings…" : "Find better timings"}
          </button>
        </div>
      </header>

      {optError && (
        <div className="rounded-[14px] border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-[12px] font-medium text-[#DC2626]">
          {optError}
        </div>
      )}

      {!summary ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: MOTION_EASE }}
          className="uf-card uf-card--hero max-w-[640px] mx-auto my-10 p-8 sm:p-10 text-center"
        >
          <span className="w-12 h-12 rounded-[14px] uf-clay--accent flex items-center justify-center mx-auto text-[var(--uf-accent)]">
            <ChartLine className="w-5 h-5" />
          </span>
          <h2 className="font-display text-[22px] font-bold tracking-[-0.03em] text-[var(--uf-ink)] mt-4">
            No simulation loaded.
          </h2>
          <p className="mt-2 text-[12.5px] leading-relaxed text-[var(--uf-muted)]">
            Run the junction model first. Once it finishes, this page fills with measured waiting
            times, congestion pressure and an honest timing comparison.
          </p>
          <button
            type="button"
            disabled={simLoading}
            onClick={() => runSimulation()}
            className="uf-btn uf-btn-primary mt-5"
          >
            {simLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {simLoading ? "Running simulation…" : "Run simulation"}
          </button>
        </motion.div>
      ) : (
        <>
          <section className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <MetricCard icon={Clock3} kicker="Average wait" delay={0.02}>
              <div className="flex items-baseline gap-1 mt-2">
                <AnimatedNumber
                  value={summary.avg_waiting_time}
                  decimals={1}
                  className="font-mono-num text-[29px] sm:text-[33px] font-semibold tracking-[-0.04em] text-[var(--uf-ink)]"
                />
                <span className="text-[12px] font-semibold text-[var(--uf-muted)]">s</span>
              </div>
              <div className="mt-3 h-1.5 rounded-full uf-inset overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${waitRatio}%` }}
                  transition={{ duration: 0.7, delay: 0.2, ease: MOTION_EASE }}
                  className="h-full rounded-full"
                  style={{ background: "linear-gradient(90deg,#22C55E,#007F73)" }}
                />
              </div>
              <div className="mt-1.5 text-[10px] leading-snug text-[var(--uf-faint)]">
                peak single wait {summary.max_waiting_time}s · queued avg{" "}
                {summary.avg_remaining_wait}s
              </div>
            </MetricCard>

            <MetricCard icon={CarFront} kicker="Still waiting" delay={0.06}>
              <div className="flex items-baseline gap-1 mt-2">
                <AnimatedNumber
                  value={summary.remaining_vehicles}
                  className="font-mono-num text-[29px] sm:text-[33px] font-semibold tracking-[-0.04em] text-[var(--uf-ink)]"
                />
                <span className="text-[12px] font-semibold text-[var(--uf-muted)]">veh</span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-flex items-center rounded-[7px] border px-2 py-0.5 text-[9.5px] font-bold"
                  style={congestionStyle(summary.final_congestion_level)}
                >
                  {summary.final_congestion_level}
                </span>
              </div>
              <div className="mt-2 text-[10px] leading-snug text-[var(--uf-faint)]">
                after {summary.duration_seconds}s · {summary.total_departures} already cleared
              </div>
            </MetricCard>

            <MetricCard icon={MapPin} kicker="Pressure point" delay={0.1}>
              <div
                className="font-display text-[23px] sm:text-[26px] font-bold tracking-[-0.03em] mt-2"
                style={{ color: hasCongestion ? ROAD_COLORS[congestedRoad] : "var(--uf-accent)" }}
              >
                {hasCongestion ? congestedRoad : "All clear"}
              </div>
              <div className="mt-2.5 space-y-1.5">
                {ROADS.map((road) => {
                  const metric = summary.road_metrics?.[road];
                  const remaining = metric?.remaining_queue ?? 0;
                  return (
                    <div key={road} className="flex items-center gap-1.5">
                      <span className="w-2.5 font-mono-num text-[9px] font-semibold text-[var(--uf-faint)]">
                        {road[0]}
                      </span>
                      <div className="flex-1 h-1.5 rounded-full uf-inset overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${(remaining / maxRoadRemaining) * 100}%` }}
                          transition={{ duration: 0.6, ease: MOTION_EASE }}
                          className="h-full rounded-full"
                          style={{ backgroundColor: ROAD_COLORS[road] }}
                        />
                      </div>
                      <span className="w-5 text-right font-mono-num text-[9.5px] font-semibold text-[var(--uf-ink-soft)]">
                        {remaining}
                      </span>
                    </div>
                  );
                })}
              </div>
            </MetricCard>

            <MetricCard icon={CheckCircle2} kicker="Cleared" tone="accent" delay={0.14}>
              <div className="flex items-baseline gap-1 mt-2">
                <AnimatedNumber
                  value={summary.total_departures}
                  className="font-mono-num text-[29px] sm:text-[33px] font-semibold tracking-[-0.04em] text-[var(--uf-ink)]"
                />
                <span className="text-[12px] font-semibold text-[var(--uf-muted)]">veh</span>
              </div>
              <div className="mt-3 h-1.5 rounded-full uf-inset overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${clearedRatio}%` }}
                  transition={{ duration: 0.7, delay: 0.25, ease: MOTION_EASE }}
                  className="h-full rounded-full"
                  style={{ background: "linear-gradient(90deg,#007F73,#22C55E)" }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="text-[10px] text-[var(--uf-ink-soft)]">
                  of {totalVehicles} total
                </span>
                <span className="uf-chip uf-chip--accent">{summary.throughput_per_minute}/min</span>
              </div>
            </MetricCard>
          </section>

          {!optimizationResult && (
            <motion.section
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: MOTION_EASE }}
              className="uf-clay--accent rounded-[24px] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 max-w-[720px]">
                <span className="w-11 h-11 rounded-[14px] uf-glass flex items-center justify-center text-[var(--uf-accent)] shrink-0">
                  {optLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Sparkles className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <div className="uf-kicker uf-kicker--accent">
                    {optLoading ? "Testing candidates" : "Next experiment"}
                  </div>
                  <h2 className="font-display text-[19px] sm:text-[22px] font-bold tracking-[-0.03em] text-[var(--uf-ink)] mt-0.5">
                    {optLoading
                      ? "Searching the timing grid…"
                      : "There may be a better green light."}
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--uf-ink-soft)]">
                    {optLoading
                      ? "Each candidate runs under the exact same arrivals. No shortcuts, no invented numbers."
                      : "Test candidate green splits against identical arrival demand, then compare the measured result side by side."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={optLoading}
                onClick={runOptimization}
                className="uf-btn uf-btn-ink"
              >
                {optLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <SlidersHorizontal className="w-4 h-4" />
                )}
                {optLoading ? "Testing…" : "Test signal timings"}
              </button>
            </motion.section>
          )}

          {optimizationResult && (
            <motion.section
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: MOTION_EASE }}
              className="space-y-4"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="uf-kicker uf-kicker--accent">
                    Timing study · {optimizationResult.tested_count} candidates tested
                  </div>
                  <h2 className="font-display text-[24px] sm:text-[30px] font-bold tracking-[-0.035em] text-[var(--uf-ink)] mt-1">
                    {optimizationResult.improved
                      ? "A better rhythm exists."
                      : "The current rhythm holds."}
                  </h2>
                  <p className="mt-1 max-w-[720px] text-[11.5px] leading-relaxed text-[var(--uf-muted)]">
                    {optimizationResult.methodology_label}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!comparisonResult}
                    onClick={() => setShowDualCanvas((value) => !value)}
                    className="uf-btn uf-btn-ghost"
                  >
                    <Eye className="w-4 h-4" />
                    {showDualCanvas ? "Hide junctions" : "Watch side-by-side"}
                  </button>
                  {optimizationResult.improved && (
                    <button
                      type="button"
                      onClick={() =>
                        applyRecommendedSignal(optimizationResult.recommended_signal)
                      }
                      className="uf-btn uf-btn-primary"
                    >
                      <Check className="w-4 h-4" />
                      Apply recommended
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 items-stretch">
                <div className="lg:col-span-5 uf-card p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="uf-kicker uf-kicker--xs">Average waiting time</div>
                      {waitMetric ? (
                        <>
                          <div className="flex flex-wrap items-baseline gap-2 mt-2">
                            <span className="font-mono-num text-[32px] font-semibold tracking-[-0.04em] text-[var(--uf-ink)]">
                              {waitMetric.recommended}
                            </span>
                            <span className="text-[12px] font-semibold text-[var(--uf-muted)]">
                              s
                            </span>
                            <DeltaChip pct={waitMetric.improvement_pct} />
                          </div>
                          <div className="mt-1 text-[10.5px] text-[var(--uf-muted)]">
                            from {waitMetric.baseline}s under the current timing
                          </div>
                        </>
                      ) : (
                        <div className="mt-2 text-[12px] text-[var(--uf-muted)]">
                          Comparison unavailable.
                        </div>
                      )}
                    </div>
                    <span className="w-9 h-9 rounded-[11px] uf-clay flex items-center justify-center text-[var(--uf-accent)] shrink-0">
                      <Sparkles className="w-4 h-4" />
                    </span>
                  </div>

                  <div className="mt-4 pt-3 border-t border-[var(--uf-line)]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="uf-kicker uf-kicker--xs">Green-time shifts</span>
                      <div className="flex items-center gap-3">
                        <LegendDot color="#CBD3DD" label="Current" />
                        <LegendDot color="#007F73" label="Recommended" />
                      </div>
                    </div>
                    <div className="mt-2.5 space-y-2.5">
                      {timingRows.map((row) => (
                        <div key={row.label}>
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="text-[10.5px] font-semibold text-[var(--uf-ink-soft)]">
                              {row.label}
                            </span>
                            <span className="font-mono-num text-[10px] text-[var(--uf-muted)]">
                              {row.base}s <span className="text-[var(--uf-faint)]">→</span>{" "}
                              <strong className="text-[var(--uf-accent)]">{row.rec}s</strong>
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-1.5 rounded-full uf-inset overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${(row.base / maxTiming) * 100}%` }}
                                transition={{ duration: 0.5, ease: MOTION_EASE }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: "#CBD3DD" }}
                              />
                            </div>
                            <div className="flex-1 h-1.5 rounded-full uf-inset overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${(row.rec / maxTiming) * 100}%` }}
                                transition={{ duration: 0.5, delay: 0.08, ease: MOTION_EASE }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: "#007F73" }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7 uf-card p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="uf-kicker uf-kicker--xs">Before vs after</div>
                      <h3 className="font-display text-[16px] font-bold tracking-[-0.02em] text-[var(--uf-ink)] mt-0.5">
                        Measured under identical arrivals
                      </h3>
                    </div>
                    <span className="uf-chip">
                      {optimizationResult.improved ? "recommended wins" : "baseline retained"}
                    </span>
                  </div>

                  <div className="mt-3 divide-y divide-[var(--uf-line)]">
                    {comparisonRows.map((item) => {
                      const metric = optimizationResult.comparison_metrics?.[item.key];
                      if (!metric) return null;
                      return (
                        <div
                          key={item.key}
                          className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0"
                        >
                          <span className="flex-1 min-w-[116px] text-[11px] font-semibold text-[var(--uf-ink-soft)]">
                            {item.label}
                          </span>
                          <span className="w-14 text-right font-mono-num text-[10.5px] text-[var(--uf-faint)]">
                            {metric.baseline}
                            {item.unit}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[var(--uf-faint)]" />
                          <span className="w-14 text-right font-mono-num text-[11px] font-semibold text-[var(--uf-ink)]">
                            {metric.recommended}
                            {item.unit}
                          </span>
                          <DeltaChip pct={metric.improvement_pct} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <AnimatePresence>
                {showDualCanvas && comparisonResult && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{
                      opacity: 1,
                      height: "auto",
                      transition: { duration: 0.3, ease: MOTION_EASE },
                    }}
                    exit={{ opacity: 0, height: 0, transition: { duration: 0.18, ease: MOTION_EASE } }}
                    className="overflow-hidden"
                  >
                    <div className="grid md:grid-cols-2 gap-3">
                      <TrafficCanvas
                        simulation={comparisonResult.baseline}
                        playbackTime={compTime}
                        compact
                        heightClass="h-[300px] sm:h-[340px]"
                        title="Before · current timing"
                      />
                      <TrafficCanvas
                        simulation={comparisonResult.recommended}
                        playbackTime={compTime}
                        compact
                        heightClass="h-[300px] sm:h-[340px]"
                        title="After · recommended timing"
                      />
                    </div>
                    <div className="uf-panel mt-3 px-3.5 py-2.5 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => setCompPlaying((value) => !value)}
                        className="uf-btn uf-btn-ink"
                      >
                        {compPlaying ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5" />
                        )}
                        {compPlaying ? "Pause comparison" : "Play synchronized"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCompPlaying(false);
                          setCompTime(0);
                        }}
                        className="uf-btn uf-btn-ghost"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                      <span className="ml-auto font-mono-num text-[10.5px] text-[var(--uf-muted)]">
                        t = {Math.floor(compTime)}s / {formatSeconds(maxCompT)}
                      </span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <div>
                <button
                  type="button"
                  onClick={() => setShowCandidates((value) => !value)}
                  className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--uf-accent)] hover:gap-2.5 transition-all"
                  aria-expanded={showCandidates}
                >
                  {showCandidates ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  {showCandidates
                    ? "Hide tested candidates"
                    : `View ${optimizationResult.tested_count} tested candidate timings`}
                </button>

                <AnimatePresence initial={false}>
                  {showCandidates && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden mt-3"
                    >
                      <div className="uf-card overflow-x-auto max-h-[300px]">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead className="sticky top-0 z-10 bg-[#F8FAFC] text-[var(--uf-muted)]">
                            <tr>
                              {[
                                "Rank",
                                "N/S S+L",
                                "N/S R",
                                "E/W S+L",
                                "E/W R",
                                "Avg wait",
                                "Remaining",
                                "Delay (veh-s)",
                              ].map((heading) => (
                                <th
                                  key={heading}
                                  className="py-2 px-3 font-semibold whitespace-nowrap border-b border-[var(--uf-line)]"
                                >
                                  {heading}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--uf-line)] font-mono-num">
                            {optimizationResult.tested_alternatives.map((alt, index) => (
                              <tr
                                key={alt.candidate_id}
                                className={index === 0 ? "bg-[#F0FAF8]" : "hover:bg-[#F8FAFC]"}
                              >
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1.5">
                                    #{index + 1}
                                    {alt.is_baseline && (
                                      <span className="uf-kicker uf-kicker--xs">base</span>
                                    )}
                                  </span>
                                </td>
                                <td className="py-2 px-3">{alt.signal.ns_straight_left_green}s</td>
                                <td className="py-2 px-3">{alt.signal.ns_right_green}s</td>
                                <td className="py-2 px-3">{alt.signal.ew_straight_left_green}s</td>
                                <td className="py-2 px-3">{alt.signal.ew_right_green}s</td>
                                <td className="py-2 px-3">{alt.avg_waiting_time}s</td>
                                <td className="py-2 px-3">{alt.remaining_vehicles}</td>
                                <td className="py-2 px-3">{alt.total_accumulated_delay}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.section>
          )}

          <section className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <div className="uf-kicker uf-kicker--accent">Telemetry</div>
                <h2 className="font-display text-[22px] sm:text-[26px] font-bold tracking-[-0.03em] text-[var(--uf-ink)] mt-0.5">
                  Three views of the same run.
                </h2>
              </div>
              <LivePlayheadChip />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 sm:gap-4">
              <div className="uf-card p-4 min-w-0">
                <h3 className="text-[12px] font-bold text-[var(--uf-ink)]">
                  Queue length over time
                </h3>
                <p className="mt-0.5 text-[10px] text-[var(--uf-muted)]">
                  Waiting vehicles per approach
                </p>
                <div className="mt-2">
                  <LiveQueueChartCard steps={steps} />
                </div>
              </div>

              <div className="uf-card p-4 min-w-0">
                <h3 className="text-[12px] font-bold text-[var(--uf-ink)]">
                  Waiting time by road
                </h3>
                <p className="mt-0.5 text-[10px] text-[var(--uf-muted)]">
                  Departed average vs still queued
                </p>
                <div className="mt-2">
                  <WaitByRoadChart roadMetrics={summary.road_metrics} />
                </div>
              </div>

              <div className="uf-card p-4 min-w-0">
                <h3 className="text-[12px] font-bold text-[var(--uf-ink)]">
                  Before vs recommended
                </h3>
                <p className="mt-0.5 text-[10px] text-[var(--uf-muted)]">
                  Under the same arrival demand
                </p>
                <div className="mt-2">
                  <ComparisonBarChart
                    baselineSummary={optimizationResult?.baseline_summary}
                    recommendedSummary={optimizationResult?.recommended_summary}
                  />
                </div>
              </div>
            </div>
          </section>
        </>
      )}
    </motion.div>
  );
}
