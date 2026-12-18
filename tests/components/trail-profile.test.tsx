import { afterEach, describe, expect, test } from '@rstest/core';
import { act, render } from '@testing-library/react';
import TrailProfile from '../../src/components/trail-profile';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const globals = globalThis as { IntersectionObserver?: unknown };
const originalObserver = globals.IntersectionObserver;

function stubIntersectionObserver() {
  const state = {
    callback: undefined as ObserverCallback | undefined,
    observed: [] as Element[],
  };
  class FakeIntersectionObserver {
    constructor(callback: ObserverCallback) {
      state.callback = callback;
    }
    observe(el: Element) {
      state.observed.push(el);
    }
    unobserve() {}
    disconnect() {}
  }
  globals.IntersectionObserver = FakeIntersectionObserver;
  return state;
}

function renderTrail() {
  const { container } = render(<TrailProfile />);
  const svg = container.querySelector('[data-part="trail-profile"]') as SVGSVGElement;
  return {
    svg,
    strokes: Array.from(svg.querySelectorAll('[data-part="trail"], [data-part="falls"]')),
    top: svg.querySelector('[data-part="trail-top"]') as SVGCircleElement,
    ground: svg.querySelector('[data-part="trail-ground"]') as SVGPathElement,
  };
}

function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(' ').filter(Boolean),
  );
}

describe('TrailProfile', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  test('is decorative and stays out of forced-colours mode', () => {
    globals.IntersectionObserver = undefined;
    const { svg, strokes } = renderTrail();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('forced-colors:hidden');
    // The trail and its four falls.
    expect(strokes).toHaveLength(5);
    for (const stroke of strokes) expect(stroke).toHaveAttribute('pathLength', '1');
    // `cascade` belongs to the Konami burst, which tests find anywhere on the page.
    expect(svg.querySelector('[data-part="cascade"]')).toBeNull();
  });

  test('is drawn at once without IntersectionObserver', () => {
    globals.IntersectionObserver = undefined;
    const { strokes, top, ground } = renderTrail();
    for (const stroke of strokes) expect(stroke).toHaveClass('[stroke-dashoffset:0]');
    expect(top).toHaveClass('opacity-100');
    expect(ground).toHaveClass('opacity-100');
  });

  test('draws in on first intersection, hidden until then only under motion-safe', () => {
    const observer = stubIntersectionObserver();
    const { svg, strokes, top, ground } = renderTrail();
    expect(observer.observed).toEqual([svg]);
    // The ground fades in with the line, so the draw-in is not given away by its outline.
    expect(ground).toHaveClass('motion-safe:opacity-0');
    expect(ground).not.toHaveClass('opacity-0');
    for (const stroke of strokes) {
      expect(stroke).toHaveClass('motion-safe:[stroke-dashoffset:1]');
      expect(stroke).not.toHaveClass('[stroke-dashoffset:1]');
    }
    expect(top).toHaveClass('motion-safe:opacity-0');
    expect(top).not.toHaveClass('opacity-0');

    act(() => observer.callback?.([{ isIntersecting: true }]));
    for (const stroke of strokes) expect(stroke).toHaveClass('[stroke-dashoffset:0]');
    expect(top).toHaveClass('opacity-100');
    expect(ground).toHaveClass('opacity-100');
  });

  test('moves only under motion-safe', () => {
    globals.IntersectionObserver = undefined;
    const { svg } = renderTrail();
    const moving = classTokens(svg).filter((token) => /transition|duration-|ease-|delay-|animate-/.test(token));
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
  });
});
