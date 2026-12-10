import { MAIN_CONTENT_ID } from './main-content';
import { prefersReducedMotion } from './motion';

/** Frames the page may stand still, short of the top, before the scroll is started again. */
export const STALLED_FRAMES = 12;
/** How often a stalled scroll is started again before the page simply jumps to the top. */
export const MAX_RESTARTS = 6;
/** What the visitor does to take the scroll over; the page is then left where they put it. */
const TAKEOVER_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Sees a smooth scroll to the top through. WebKit stops a smooth scroll where
 * it is when the page's height changes under it (an image loading in on the
 * way up is enough), which would leave the visitor part of the way. While the
 * page stands still short of the top the scroll is started again, a limited
 * number of times, and then the page jumps. It stops at once if the visitor
 * scrolls, taps or presses a key themselves.
 */
function arriveAtTop(): void {
  if (typeof window.requestAnimationFrame !== 'function') return;
  let last = window.scrollY;
  let still = 0;
  let restarts = 0;
  let done = false;
  const stop = () => {
    done = true;
    for (const type of TAKEOVER_EVENTS) window.removeEventListener(type, stop);
  };
  const check = () => {
    if (done) return;
    const y = window.scrollY;
    if (y <= 0) return stop();
    still = Math.abs(y - last) < 1 ? still + 1 : 0;
    last = y;
    if (still >= STALLED_FRAMES) {
      still = 0;
      restarts += 1;
      if (restarts > MAX_RESTARTS) {
        window.scrollTo(0, 0);
        return stop();
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    window.requestAnimationFrame(check);
  };
  for (const type of TAKEOVER_EVENTS) window.addEventListener(type, stop, { passive: true });
  window.requestAnimationFrame(check);
}

/**
 * Scrolls back to the top (smoothly, unless reduced motion is asked for) and
 * moves focus to the page's `<main>`, so keyboard users start over at the
 * content. The hash route is left alone.
 */
export function backToTop(): void {
  if (typeof window.scrollTo === 'function') {
    const smooth = !prefersReducedMotion();
    try {
      window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
      if (smooth) arriveAtTop();
    } catch {
      window.scrollTo(0, 0);
    }
  }
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
}
