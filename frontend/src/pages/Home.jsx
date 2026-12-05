import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Grid3X3, Play, Sigma, TimerReset } from "lucide-react";
import { Reveal } from "../components/ui";
import { MOTION_EASE, PAGE_TRANSITION } from "../lib/motion";

const ROAD_FULL = ["North", "South", "East", "West"];
const ROAD_SHORT = ["N", "S", "E", "W"];

// Clearly labelled illustrative flow matrix (rows = incoming, columns = outgoing).
const ILLUSTRATIVE_FLOW = [
  [0, 30, 10, 15],
  [25, 0, 12, 8],
  [10, 15, 0, 35],
  [12, 8, 28, 0],
];

const SIGNAL_PLAN = [
  { label: "N/S S+L", value: 25, color: "#007F73", group: "ns" },
  { label: "N/S R", value: 12, color: "#22C55E", group: "ns" },
  { label: "E/W S+L", value: 25, color: "#3B82F6", group: "ew" },
  { label: "E/W R", value: 12, color: "#60A5FA", group: "ew" },
];

const TREES = [
  { x: 210, y: 150, r: 17 },
  { x: 70, y: 158, r: 13 },
  { x: 390, y: 150, r: 15 },
  { x: 540, y: 152, r: 12 },
  { x: 205, y: 330, r: 16 },
  { x: 82, y: 332, r: 12 },
  { x: 528, y: 330, r: 16 },
  { x: 382, y: 336, r: 13 },
];

const BUILDINGS = [
  { x: 44, y: 36, w: 96, h: 68, roof: "#E4E9EF" },
  { x: 158, y: 46, w: 58, h: 48, roof: "#EDF1F5" },
  { x: 396, y: 34, w: 84, h: 62, roof: "#DCE3EB" },
  { x: 500, y: 58, w: 58, h: 44, roof: "#E8EDF3" },
  { x: 44, y: 356, w: 66, h: 60, roof: "#E1E7EE" },
  { x: 408, y: 352, w: 104, h: 74, roof: "#DEE5ED" },
];

function HeroCar({ laneClass, color = "#3B82F6", roof = "#E7EEFB", delay = "0s", duration = "12s", bus = false }) {
  const length = bus ? 34 : 24;
  const width = bus ? 11.5 : 10;
  return (
    <g className={`hero-drive ${laneClass}`} style={{ animationDelay: delay, animationDuration: duration }}>
      <rect x={-length / 2 + 1.5} y={-width / 2 + 2.2} width={length} height={width} rx={3} fill="rgba(16,24,40,0.20)" />
      <rect x={-length / 2} y={-width / 2} width={length} height={width} rx={3} fill={color} />
      <rect x={-length / 2 + 2} y={-width / 2 + 1.2} width={length - 4} height={width - 2.4} rx={2} fill="rgba(255,255,255,0.16)" />
      {bus ? (
        <>
          <rect x={-length / 2 + 3} y={-width / 2 + 1.6} width={length - 12} height={width - 3.2} rx={1.6} fill={roof} opacity="0.92" />
          <rect x={length / 2 - 6} y={-width / 2 + 1.6} width={4} height={width - 3.2} rx={1.4} fill="#16181D" opacity="0.55" />
        </>
      ) : (
        <>
          <rect x={-length / 2 + 4} y={-width / 2 + 1.5} width={length - 11} height={width - 3} rx={2} fill={roof} opacity="0.94" />
          <rect x={length / 2 - 6.4} y={-width / 2 + 1.6} width={3.2} height={width - 3.2} rx={1.3} fill="#16181D" opacity="0.56" />
          <rect x={-length / 2 + 3.6} y={-width / 2 + 2.2} width={2.6} height={width - 4.4} rx={1} fill="#16181D" opacity="0.38" />
        </>
      )}
      <circle cx={length / 2 - 1.4} cy={-width / 2 + 2.4} r={1.05} fill="rgba(255,255,255,0.92)" />
      <circle cx={length / 2 - 1.4} cy={width / 2 - 2.4} r={1.05} fill="rgba(255,255,255,0.92)" />
      <circle cx={-length / 2 + 1} cy={-width / 2 + 2.1} r={0.9} fill="#EF4444" opacity="0.9" />
      <circle cx={-length / 2 + 1} cy={width / 2 - 2.1} r={0.9} fill="#EF4444" opacity="0.9" />
    </g>
  );
}

function Building({ x, y, w, h, roof }) {
  return (
    <g>
      <rect x={x + 6} y={y + 8} width={w} height={h} rx={6} fill="rgba(16,24,40,0.15)" />
      <rect x={x} y={y} width={w} height={h} rx={6} fill={roof} stroke="rgba(22,24,29,0.12)" />
      <rect x={x + 6} y={y + 6} width={w - 12} height={h - 12} rx={4} fill="rgba(255,255,255,0.28)" />
      <rect x={x + w * 0.42} y={y + h * 0.36} width={w * 0.26} height={h * 0.24} rx={2} fill="rgba(22,24,29,0.10)" />
      <line x1={x + 10} y1={y + h - 8} x2={x + w - 10} y2={y + h - 8} stroke="rgba(22,24,29,0.08)" />
    </g>
  );
}

function HeroDiorama({ phaseIndex, activeRoad, setActiveRoad }) {
  const nsGreen = phaseIndex === 0;

  return (
    <div className="relative mx-auto w-full max-w-[640px]">
      <div className="absolute inset-x-8 top-8 bottom-2 rounded-[46%] bg-[radial-gradient(closest-side,rgba(196,232,214,0.8),rgba(196,232,214,0))] blur-2xl" />
      <div className="relative" style={{ perspective: "1500px" }}>
        <motion.div
          initial={{ opacity: 0, y: 34, rotateX: 24, rotateZ: 0 }}
          animate={{ opacity: 1, y: 0, rotateX: 13, rotateZ: -3 }}
          transition={{ duration: 1.1, delay: 0.25, ease: MOTION_EASE }}
          className="relative rounded-[30px] border border-[rgba(22,24,29,0.10)] bg-[linear-gradient(160deg,#F7FAFC_0%,#E8EDF3_100%)] p-2.5 shadow-[0_50px_90px_-40px_rgba(16,24,40,0.3),inset_0_1px_0_rgba(255,255,255,0.85)]"
          style={{ transformStyle: "preserve-3d" }}
        >
          <svg
            viewBox="0 0 600 480"
            className="block w-full rounded-[22px]"
            role="img"
            aria-label="Illustrative miniature four-way junction with vehicles, trees, sidewalks and signal heads"
          >
            <defs>
              <linearGradient id="hero-asphalt" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#3A4148" />
                <stop offset="1" stopColor="#2E343A" />
              </linearGradient>
              <linearGradient id="hero-lawn" x1="0" y1="0" x2="1" y2="1">
                <stop stopColor="#C7E6C9" />
                <stop offset="1" stopColor="#B9DBBD" />
              </linearGradient>
              <filter id="hero-soft-shadow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="1.5" stdDeviation="1.6" floodColor="#16181D" floodOpacity="0.28" />
              </filter>
            </defs>

            <rect width="600" height="480" fill="#EEF1F5" />
            <rect width="600" height="480" fill="url(#hero-lawn)" opacity="0.18" />

            {/* Sidewalk aprons */}
            <rect x="236" y="0" width="128" height="480" fill="#DDE2E8" />
            <rect x="0" y="176" width="600" height="128" fill="#DDE2E8" />

            {/* Lawn quadrants with clipped inner corners */}
            {[
              { x: 18, y: 18, w: 218, h: 158 },
              { x: 364, y: 18, w: 218, h: 158 },
              { x: 18, y: 304, w: 218, h: 158 },
              { x: 364, y: 304, w: 218, h: 158 },
            ].map((q, idx) => (
              <g key={idx}>
                <rect x={q.x} y={q.y} width={q.w} height={q.h} rx="18" fill="url(#hero-lawn)" />
                <rect
                  x={q.x + 5}
                  y={q.y + 5}
                  width={q.w - 10}
                  height={q.h - 10}
                  rx="14"
                  fill="none"
                  stroke="rgba(22,24,29,0.07)"
                />
                {[0, 1, 2, 3, 4].map((s) => (
                  <line
                    key={s}
                    x1={q.x + 20}
                    y1={q.y + 26 + s * 26}
                    x2={q.x + q.w - 20}
                    y2={q.y + 26 + s * 26}
                    stroke="rgba(255,255,255,0.16)"
                    strokeWidth="5"
                  />
                ))}
              </g>
            ))}

            {/* Asphalt carriageways */}
            <rect x="256" y="0" width="88" height="480" fill="url(#hero-asphalt)" />
            <rect x="0" y="196" width="600" height="88" fill="url(#hero-asphalt)" />
            <rect x="256" y="196" width="88" height="88" fill="url(#hero-asphalt)" />

            {/* Asphalt grain */}
            {[
              [268, 60], [330, 96], [286, 140], [318, 32], [274, 420], [326, 372], [304, 448],
              [60, 214], [130, 260], [206, 232], [420, 206], [500, 252], [564, 224], [356, 244],
            ].map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={i % 3 === 0 ? 1.4 : 1} fill="rgba(255,255,255,0.07)" />
            ))}

            {/* Curbs */}
            <rect x="254" y="0" width="2" height="196" fill="rgba(16,24,40,0.20)" />
            <rect x="344" y="0" width="2" height="196" fill="rgba(16,24,40,0.20)" />
            <rect x="254" y="284" width="2" height="196" fill="rgba(16,24,40,0.20)" />
            <rect x="344" y="284" width="2" height="196" fill="rgba(16,24,40,0.20)" />
            <rect x="0" y="194" width="256" height="2" fill="rgba(16,24,40,0.20)" />
            <rect x="0" y="284" width="256" height="2" fill="rgba(16,24,40,0.20)" />
            <rect x="344" y="194" width="256" height="2" fill="rgba(16,24,40,0.20)" />
            <rect x="344" y="284" width="256" height="2" fill="rgba(16,24,40,0.20)" />

            {/* Double yellow medians */}
            <g stroke="#EAB308" strokeWidth="1.5" opacity="0.95">
              <line x1="298.4" y1="0" x2="298.4" y2="192" />
              <line x1="301.6" y1="0" x2="301.6" y2="192" />
              <line x1="298.4" y1="288" x2="298.4" y2="480" />
              <line x1="301.6" y1="288" x2="301.6" y2="480" />
              <line x1="0" y1="238.4" x2="252" y2="238.4" />
              <line x1="0" y1="241.6" x2="252" y2="241.6" />
              <line x1="348" y1="238.4" x2="600" y2="238.4" />
              <line x1="348" y1="241.6" x2="600" y2="241.6" />
            </g>

            {/* Lane dividers */}
            <g stroke="rgba(255,255,255,0.58)" strokeWidth="1.4" strokeDasharray="9 10">
              <line x1="276" y1="0" x2="276" y2="190" />
              <line x1="324" y1="0" x2="324" y2="190" />
              <line x1="276" y1="290" x2="276" y2="480" />
              <line x1="324" y1="290" x2="324" y2="480" />
              <line x1="0" y1="216" x2="250" y2="216" />
              <line x1="0" y1="264" x2="250" y2="264" />
              <line x1="350" y1="216" x2="600" y2="216" />
              <line x1="350" y1="264" x2="600" y2="264" />
            </g>

            {/* Zebra crossings */}
            <g fill="rgba(255,255,255,0.78)">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <React.Fragment key={i}>
                  <rect x={261 + i * 14} y="176" width="8" height="14" rx="1.4" />
                  <rect x={261 + i * 14} y="290" width="8" height="14" rx="1.4" />
                  <rect x="350" y={201 + i * 14} width="14" height="8" rx="1.4" />
                  <rect x="236" y={201 + i * 14} width="14" height="8" rx="1.4" />
                </React.Fragment>
              ))}
            </g>

            {/* Stop lines */}
            <g stroke="rgba(255,255,255,0.92)" strokeWidth="3">
              <line x1="259" y1="192" x2="296" y2="192" />
              <line x1="304" y1="288" x2="341" y2="288" />
              <line x1="348" y1="199" x2="348" y2="236" />
              <line x1="252" y1="244" x2="252" y2="281" />
            </g>

            {/* Approach arrows */}
            <g fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M276 132 V158 M272 152 L276 158 L280 152" />
              <path d="M324 86 V112 M320 106 L324 112 L328 106" />
              <path d="M120 222 H146 M140 218 L146 222 L140 226" />
              <path d="M470 258 H444 M450 254 L444 258 L450 262" />
              <path d="M276 348 V374 M272 368 L276 374 L280 368" />
              <path d="M324 398 V424 M320 418 L324 424 L328 418" />
            </g>

            {/* Buildings */}
            {BUILDINGS.map((b, i) => (
              <Building key={i} {...b} />
            ))}

            {/* Trees */}
            {TREES.map((tree, i) => (
              <g key={i}>
                <ellipse cx={tree.x + 5} cy={tree.y + 7} rx={tree.r} ry={tree.r * 0.78} fill="rgba(16,24,40,0.15)" />
                <circle cx={tree.x} cy={tree.y} r={tree.r} fill="#4E8C5F" />
                <circle cx={tree.x - tree.r * 0.28} cy={tree.y - tree.r * 0.24} r={tree.r * 0.62} fill="#6FA976" />
                <circle cx={tree.x + tree.r * 0.24} cy={tree.y + tree.r * 0.18} r={tree.r * 0.5} fill="#3A6B47" opacity="0.85" />
                <circle cx={tree.x} cy={tree.y} r={tree.r * 0.16} fill="#2F5B3D" />
              </g>
            ))}

            {/* Street lamps */}
            {[
              [236, 170], [364, 170], [236, 310], [364, 310],
            ].map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r="7" fill="rgba(255,232,170,0.26)" />
                <circle cx={x} cy={y} r="2.2" fill="#3B4450" stroke="#FEF3C7" strokeWidth="0.8" />
              </g>
            ))}

            {/* Vehicles */}
            <g transform="translate(324 240) rotate(90)">
              <HeroCar laneClass="hero-drive--forward" color="#3B82F6" roof="#E7EDF7" delay="-1.5s" duration="12s" />
            </g>
            <g transform="translate(324 240) rotate(90)">
              <HeroCar laneClass="hero-drive--forward" color="#E5E7EB" roof="#F8FAFC" delay="-7.8s" duration="13s" />
            </g>
            <g transform="translate(276 240) rotate(-90)">
              <HeroCar laneClass="hero-drive--forward" color="#C2703F" roof="#F6E6DA" delay="-4.2s" duration="11.5s" />
            </g>
            <g transform="translate(300 216)">
              <HeroCar laneClass="hero-drive--forward" color="#007F73" roof="#DFF7F1" delay="-2.4s" duration="12.5s" bus />
            </g>
            <g transform="translate(300 264) rotate(180)">
              <HeroCar laneClass="hero-drive--forward" color="#F59E0B" roof="#FEF3C7" delay="-6.1s" duration="13.5s" />
            </g>
            <g transform="translate(300 264) rotate(180)">
              <HeroCar laneClass="hero-drive--forward" color="#64748B" roof="#EDF1F5" delay="-0.6s" duration="11s" />
            </g>

            {/* Signal heads: S/L aspect + protected right aspect */}
            {[
              { x: 348, y: 186, group: "ns" },
              { x: 252, y: 294, group: "ns" },
              { x: 348, y: 294, group: "ew" },
              { x: 252, y: 186, group: "ew" },
            ].map((signal, i) => {
              const active = signal.group === "ns" ? nsGreen : !nsGreen;
              const activeColor = active ? "#22C55E" : "#EF4444";
              return (
                <g key={i} transform={`translate(${signal.x} ${signal.y})`}>
                  <circle cx="0" cy="0" r="8.5" fill={active ? "rgba(34,197,94,0.16)" : "rgba(239,68,68,0.12)"} />
                  <rect x="-11" y="-5.5" width="22" height="11" rx="3.4" fill="#1A1F26" stroke="rgba(255,255,255,0.28)" strokeWidth="0.7" />
                  <circle cx="-4.6" cy="0" r="2.3" fill={activeColor} />
                  <circle cx="4.6" cy="0" r="2.3" fill={active ? "#334155" : "#EF4444"} opacity={active ? 0.7 : 0.55} />
                </g>
              );
            })}
          </svg>

          <div className="pointer-events-none absolute inset-x-0 -bottom-4 mx-auto h-8 w-3/4 rounded-full bg-[rgba(16,24,40,0.20)] blur-xl" />
        </motion.div>

        {/* Floating glass overlays (flat, not tilted) */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.6, ease: MOTION_EASE }}
          className="absolute -left-2 top-6 hidden sm:block"
        >
          <div className="uf-glass rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#22C55E] uf-signal-pulse" />
              <span className="text-[10px] font-extrabold tracking-[0.14em] uppercase text-[var(--uf-muted)]">
                Live model
              </span>
            </div>
            <div className="font-display text-[13px] font-bold text-[var(--uf-ink)] mt-1">
              {nsGreen ? "N/S Straight & Left" : "E/W Straight & Left"}
            </div>
            <div className="text-[10.5px] text-[var(--uf-muted)] mt-0.5">Illustrative junction · 4 approaches</div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.0, duration: 0.6, ease: MOTION_EASE }}
          className="absolute -right-3 top-10 hidden lg:block"
        >
          <div className="uf-glass rounded-2xl px-3.5 py-3 w-[168px]">
            <div className="uf-kicker uf-kicker--xs mb-2">Signal plan</div>
            <div className="space-y-1.5">
              {SIGNAL_PLAN.map((phase) => {
                const active = phase.group === "ns" ? nsGreen : !nsGreen;
                return (
                  <div key={phase.label} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[var(--uf-ink-soft)]">
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: active ? phase.color : "rgba(22,24,29,0.18)" }}
                      />
                      {phase.label}
                    </span>
                    <span className={`font-mono-num text-[10.5px] ${active ? "font-semibold text-[var(--uf-ink)]" : "text-[var(--uf-faint)]"}`}>
                      {phase.value}s
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.15, duration: 0.6, ease: MOTION_EASE }}
          className="absolute -left-4 bottom-8 hidden md:block"
        >
          <div className="uf-glass rounded-2xl p-3 w-[208px]">
            <div className="flex items-center justify-between mb-2">
              <span className="uf-kicker uf-kicker--xs">Flow matrix</span>
              <span className="text-[9px] text-[var(--uf-faint)]">illustrative</span>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {ILLUSTRATIVE_FLOW.map((row, i) =>
                row.map((value, j) => (
                  <button
                    key={`${i}-${j}`}
                    type="button"
                    onMouseEnter={() => setActiveRoad(i)}
                    onFocus={() => setActiveRoad(i)}
                    onClick={() => setActiveRoad(i)}
                    className={`h-6 rounded-md font-mono-num text-[9.5px] transition-colors ${
                      i === j
                        ? "text-[rgba(22,24,29,0.24)]"
                        : activeRoad === i
                        ? "bg-[#007F73] text-white font-semibold"
                        : "bg-white/70 text-[var(--uf-ink-soft)] hover:bg-white"
                    }`}
                    aria-label={`${ROAD_FULL[i]} to ${ROAD_FULL[j]} flow, illustrative`}
                  >
                    {value}
                  </button>
                ))
              )}
            </div>
            <div className="mt-2 flex items-center justify-between text-[9.5px] text-[var(--uf-muted)]">
              <span className="font-semibold text-[var(--uf-ink)]">{ROAD_FULL[activeRoad]} row</span>
              <span className="font-mono-num">
                {ILLUSTRATIVE_FLOW[activeRoad].reduce((a, b) => a + b, 0)} veh
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.3, duration: 0.6, ease: MOTION_EASE }}
          className="absolute -right-2 bottom-10 hidden sm:block"
        >
          <div className="uf-glass rounded-xl px-3 py-2">
            <div className="font-mono-num text-[12.5px] font-semibold text-[var(--uf-ink)]">Q′ = Q + A − D</div>
            <div className="text-[9px] uppercase tracking-[0.12em] text-[var(--uf-faint)] mt-0.5">one-second queue update</div>
          </div>
        </motion.div>
      </div>

      <div className="mt-6 flex items-center justify-center gap-2 text-[10.5px] font-medium text-[var(--uf-faint)]">
        <span className="w-1 h-1 rounded-full bg-[var(--uf-faint)]" />
        Illustrative miniature model — not live simulation data
        <span className="w-1 h-1 rounded-full bg-[var(--uf-faint)]" />
      </div>
    </div>
  );
}

const STEPS = [
  {
    icon: ActivityIcon,
    title: "Vehicles arrive",
    text: "Four approaches feed demand into a 4×4 movement matrix.",
  },
  {
    icon: Grid3X3,
    title: "Queues update",
    text: "Each second adds arrivals and removes permitted departures.",
  },
  {
    icon: TimerReset,
    title: "Signals balance",
    text: "Candidate green timings are tested and compared honestly.",
  },
];

function ActivityIcon(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" {...props}>
      <path d="M4 17l4-6 3 2 3-5 2 3h4" />
      <circle cx="5" cy="6" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="6" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export default function Home() {
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [activeRoad, setActiveRoad] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setPhaseIndex((p) => (p === 0 ? 1 : 0)), 3800);
    return () => clearInterval(timer);
  }, []);

  return (
    <motion.div {...PAGE_TRANSITION} className="relative overflow-hidden">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
        <section className="grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] gap-10 xl:gap-14 items-center pt-10 sm:pt-14 lg:pt-16 pb-6">
          <div className="relative z-10 max-w-[560px]">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: MOTION_EASE }}
              className="uf-chip uf-chip--accent"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#007F73] uf-signal-pulse" />
              Matrix-based signal intelligence
            </motion.div>

            <h1 className="font-display mt-5 text-[clamp(42px,5.2vw,68px)] leading-[0.98] tracking-[-0.045em] font-extrabold text-[var(--uf-ink)]">
              <Reveal delay={0.08}>Every junction</Reveal>
              <Reveal delay={0.16}>
                has a <span className="text-[var(--uf-accent)]">rhythm.</span>
              </Reveal>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.34, duration: 0.65, ease: MOTION_EASE }}
              className="mt-5 text-[14px] sm:text-[15px] font-bold text-[var(--uf-accent)] tracking-[-0.01em]"
            >
              Matrix-Based Traffic Congestion Analysis and Signal Timing Simulator
            </motion.p>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.42, duration: 0.65, ease: MOTION_EASE }}
              className="mt-3 text-[14.5px] sm:text-[15px] leading-relaxed text-[var(--uf-muted)]"
            >
              A miniature city, a live 4×4 matrix and a better green light. UrbanFlow turns queue
              dynamics into signal timing you can see, test and explain — one second at a time.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.65, ease: MOTION_EASE }}
              className="mt-7 flex flex-wrap items-center gap-3"
            >
              <Link to="/simulator" className="uf-btn uf-btn-primary uf-btn--lg group">
                <Play className="w-4 h-4" />
                Launch Simulator
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link to="/matrix-lab" className="uf-btn uf-btn-ghost uf-btn--lg">
                <Sigma className="w-4 h-4 text-[var(--uf-accent)]" />
                Explore Mathematics
                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--uf-faint)]" />
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] font-semibold text-[var(--uf-muted)]"
            >
              <span>Indian left-hand traffic</span>
              <span className="w-1 h-1 rounded-full bg-[var(--uf-line-strong)]" />
              <span>1-second timesteps</span>
              <span className="w-1 h-1 rounded-full bg-[var(--uf-line-strong)]" />
              <span className="font-mono-num text-[10.5px]">4×4 NumPy matrices</span>
            </motion.div>
          </div>

          <div className="relative">
            <HeroDiorama phaseIndex={phaseIndex} activeRoad={activeRoad} setActiveRoad={setActiveRoad} />
          </div>
        </section>

        <section className="pb-14 pt-4">
          <div className="grid lg:grid-cols-[1.25fr_0.75fr] gap-4">
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, ease: MOTION_EASE }}
              className="uf-card p-5 sm:p-7"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <div className="uf-kicker">How it flows</div>
                  <h2 className="font-display text-[24px] sm:text-[27px] font-bold tracking-[-0.03em] text-[var(--uf-ink)] mt-1.5">
                    From asphalt to arithmetic.
                  </h2>
                </div>
                <Link
                  to="/analysis"
                  className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--uf-accent)] hover:gap-2.5 transition-all"
                >
                  Open analysis
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="mt-6 grid sm:grid-cols-3 gap-4">
                {STEPS.map((step, i) => {
                  const Icon = step.icon;
                  return (
                    <div key={step.title} className="relative">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-[10px] uf-clay flex items-center justify-center text-[var(--uf-accent)]">
                          <Icon className="w-4 h-4" />
                        </span>
                        <span className="font-mono-num text-[10px] font-semibold text-[var(--uf-faint)]">
                          0{i + 1}
                        </span>
                      </div>
                      <h3 className="mt-3 text-[13px] font-bold text-[var(--uf-ink)]">{step.title}</h3>
                      <p className="mt-1 text-[12px] leading-relaxed text-[var(--uf-muted)]">{step.text}</p>
                      {i < STEPS.length - 1 && (
                        <span className="hidden sm:block absolute top-4 -right-2.5 w-5 h-px bg-[var(--uf-line-strong)]" />
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: 0.08, ease: MOTION_EASE }}
              className="uf-clay--accent rounded-[24px] p-5 sm:p-6 flex flex-col justify-between gap-5"
            >
              <div>
                <div className="uf-kicker uf-kicker--accent">Queue balance</div>
                <div className="font-mono-num text-[25px] sm:text-[28px] font-semibold text-[var(--uf-ink)] mt-2 tracking-[-0.03em]">
                  Q_next = Q + A − D
                </div>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-[var(--uf-ink-soft)]">
                  Arrivals join the queue; permitted departures leave it. The canvas and every
                  number read the same simulation — nothing is estimated for display.
                </p>
              </div>
              <Link
                to="/matrix-lab"
                className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[var(--uf-accent)] hover:gap-2.5 transition-all w-fit"
              >
                Step inside the Matrix Lab
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </motion.div>
          </div>
        </section>
      </div>

      <footer className="border-t border-[var(--uf-line)] bg-white/45">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--uf-muted)]">
          <span>
            <strong className="font-display font-bold text-[var(--uf-ink)]">UrbanFlow</strong> · Matrix-based
            traffic congestion analysis and signal timing simulator
          </span>
          <span className="font-mono-num text-[10.5px]">Model results — validate before field use</span>
        </div>
      </footer>
    </motion.div>
  );
}
