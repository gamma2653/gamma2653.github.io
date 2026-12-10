import { afterEach, describe, expect, rstest, test } from '@rstest/core';
import { createEvent, fireEvent, render } from '@testing-library/react';
import CursorSparks from '../../src/components/cursor-sparks';
import { MAX_SPARKS, SPARK_DISTANCE, SPARK_GAP_MS, SPARK_MS } from '../../src/lib/sparks';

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

/** Moves a mouse to (x, y) at time `t` (the event's timeStamp). */
function move(x: number, y: number, t: number) {
  const event = createEvent.pointerMove(window, { pointerType: 'mouse', clientX: x, clientY: y });
  Object.defineProperty(event, 'timeStamp', { value: t });
  fireEvent(window, event);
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

  test('sparks are spaced out, and never more than MAX_SPARKS are on screen', () => {
    stubMedia(['(pointer: fine)']);
    const { container } = render(<CursorSparks />);
    move(0, 0, 0);
    // Far enough but too soon, then late enough but too close: neither sparks.
    move(SPARK_DISTANCE * 4, 0, SPARK_GAP_MS - 1);
    move(1, 0, SPARK_GAP_MS * 4);
    expect(sparksIn(container)).toHaveLength(1);

    for (let index = 1; index <= MAX_SPARKS + 4; index += 1) {
      move(index * SPARK_DISTANCE * 2, 0, SPARK_GAP_MS * 4 + index * SPARK_GAP_MS * 2);
    }
    expect(sparksIn(container)).toHaveLength(MAX_SPARKS);
  });

  test('touch never sparks', () => {
    stubMedia(['(pointer: fine)']);
    const { container } = render(<CursorSparks />);
    fireEvent.pointerMove(window, { pointerType: 'touch', clientX: 40, clientY: 60 });
    expect(sparksIn(container)).toHaveLength(0);
  });
});
