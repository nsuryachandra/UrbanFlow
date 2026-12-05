import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Minus, Plus } from "lucide-react";
import { MOTION_EASE, MOTION_SPRING, prefersReducedMotion } from "../lib/motion";

/* Animated numerical readout used across metrics and the live strip. */
export function AnimatedNumber({ value, decimals = 0, suffix = "", prefix = "", className = "" }) {
  const target = Number.isFinite(Number(value)) ? Number(value) : 0;
  const [display, setDisplay] = useState(target);
  const fromRef = useRef(target);
  const rafRef = useRef(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setDisplay(target);
      fromRef.current = target;
      return undefined;
    }
    const from = fromRef.current;
    if (from === target) return undefined;
    const started = performance.now();
    const duration = 460;

    const tick = (now) => {
      const p = Math.min(1, (now - started) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(from + (target - from) * eased);
      if (p < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };

    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [target]);

  return (
    <span className={className}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

/* Premium range control with an accent-filled track. */
export function SoftSlider({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  accent = "var(--uf-accent)",
  label,
  disabled = false,
  className = "",
}) {
  const safe = Math.min(max, Math.max(min, Number(value) || 0));
  const pct = max === min ? 0 : ((safe - min) / (max - min)) * 100;

  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={safe}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
      aria-label={label}
      className={`uf-slider ${className}`}
      style={{ "--pct": `${pct}%`, "--slider-accent": accent }}
    />
  );
}

/* Compact tactile stepper for signal durations and counts. */
export function NumberStepper({
  value,
  min = 0,
  max = 100,
  step = 1,
  onChange,
  suffix = "",
  disabled = false,
  width = "w-14",
  ariaLabel,
}) {
  const clamp = (raw) => Math.min(max, Math.max(min, raw));
  const setValue = (raw) => {
    const next = Number(raw);
    onChange(clamp(Number.isFinite(next) ? next : min));
  };

  return (
    <div className="inline-flex items-center gap-0.5 rounded-[11px] uf-inset p-0.5">
      <button
        type="button"
        disabled={disabled || value <= min}
        onClick={() => setValue(value - step)}
        className="w-[26px] h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white hover:text-[var(--uf-ink)] transition-colors disabled:opacity-30"
        aria-label={`Decrease ${ariaLabel || "value"}`}
      >
        <Minus className="w-3 h-3" />
      </button>
      <div className={`${width} flex items-baseline justify-center gap-0.5`}>
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          onChange={(event) => setValue(event.target.value)}
          aria-label={ariaLabel}
          className="uf-clean w-full bg-transparent border-0 text-center font-mono-num text-[12px] font-semibold text-[var(--uf-ink)] focus:outline-none"
        />
        {suffix && <span className="font-mono-num text-[9.5px] text-[var(--uf-faint)]">{suffix}</span>}
      </div>
      <button
        type="button"
        disabled={disabled || value >= max}
        onClick={() => setValue(value + step)}
        className="w-[26px] h-7 rounded-lg flex items-center justify-center text-[var(--uf-muted)] hover:bg-white hover:text-[var(--uf-ink)] transition-colors disabled:opacity-30"
        aria-label={`Increase ${ariaLabel || "value"}`}
      >
        <Plus className="w-3 h-3" />
      </button>
    </div>
  );
}

/* Shared-layout segmented control. */
export function SegmentedControl({ options, value, onChange, layoutId, disabled = false, className = "" }) {
  return (
    <div className={`inline-flex items-center gap-0.5 rounded-[12px] uf-inset p-0.5 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled || option.disabled}
            onClick={() => onChange(option.value)}
            className={`relative rounded-[10px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors disabled:opacity-40 ${
              active ? "text-[var(--uf-ink)]" : "text-[var(--uf-muted)] hover:text-[var(--uf-ink)]"
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={MOTION_SPRING}
                className="absolute inset-0 rounded-[10px] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.10)] border border-[rgba(22,24,29,0.07)]"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {option.icon}
              {option.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* Mask reveal for editorial headlines. */
export function Reveal({ children, delay = 0, className = "" }) {
  return (
    <span className={`block overflow-hidden ${className}`}>
      <motion.span
        initial={{ y: "112%" }}
        animate={{ y: "0%" }}
        transition={{ duration: prefersReducedMotion() ? 0 : 0.85, delay, ease: MOTION_EASE }}
        className="block"
      >
        {children}
      </motion.span>
    </span>
  );
}

/* Tiny inline legend dot. */
export function LegendDot({ color, label }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--uf-muted)]">
      <span className="w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
      {label}
    </span>
  );
}
