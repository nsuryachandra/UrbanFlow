import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Minus, Plus } from "lucide-react";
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

/* UI-synced accessible dropdown menu matching UrbanFlow glass/clay surfaces. */
export function CustomSelect({
  value,
  options = [],
  onChange,
  disabled = false,
  variant = "field",
  mono = false,
  ariaLabel,
  placeholder = "Select…",
  className = "",
  menuClassName = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef(null);
  const listRef = useRef(null);

  const selectedIndex = options.findIndex((opt) => String(opt.value) === String(value));
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return undefined;
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKey = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    const timer = requestAnimationFrame(() => {
      const target = listRef.current?.querySelector('[data-selected="true"]');
      if (target) target.scrollIntoView({ block: "nearest" });
    });
    return () => cancelAnimationFrame(timer);
  }, [open, selectedIndex]);

  const handleSelect = (opt) => {
    if (!opt) return;
    onChange?.(opt.value);
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (disabled) return;
    if (!open && (event.key === "Enter" || event.key === " " || event.key === "ArrowDown")) {
      event.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (options.length ? (prev + 1) % options.length : -1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (options.length ? (prev - 1 + options.length) % options.length : -1));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (activeIndex >= 0 && options[activeIndex]) {
        handleSelect(options[activeIndex]);
      }
    }
  };

  const triggerClass =
    variant === "ghost"
      ? `w-full flex items-center justify-between gap-2 bg-transparent border-0 text-left text-[12.5px] font-bold text-[var(--uf-ink)] focus:outline-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${mono ? "font-mono-num" : ""}`
      : `uf-field w-full flex items-center justify-between gap-2 text-left text-[12px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${mono ? "font-mono-num" : ""}`;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={triggerClass}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[var(--uf-faint)] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--uf-accent)]" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && options.length > 0 && (
          <motion.div
            ref={listRef}
            role="listbox"
            aria-label={ariaLabel}
            initial={prefersReducedMotion() ? false : { opacity: 0, y: -4, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, y: -3, scale: 0.985 }}
            transition={{ duration: 0.14, ease: MOTION_EASE }}
            className={`absolute left-0 right-0 mt-1.5 z-50 min-w-[210px] rounded-[14px] border border-[var(--uf-line-strong)] bg-white/95 backdrop-blur-xl shadow-[var(--uf-shadow-2)] p-1.5 max-h-[260px] overflow-y-auto ${menuClassName}`}
          >
            {options.map((opt, idx) => {
              const isSelected = String(opt.value) === String(value);
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-selected={isSelected ? "true" : "false"}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelect(opt)}
                  className={`w-full flex items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12px] transition-colors ${
                    mono ? "font-mono-num" : ""
                  } ${
                    isSelected
                      ? "bg-[var(--uf-accent-mist)] text-[var(--uf-accent-deep)] font-bold"
                      : isHighlighted
                      ? "bg-[rgba(22,24,29,0.045)] text-[var(--uf-ink)] font-semibold"
                      : "text-[var(--uf-ink-soft)] font-medium hover:bg-[rgba(22,24,29,0.04)] hover:text-[var(--uf-ink)]"
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[var(--uf-accent)] shrink-0" />}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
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
