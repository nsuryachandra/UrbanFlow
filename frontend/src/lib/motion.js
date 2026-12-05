/**
 * Purposeful motion presets and accessibility helpers for UrbanFlow.
 */

export function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const MOTION_SPRING = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

export const MOTION_EASE = [0.22, 1, 0.36, 1];

export const PAGE_TRANSITION = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.28, ease: MOTION_EASE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.16, ease: MOTION_EASE } },
};
