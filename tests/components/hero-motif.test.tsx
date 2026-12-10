import { expect, test, describe, afterEach } from '@rstest/core';
import { act, render } from '@testing-library/react';
import HeroMotif from '../../src/components/hero-motif';
import { CIRCUIT, GEARS, HERO_MOTIFS, RASTER, rasterTicks, type HeroMotifName } from '../../src/lib/page-hero';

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

function renderMotif(motif: HeroMotifName): SVGSVGElement {
  const { container } = render(<HeroMotif motif={motif} className="extra" />);
  return container.querySelector('svg') as SVGSVGElement;
}

/** Strokes that draw in (drawIn) and shapes that fade in (fadeIn). */
function animatedParts(svg: SVGSVGElement) {
  return {
    strokes: Array.from(svg.querySelectorAll('[class*="stroke-dasharray"]')),
    faded: Array.from(svg.querySelectorAll('[class*="opacity-"]')),
  };
}

/** Every class token on the element and everything inside it. */
function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(/ +/).filter(Boolean),
  );
}

describe('HeroMotif', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  for (const motif of HERO_MOTIFS) {
    describe(motif, () => {
      test('is decorative and carries the hook class that hides it in print and forced colours', () => {
        globals.IntersectionObserver = undefined;
        const svg = renderMotif(motif);
        expect(svg).toHaveAttribute('aria-hidden', 'true');
        expect(svg).toHaveAttribute('data-motif', motif);
        expect(svg).toHaveClass('hero-motif', 'extra');
        expect(svg.querySelector('text, title, a, [tabindex]')).toBeNull();
      });

      test('is drawn at once without IntersectionObserver', () => {
        globals.IntersectionObserver = undefined;
        const svg = renderMotif(motif);
        expect(svg).toHaveAttribute('data-drawn', 'true');
        const { strokes, faded } = animatedParts(svg);
        expect(strokes.length).toBeGreaterThan(0);
        for (const stroke of strokes) expect(stroke).toHaveClass('[stroke-dashoffset:0]');
        for (const shape of faded) expect(shape).toHaveClass('opacity-100');
      });

      test('draws in on first intersection, undrawn until then only under motion-safe', () => {
        const observer = stubIntersectionObserver();
        const svg = renderMotif(motif);
        expect(observer.observed).toEqual([svg]);
        expect(svg).toHaveAttribute('data-drawn', 'false');
        const { strokes, faded } = animatedParts(svg);
        for (const stroke of strokes) {
          expect(stroke).toHaveClass('motion-safe:[stroke-dashoffset:1]');
          expect(stroke).not.toHaveClass('[stroke-dashoffset:1]');
        }
        for (const shape of faded) {
          expect(shape).toHaveClass('motion-safe:opacity-0');
          expect(shape).not.toHaveClass('opacity-0');
        }

        act(() => observer.callback?.([{ isIntersecting: true }]));
        expect(svg).toHaveAttribute('data-drawn', 'true');
        for (const stroke of strokes) expect(stroke).toHaveClass('[stroke-dashoffset:0]');
        for (const shape of faded) expect(shape).toHaveClass('opacity-100');
      });

      test('moves only under motion-safe', () => {
        globals.IntersectionObserver = undefined;
        const svg = renderMotif(motif);
        const moving = classTokens(svg).filter((token) => /transition|duration-|ease-|delay-|animate-/.test(token));
        expect(moving.length).toBeGreaterThan(0);
        expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
      });
    });
  }

  test('circuit: a pad at the end of every trace', () => {
    globals.IntersectionObserver = undefined;
    const svg = renderMotif('circuit');
    expect(svg.querySelectorAll('circle')).toHaveLength(CIRCUIT.traces.length);
    expect(animatedParts(svg).strokes).toHaveLength(CIRCUIT.traces.length);
  });

  test('gears: both gears and the servo horn turn once, under motion-safe', () => {
    globals.IntersectionObserver = undefined;
    const svg = renderMotif('gears');
    expect(svg.querySelectorAll('[data-part="gear"]')).toHaveLength(GEARS.length);
    expect(svg.querySelectorAll('[class*="animate-hero-turn"]')).toHaveLength(GEARS.length + 1);
    expect(svg.querySelector('[data-part="servo-horn"]')).toHaveClass('motion-safe:animate-hero-turn');
  });

  test('gears: both start turning together, so they stay meshed', () => {
    globals.IntersectionObserver = undefined;
    const svg = renderMotif('gears');
    const delays = Array.from(svg.querySelectorAll<SVGGElement>('[data-part="gear"]')).map(
      (gear) => gear.style.animationDelay,
    );
    expect(delays).toHaveLength(GEARS.length);
    expect(delays[0]).not.toBe('');
    expect(new Set(delays).size).toBe(1);
  });

  test('raster: one tick per generated spike, the burst column in the strong tone', () => {
    globals.IntersectionObserver = undefined;
    const svg = renderMotif('raster');
    const ticks = svg.querySelectorAll('[data-part="tick"]');
    expect(ticks).toHaveLength(rasterTicks(RASTER.seed, RASTER).length);
    const burst = Array.from(ticks).filter((tick) => tick.classList.contains('text-accent-700'));
    expect(burst).toHaveLength(RASTER.rows);
  });
});
