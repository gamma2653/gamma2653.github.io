import { afterEach, describe, expect, rstest, test } from '@rstest/core';
import { fireEvent, render } from '@testing-library/react';
import CursorSparks from '../../src/components/cursor-sparks';
import { SPARK_MS } from '../../src/lib/sparks';

const originalMatchMedia = window.matchMedia;

/** matchMedia that matches exactly the given queries. */
function stubMedia(matching: string[]) {
  window.matchMedia = ((query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

function sparksIn(container: HTMLElement) {
  return container.querySelectorAll<HTMLElement>('[data-part="spark"]');
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  rstest.useRealTimers();
});

describe('CursorSparks', () => {
  test('is an empty, decorative, click-through layer', () => {
    const { container } = render(<CursorSparks />);
    const layer = container.firstElementChild;
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer).toHaveClass('pointer-events-none', 'fixed', 'print:hidden', 'forced-colors:hidden');
    expect(layer).toBeEmptyDOMElement();
  });

  test('a mouse leaves a spark that fades under motion-safe and is then removed', () => {
    rstest.useFakeTimers();
    stubMedia(['(pointer: fine)']);
    const { container } = render(<CursorSparks />);
    fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 40, clientY: 60 });

    const sparks = sparksIn(container);
    expect(sparks).toHaveLength(1);
    expect(sparks[0]).toHaveClass('motion-safe:animate-spark');
    expect(sparks[0]).not.toHaveClass('animate-spark');
    expect(sparks[0].style.left).toBe('40px');
    expect(sparks[0].style.top).toBe('60px');

    rstest.advanceTimersByTime(SPARK_MS);
    expect(sparksIn(container)).toHaveLength(0);
  });

  test('no sparks under reduced motion or without a fine pointer', () => {
    for (const matching of [['(pointer: fine)', '(prefers-reduced-motion: reduce)'], []]) {
      stubMedia(matching);
      const { container, unmount } = render(<CursorSparks />);
      fireEvent.pointerMove(window, { pointerType: 'mouse', clientX: 40, clientY: 60 });
      expect(sparksIn(container)).toHaveLength(0);
      unmount();
    }
  });

  test('touch never sparks', () => {
    stubMedia(['(pointer: fine)']);
    const { container } = render(<CursorSparks />);
    fireEvent.pointerMove(window, { pointerType: 'touch', clientX: 40, clientY: 60 });
    expect(sparksIn(container)).toHaveLength(0);
  });
});
