import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { RESTING_NOTE, backToTop, prefersReducedMotion, spikeNote } from '../../src/lib/footer';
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

describe('spikeNote', () => {
  test('rests before the first spike', () => {
    expect(spikeNote(0)).toBe(RESTING_NOTE);
    expect(spikeNote(-3)).toBe(RESTING_NOTE);
    expect(spikeNote(Number.NaN)).toBe(RESTING_NOTE);
  });

  test('counts spikes, in the singular for one', () => {
    expect(spikeNote(1)).toBe('1 spike fired.');
    expect(spikeNote(2)).toBe('2 spikes fired.');
    expect(spikeNote(11)).toBe('11 spikes fired.');
  });

  test('has a line every 10 spikes and another every 100', () => {
    expect(spikeNote(10)).toBe('10 spikes. Fire together, wire together.');
    expect(spikeNote(30)).toBe('30 spikes. Fire together, wire together.');
    expect(spikeNote(100)).toBe('100 spikes. You may be part neuron.');
    expect(spikeNote(200)).toBe('200 spikes. You may be part neuron.');
  });
});

describe('prefersReducedMotion', () => {
  test('is false without matchMedia', () => {
    // @ts-expect-error - simulating an environment without matchMedia (jsdom)
    window.matchMedia = undefined;
    expect(prefersReducedMotion()).toBe(false);
  });

  test('follows the media query', () => {
    setReducedMotion(true);
    expect(prefersReducedMotion()).toBe(true);
    setReducedMotion(false);
    expect(prefersReducedMotion()).toBe(false);
  });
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
