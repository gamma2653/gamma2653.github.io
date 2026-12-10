import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { backToTop } from '../../src/lib/footer';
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
