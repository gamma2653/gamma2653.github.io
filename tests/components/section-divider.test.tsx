import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, test } from '@rstest/core';
import SectionDivider from '../../src/components/section-divider';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const globals = globalThis as { IntersectionObserver?: unknown };
const originalObserver = globals.IntersectionObserver;

function stubIntersectionObserver() {
  const state = { callback: undefined as ObserverCallback | undefined };
  class FakeIntersectionObserver {
    constructor(callback: ObserverCallback) {
      state.callback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globals.IntersectionObserver = FakeIntersectionObserver;
  return state;
}

function parts(container: HTMLElement) {
  const divider = container.querySelector('[data-part="section-divider"]') as HTMLElement;
  return {
    divider,
    halves: [...divider.querySelectorAll(':scope > span')] as HTMLElement[],
    spike: divider.querySelector('path') as SVGPathElement,
  };
}

describe('SectionDivider', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  test('is decorative and never prints', () => {
    globals.IntersectionObserver = undefined;
    const { container } = render(<SectionDivider />);
    const { divider, spike } = parts(container);
    expect(divider).toHaveAttribute('aria-hidden', 'true');
    expect(divider).toHaveClass('print:hidden');
    expect(spike).toHaveAttribute('pathLength', '1');
    expect(spike).toHaveAttribute('stroke', 'currentColor');
  });

  test('is drawn at once without IntersectionObserver', () => {
    globals.IntersectionObserver = undefined;
    const { container } = render(<SectionDivider />);
    const { divider, halves, spike } = parts(container);
    expect(divider).toHaveAttribute('data-drawn', 'true');
    expect(halves).toHaveLength(2);
    for (const half of halves) {
      expect(half).toHaveClass('scale-x-100');
      expect(half).not.toHaveClass('motion-safe:scale-x-0');
    }
    expect(spike).toHaveClass('motion-safe:animate-trace-draw');
  });

  test('fires its spike and runs the trace out on first intersection, motion-safe only', () => {
    const observer = stubIntersectionObserver();
    const { container } = render(<SectionDivider />);
    const { divider, halves, spike } = parts(container);

    expect(divider).toHaveAttribute('data-drawn', 'false');
    expect(spike).toHaveClass('motion-safe:[stroke-dashoffset:1]');
    expect(spike).not.toHaveClass('motion-safe:animate-trace-draw');
    for (const half of halves) {
      expect(half).toHaveClass('motion-safe:scale-x-0', 'motion-safe:transition-transform');
      expect(half).not.toHaveClass('scale-x-0');
    }

    act(() => observer.callback?.([{ isIntersecting: true }]));
    expect(divider).toHaveAttribute('data-drawn', 'true');
    expect(spike).toHaveClass('motion-safe:animate-trace-draw');
    for (const half of halves) {
      expect(half).toHaveClass('scale-x-100');
    }
  });
});
