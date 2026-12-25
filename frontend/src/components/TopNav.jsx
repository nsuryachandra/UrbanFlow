import React from "react";
import { Link, NavLink } from "react-router-dom";
import { motion } from "motion/react";
import { Activity, ChartLine, Sigma } from "lucide-react";
import { useSimulation } from "../context/SimulationContext";
import { MOTION_SPRING } from "../lib/motion";

export function BrandMark({ className = "w-8 h-8" }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="uf-brand-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#24272e" />
          <stop offset="1" stopColor="#111318" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#uf-brand-bg)" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="rgba(255,255,255,0.16)" />
      <path d="M16 5.5V26.5M5.5 16H26.5" stroke="rgba(248,250,252,0.2)" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M11.5 7V11.2C11.5 13.5 9.7 15.3 7.4 15.3H6"
        stroke="#7EE8D3"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20.5 25V20.8C20.5 18.5 22.3 16.7 24.6 16.7H26"
        stroke="#22C55E"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="3.1" fill="#007F73" stroke="#F5F5F7" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="0.9" fill="#D7FBF1" />
    </svg>
  );
}

const LINKS = [
  { to: "/simulator", label: "Simulator", icon: Activity },
  { to: "/analysis", label: "Analysis", icon: ChartLine },
  { to: "/matrix-lab", label: "Matrix Lab", icon: Sigma },
];

export default function TopNav() {
  const { scenarioName, configDirty } = useSimulation();

  return (
    <div className="sticky top-0 z-50 px-3 sm:px-4 pt-3 pb-1">
      <header className="uf-nav max-w-[1560px] mx-auto h-[58px] px-3 sm:px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <Link
          to="/"
          className="justify-self-start flex items-center gap-2.5 shrink-0 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007F73]"
          aria-label="UrbanFlow home"
        >
          <BrandMark className="w-8 h-8 drop-shadow-[0_4px_10px_rgba(16,24,40,0.22)]" />
          <span className="font-display text-[16px] font-bold tracking-tight text-[var(--uf-ink)]">
            UrbanFlow
          </span>
        </Link>

        <nav
          className="justify-self-center flex items-center gap-0.5 rounded-[13px] bg-[rgba(232,236,241,0.78)] border border-[rgba(22,24,29,0.06)] p-1"
          aria-label="Primary navigation"
        >
          {LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `relative rounded-[10px] px-2.5 sm:px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                    isActive
                      ? "text-[var(--uf-ink)]"
                      : "text-[var(--uf-muted)] hover:text-[var(--uf-ink)]"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon className={`w-3.5 h-3.5 ${isActive ? "text-[#007F73]" : ""}`} />
                      <span className="hidden md:inline">{item.label}</span>
                    </span>
                    {isActive && (
                      <motion.span
                        layoutId="uf-nav-active"
                        transition={MOTION_SPRING}
                        className="absolute inset-0 rounded-[10px] bg-white border border-[rgba(22,24,29,0.08)] shadow-[0_4px_14px_-6px_rgba(16,24,40,0.24),inset_0_1px_0_rgba(255,255,255,0.95)]"
                      />
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="justify-self-end flex items-center gap-2 shrink-0">
          <div className="hidden lg:flex items-center gap-2 rounded-[11px] bg-white/70 border border-[var(--uf-line)] px-2.5 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#007F73]" />
            <span className="text-[11.5px] font-semibold text-[var(--uf-ink)] max-w-[160px] truncate">
              {scenarioName}
            </span>
            {configDirty && (
              <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#F59E0B]/20 text-[#B45309]">
                Edited
              </span>
            )}
          </div>
        </div>
      </header>
    </div>
  );
}
