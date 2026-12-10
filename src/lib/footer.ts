import { MAIN_CONTENT_ID } from './main-content';

/** What the footer neuron says before it has fired. */
export const RESTING_NOTE = 'Resting at -70 mV.';

/** The footer's live line for how many spikes the visitor has fired. */
export function spikeNote(count: number): string {
  if (!Number.isFinite(count) || count < 1) return RESTING_NOTE;
  const spikes = Math.floor(count);
  if (spikes === 1) return '1 spike fired.';
  if (spikes % 100 === 0) return `${spikes} spikes. You may be part neuron.`;
  if (spikes % 10 === 0) return `${spikes} spikes. Fire together, wire together.`;
  return `${spikes} spikes fired.`;
}

/** True when the user asked for reduced motion. False where matchMedia is missing (jsdom). */
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Scrolls back to the top (smoothly, unless reduced motion is asked for) and
 * moves focus to the page's `<main>`, so keyboard users start over at the
 * content. The hash route is left alone.
 */
export function backToTop(): void {
  if (typeof window.scrollTo === 'function') {
    try {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    } catch {
      window.scrollTo(0, 0);
    }
  }
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}
