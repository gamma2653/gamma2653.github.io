import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { MAX_RESTARTS, STALLED_FRAMES, backToTop } from '../../src/lib/footer';
import { MAIN_CONTENT_ID } from '../../src/lib/main-content';

const originalMatchMedia = window.matchMedia;
const originalScrollTo = window.scrollTo;
let scrolls: unknown[][] = [];

function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  scrolls = [];
  window.scrollTo = ((...args: unknown[]) => {
    scrolls.push(args);
  }) as typeof window.scrollTo;
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.scrollTo = originalScrollTo;
  document.body.innerHTML = '';
});

describe('backToTop', () => {
  function addMain() {
    const main = document.createElement('main');
    main.id = MAIN_CONTENT_ID;
    main.tabIndex = -1;
    document.body.appendChild(main);
    return main;
  }

  test('scrolls smoothly to the top and focuses main', () => {
    setReducedMotion(false);
    const main = addMain();
    backToTop();
    expect(scrolls).toEqual([[{ top: 0, behavior: 'smooth' }]]);
    expect(document.activeElement).toBe(main);
  });

  test('jumps without smooth scrolling under reduced motion', () => {
    setReducedMotion(true);
    addMain();
    backToTop();
    expect(scrolls).toEqual([[{ top: 0, behavior: 'auto' }]]);
  });

  test('falls back to scrollTo(0, 0) where options are not understood', () => {
    let calls = 0;
    window.scrollTo = ((...args: unknown[]) => {
      calls += 1;
      if (typeof args[0] === 'object') throw new TypeError('no options');
      scrolls.push(args);
    }) as typeof window.scrollTo;
    backToTop();
    expect(calls).toBe(2);
    expect(scrolls).toEqual([[0, 0]]);
  });

  test('does nothing harmful without a main element', () => {
    expect(() => backToTop()).not.toThrow();
  });
});

describe('backToTop when the smooth scroll stalls', () => {
  const originalRequest = window.requestAnimationFrame;
  const originalScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
  let frames: FrameRequestCallback[] = [];
  let y = 0;

  beforeEach(() => {
    frames = [];
    y = 2000;
    setReducedMotion(false);
    window.requestAnimationFrame = ((callback: FrameRequestCallback) => frames.push(callback)) as typeof window.requestAnimationFrame;
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => y });
  });

  afterEach(() => {
    window.requestAnimationFrame = originalRequest;
    if (originalScrollY) Object.defineProperty(window, 'scrollY', originalScrollY);
    else delete (window as unknown as Record<string, unknown>).scrollY;
  });

  /** Runs `count` frames; `move` says where the page is after each. */
  function run(count: number, move: (at: number) => number = (at) => at) {
    for (let frame = 0; frame < count; frame++) {
      const due = frames;
      frames = [];
      y = move(y);
      due.forEach((callback) => callback(0));
    }
  }

  test('a scroll that keeps moving is left alone, and nothing runs once it is at the top', () => {
    backToTop();
    run(100, (at) => Math.max(0, at - 50));
    expect(scrolls).toHaveLength(1);
    expect(frames).toHaveLength(0);
  });

  test('a scroll that stops short of the top is started again', () => {
    backToTop();
    run(STALLED_FRAMES - 1);
    expect(scrolls).toHaveLength(1);
    run(2);
    expect(scrolls).toEqual([[{ top: 0, behavior: 'smooth' }], [{ top: 0, behavior: 'smooth' }]]);
    run(100, (at) => Math.max(0, at - 50));
    expect(scrolls).toHaveLength(2);
    expect(frames).toHaveLength(0);
  });

  test('a page that never moves jumps to the top in the end', () => {
    backToTop();
    run((MAX_RESTARTS + 2) * (STALLED_FRAMES + 1));
    expect(scrolls).toHaveLength(MAX_RESTARTS + 2);
    expect(scrolls[scrolls.length - 1]).toEqual([0, 0]);
    expect(frames).toHaveLength(0);
  });

  test('the visitor scrolling takes over: the scroll is not started again', () => {
    backToTop();
    run(3);
    window.dispatchEvent(new Event('wheel'));
    run(STALLED_FRAMES * 3);
    expect(scrolls).toHaveLength(1);
    expect(frames).toHaveLength(0);
  });

  test('under reduced motion nothing is watched', () => {
    setReducedMotion(true);
    backToTop();
    expect(frames).toHaveLength(0);
  });
});
