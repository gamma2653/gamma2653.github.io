import { MAIN_CONTENT_ID } from './main-content';
import { prefersReducedMotion } from './motion';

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
