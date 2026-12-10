import { afterEach, describe, expect, test } from '@rstest/core';
import { act, render, screen } from '@testing-library/react';
import { Timeline, TimelineEntry } from '../../src/components/timeline';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const globals = globalThis as { IntersectionObserver?: unknown };
const originalObserver = globals.IntersectionObserver;

/** A fake IntersectionObserver that remembers which callback watches which element. */
function stubIntersectionObserver() {
  const watched = new Map<Element, ObserverCallback>();
  class FakeIntersectionObserver {
    callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe(el: Element) {
      watched.set(el, this.callback);
    }
    unobserve(el: Element) {
      watched.delete(el);
    }
    disconnect() {}
  }
  globals.IntersectionObserver = FakeIntersectionObserver;
  return {
    reach: (el: Element) => act(() => watched.get(el)?.([{ isIntersecting: true }])),
  };
}

function parts(entry: HTMLElement) {
  return {
    rail: entry.querySelector('[data-part="rail"]') as HTMLElement | null,
    fill: entry.querySelector('[data-part="rail"] > span') as HTMLElement | null,
    halo: entry.querySelector('[data-part="node"] > span:first-child') as HTMLElement,
    dot: entry.querySelector('[data-part="node"] > span:last-child') as HTMLElement,
  };
}

function renderTimeline() {
  render(
    <Timeline>
      <TimelineEntry className="pb-3">First</TimelineEntry>
      <TimelineEntry last>Second</TimelineEntry>
    </Timeline>,
  );
  return screen.getAllByRole('listitem');
}

describe('Timeline', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  test('is an ordered list of entries in the order given', () => {
    globals.IntersectionObserver = undefined;
    const entries = renderTimeline();
    expect(screen.getByRole('list').tagName).toBe('OL');
    expect(entries.map((entry) => entry.textContent)).toEqual(['First', 'Second']);
    expect(entries[0]).toHaveClass('pb-3');
  });

  test('runs a rail below every entry but the last', () => {
    globals.IntersectionObserver = undefined;
    const [first, second] = renderTimeline();
    expect(parts(first).rail).not.toBeNull();
    expect(parts(second).rail).toBeNull();
  });

  test('keeps its decoration out of the accessibility tree and out of print', () => {
    globals.IntersectionObserver = undefined;
    for (const entry of renderTimeline()) {
      expect(entry).toHaveClass('print:pl-0');
      const decorations = entry.querySelectorAll(':scope > [aria-hidden="true"]');
      expect(decorations.length).toBeGreaterThan(0);
      for (const decoration of decorations) {
        expect(decoration).toHaveClass('print:hidden');
      }
    }
  });

  test('is drawn at once without IntersectionObserver', () => {
    globals.IntersectionObserver = undefined;
    const [first] = renderTimeline();
    const { fill, dot } = parts(first);
    expect(first).toHaveAttribute('data-reached', 'true');
    expect(fill).toHaveClass('scale-y-100');
    expect(dot).toHaveClass('bg-accent-600');
  });

  test('draws each entry in when it is reached, one at a time, and never hides the content', () => {
    const observer = stubIntersectionObserver();
    const [first, second] = renderTimeline();
    const { fill, halo, dot } = parts(first);

    expect(first).toHaveAttribute('data-reached', 'false');
    expect(fill).toHaveClass('motion-safe:scale-y-0', 'motion-safe:transition-transform');
    expect(fill).not.toHaveClass('scale-y-0');
    expect(dot).toHaveClass('bg-transparent');
    expect(halo).not.toHaveClass('motion-safe:animate-ping');
    for (const entry of [first, second]) {
      expect(entry).not.toHaveClass('motion-safe:opacity-0');
    }

    observer.reach(first);
    expect(first).toHaveAttribute('data-reached', 'true');
    expect(second).toHaveAttribute('data-reached', 'false');
    expect(fill).toHaveClass('scale-y-100');
    expect(dot).toHaveClass('bg-accent-600');
    // The halo pings once, and only with motion.
    expect(halo).toHaveClass('motion-safe:animate-ping', 'opacity-0');
    expect(halo.style.animationIterationCount).toBe('1');

    observer.reach(second);
    expect(second).toHaveAttribute('data-reached', 'true');
  });
});
