import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { backToTop, finishAtTop, USER_SCROLL_EVENTS, type ScrollView } from '../../src/lib/footer';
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

  test('moves focus to main before it starts scrolling', () => {
    setReducedMotion(false);
    const main = addMain();
    let focusedWhenScrolled: Element | null = null;
    window.scrollTo = (() => {
      focusedWhenScrolled = document.activeElement;
    }) as typeof window.scrollTo;
    backToTop();
    expect(focusedWhenScrolled).toBe(main);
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

/** A stand-in for the window: the test sets `scrollY` and runs the pending check with `tick()`. */
function fakeView(start: number) {
  const listeners = new Map<string, () => void>();
  let pending: (() => void) | null = null;
  const jumps: unknown[][] = [];
  const view = {
    scrollY: start,
    scrollTo: (...args: unknown[]) => {
      jumps.push(args);
      view.scrollY = 0;
    },
    setTimeout: (handler: () => void) => {
      pending = handler;
      return 1;
    },
    clearTimeout: () => {
      pending = null;
    },
    addEventListener: (type: string, listener: () => void) => {
      listeners.set(type, listener);
    },
    removeEventListener: (type: string) => {
      listeners.delete(type);
    },
  };
  return {
    view,
    asView: view as unknown as ScrollView,
    jumps,
    listeners,
    tick() {
      const run = pending;
      pending = null;
      run?.();
    },
    watching: () => pending !== null,
  };
}

describe('finishAtTop', () => {
  test('leaves a smooth scroll that arrives alone', () => {
    const fake = fakeView(2000);
    finishAtTop(fake.asView);
    fake.view.scrollY = 1200;
    fake.tick();
    expect(fake.watching()).toBe(true);
    fake.view.scrollY = 0;
    fake.tick();
    expect(fake.watching()).toBe(false);
    expect(fake.jumps).toEqual([]);
    expect(fake.listeners.size).toBe(0);
  });

  test('jumps to the top when the smooth scroll stalls on the way', () => {
    const fake = fakeView(2000);
    finishAtTop(fake.asView);
    fake.view.scrollY = 1500;
    fake.tick();
    fake.tick();
    expect(fake.jumps).toEqual([[0, 0]]);
    expect(fake.view.scrollY).toBe(0);
    expect(fake.watching()).toBe(false);
    expect(fake.listeners.size).toBe(0);
  });

  test('jumps to the top when the smooth scroll never starts', () => {
    const fake = fakeView(2000);
    finishAtTop(fake.asView);
    fake.tick();
    expect(fake.jumps).toEqual([[0, 0]]);
  });

  test('leaves the page alone when the visitor scrolls it down', () => {
    const fake = fakeView(2000);
    finishAtTop(fake.asView);
    fake.view.scrollY = 2400;
    fake.tick();
    expect(fake.jumps).toEqual([]);
    expect(fake.watching()).toBe(false);
  });

  test.each([...USER_SCROLL_EVENTS])('stops without jumping on %s', (type) => {
    const fake = fakeView(2000);
    finishAtTop(fake.asView);
    expect(fake.listeners.has(type)).toBe(true);
    fake.listeners.get(type)!();
    expect(fake.watching()).toBe(false);
    expect(fake.listeners.size).toBe(0);
    fake.tick();
    expect(fake.jumps).toEqual([]);
  });

  test('a second press replaces the first watch', () => {
    const first = fakeView(2000);
    const second = fakeView(1800);
    finishAtTop(first.asView);
    const stop = finishAtTop(second.asView);
    expect(first.watching()).toBe(false);
    expect(first.listeners.size).toBe(0);
    expect(second.watching()).toBe(true);
    stop();
    expect(second.watching()).toBe(false);
  });
});
