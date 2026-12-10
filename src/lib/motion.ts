// Helpers for motion that goes beyond CSS: View Transitions started by hand
// (the theme switch) and the reduced-motion preference they must respect.

/** Set on <html> while a theme switch transition runs (see src/styles.css). */
export const THEME_SWITCH_ATTRIBUTE = 'data-theme-switch';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** True when the visitor asked for reduced motion. False where matchMedia is missing (jsdom). */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export type ViewTransitionHandle = {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
};

export type StartViewTransition = (update: () => void) => ViewTransitionHandle;

/** `document.startViewTransition`, bound to the document, or null where the browser has none. */
export function viewTransitionStarter(): StartViewTransition | null {
  if (typeof document === 'undefined') return null;
  const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition;
  return typeof start === 'function' ? start.bind(document) : null;
}

/** Radius of a circle centred at (x, y) that covers a width x height viewport. */
export function revealRadius(x: number, y: number, width: number, height: number): number {
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
}

/**
 * How far through the page the reader has scrolled, from 0 at the top to 1 at
 * the bottom (clamped, so overscroll stays in range), or null when the page is
 * too short to scroll. Drives `ScrollProgress`.
 */
export function scrollProgress(scrollTop: number, scrollHeight: number, viewportHeight: number): number | null {
  const scrollable = scrollHeight - viewportHeight;
  if (!(scrollable >= 1)) return null;
  return Math.min(1, Math.max(0, scrollTop / scrollable));
}

/**
 * Classes for a card's image that zooms in a little while its card (the
 * nearest `group`) is hovered. Motion-safe only; give the image an
 * `overflow-hidden` frame with the same rounding.
 */
export const CARD_IMAGE_ZOOM =
  'motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out motion-safe:group-hover:scale-105';
