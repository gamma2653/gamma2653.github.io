import { afterEach, describe, expect, rstest, test } from '@rstest/core';
import { prefersReducedMotion, revealRadius, viewTransitionStarter } from '../../src/lib/motion';

const originalMatchMedia = window.matchMedia;

function stubMatchMedia(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion: reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
});

describe('prefersReducedMotion', () => {
  test('is false where matchMedia is missing', () => {
    (window as unknown as { matchMedia?: unknown }).matchMedia = undefined;
    expect(prefersReducedMotion()).toBe(false);
  });

  test('follows the reduced-motion media query', () => {
    stubMatchMedia(true);
    expect(prefersReducedMotion()).toBe(true);
    stubMatchMedia(false);
    expect(prefersReducedMotion()).toBe(false);
  });
});

describe('viewTransitionStarter', () => {
  test('is null where the browser has no View Transitions (jsdom)', () => {
    expect(viewTransitionStarter()).toBeNull();
  });

  test('returns startViewTransition bound to the document', () => {
    const seen: unknown[] = [];
    const handle = { ready: Promise.resolve(), finished: Promise.resolve() };
    const start = rstest.fn(function (this: unknown, update: () => void) {
      seen.push(this);
      update();
      return handle;
    });
    Object.defineProperty(document, 'startViewTransition', { configurable: true, writable: true, value: start });

    const update = rstest.fn();
    const starter = viewTransitionStarter();
    expect(starter).not.toBeNull();
    expect(starter!(update)).toBe(handle);
    expect(update).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([document]);
  });
});

describe('revealRadius', () => {
  test('reaches the farthest corner of the viewport', () => {
    expect(revealRadius(0, 0, 300, 400)).toBe(500);
    expect(revealRadius(300, 400, 300, 400)).toBe(500);
    expect(revealRadius(150, 200, 300, 400)).toBe(250);
    expect(revealRadius(280, 20, 300, 400)).toBeCloseTo(Math.hypot(280, 380));
  });
});
