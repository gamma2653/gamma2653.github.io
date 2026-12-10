import { MAIN_CONTENT_ID } from './main-content';
import { prefersReducedMotion } from './motion';

/** How often a smooth scroll to the top is checked for still moving up. */
export const SCROLL_CHECK_MS = 250;

/** What a visitor does to take the scroll over; finishing it then stops. */
export const USER_SCROLL_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** The parts of `window` that `finishAtTop` uses, so tests can give it their own. */
export type ScrollView = Pick<
  Window,
  'scrollY' | 'scrollTo' | 'setTimeout' | 'clearTimeout' | 'addEventListener' | 'removeEventListener'
>;

let stopWatching: (() => void) | null = null;

/**
 * Makes sure a smooth scroll to the top gets there. Every `SCROLL_CHECK_MS` it
 * looks at `scrollY`: at the top it stops; still moving up, it keeps watching;
 * not moved since the last look (the scroll stalled or never started, which
 * an engine may do with a smooth scroll), it jumps to the top. If the page
 * moved down, or the visitor uses the wheel, touch, a pointer or a key, the
 * scroll is theirs and it stops without jumping. A new call replaces the last
 * watch. Returns a function that stops watching.
 */
export function finishAtTop(view: ScrollView = window): () => void {
  stopWatching?.();
  let last = view.scrollY;
  let timer = 0;
  const stop = () => {
    view.clearTimeout(timer);
    for (const type of USER_SCROLL_EVENTS) view.removeEventListener(type, stop);
    if (stopWatching === stop) stopWatching = null;
  };
  const check = () => {
    const now = view.scrollY;
    if (now <= 0 || now > last) {
      stop();
      return;
    }
    if (now === last) {
      view.scrollTo(0, 0);
      stop();
      return;
    }
    last = now;
    timer = view.setTimeout(check, SCROLL_CHECK_MS);
  };
  for (const type of USER_SCROLL_EVENTS) view.addEventListener(type, stop, { passive: true });
  timer = view.setTimeout(check, SCROLL_CHECK_MS);
  stopWatching = stop;
  return stop;
}

/**
 * Moves focus to the page's `<main>`, so keyboard users start over at the
 * content, then scrolls back to the top: smoothly unless reduced motion is
 * asked for, and finished with a jump if the smooth scroll stops short. Focus
 * moves first, so nothing after the scroll starts can interrupt it. The hash
 * route is left alone.
 */
export function backToTop(): void {
  document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
  if (typeof window.scrollTo !== 'function') return;
  const smooth = !prefersReducedMotion();
  try {
    window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  } catch {
    window.scrollTo(0, 0);
    return;
  }
  if (smooth) finishAtTop();
}
