// The cursor's spark trail (src/components/cursor-sparks.tsx): when a spark is
// due, where it drifts, and whether this visitor gets sparks at all.
import { prefersReducedMotion } from './motion';

/** How long one spark lives; matches `--animate-spark` in src/styles.css. */
export const SPARK_MS = 600;

/** At most this many sparks are on screen at once. */
export const MAX_SPARKS = 12;

/** A new spark needs at least this long since the last one... */
export const SPARK_GAP_MS = 40;

/** ...and the pointer to have moved at least this far, in CSS pixels. */
export const SPARK_DISTANCE = 16;

export type SparkPoint = { x: number; y: number; t: number };

/** True when the pointer at `next` should leave a spark, given where the last spark was left. */
export function shouldSpark(last: SparkPoint | null, next: SparkPoint): boolean {
  if (last === null) return true;
  if (next.t - last.t < SPARK_GAP_MS) return false;
  return Math.hypot(next.x - last.x, next.y - last.y) >= SPARK_DISTANCE;
}

/** Where a spark drifts while it fades: a short hop in any direction, pulled slightly down. */
export function sparkDrift(random: () => number = Math.random): { dx: number; dy: number } {
  const angle = random() * 2 * Math.PI;
  const distance = 6 + random() * 10;
  return {
    dx: Math.round(Math.cos(angle) * distance),
    dy: Math.round(Math.sin(angle) * distance + 6),
  };
}

const FINE_POINTER_QUERY = '(pointer: fine)';

/** True when the main pointer is precise (a mouse or pen). False where matchMedia is missing (jsdom). */
export function hasFinePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(FINE_POINTER_QUERY).matches;
}

/** Sparks only follow a fine pointer, and never under reduced motion. */
export function sparksAllowed(): boolean {
  return hasFinePointer() && !prefersReducedMotion();
}
