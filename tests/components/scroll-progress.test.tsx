import { afterEach, beforeEach, describe, expect, test } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import ScrollProgress from '../../src/components/scroll-progress';

const root = document.documentElement;
const originalRequestFrame = window.requestAnimationFrame;
const originalInnerHeight = window.innerHeight;
let frames = 0;

/** A 768px viewport over a page `scrollHeight` tall, scrolled to `scrollY`. */
function setPage(scrollHeight: number, scrollY: number) {
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: 768 });
  Object.defineProperty(root, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: scrollY });
}

beforeEach(() => {
  frames = 0;
  // Run each frame at once, so a scroll event updates the bar synchronously.
  window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
    frames += 1;
    callback(0);
    return frames;
  }) as typeof window.requestAnimationFrame;
});

afterEach(() => {
  window.requestAnimationFrame = originalRequestFrame;
  delete (root as unknown as { scrollHeight?: number }).scrollHeight;
  Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: originalInnerHeight });
});

describe('ScrollProgress', () => {
  test('is a decorative teal bar that never prints and only eases under motion-safe', () => {
    setPage(1768, 0);
    render(<ScrollProgress />);
    const bar = screen.getByTestId('scroll-progress');
    expect(bar).toHaveAttribute('aria-hidden', 'true');
    expect(bar).toHaveClass('print:hidden', 'pointer-events-none', 'origin-left', 'bg-accent-500', 'motion-safe:transition-transform');
    expect(bar).not.toHaveClass('transition-transform');
  });

  test('stays hidden on a page too short to scroll', () => {
    setPage(700, 0);
    render(<ScrollProgress />);
    const bar = screen.getByTestId('scroll-progress');
    expect(bar).toHaveAttribute('data-state', 'idle');
    expect(bar).toHaveClass('data-[state=idle]:opacity-0');
    expect(bar.style.transform).toBe('scaleX(0)');
  });

  test('fills with the scroll position, from the top to the bottom', () => {
    setPage(1768, 0);
    render(<ScrollProgress />);
    const bar = screen.getByTestId('scroll-progress');
    expect(bar).toHaveAttribute('data-state', 'tracking');
    expect(bar).toHaveAttribute('data-progress', '0.00');

    setPage(1768, 250);
    fireEvent.scroll(window);
    expect(bar).toHaveAttribute('data-progress', '0.25');
    expect(bar.style.transform).toBe('scaleX(0.25)');

    setPage(1768, 1000);
    fireEvent.scroll(window);
    expect(bar).toHaveAttribute('data-progress', '1.00');
    expect(bar.style.transform).toBe('scaleX(1)');
  });

  test('measures again when the window is resized', () => {
    setPage(1768, 500);
    render(<ScrollProgress />);
    const bar = screen.getByTestId('scroll-progress');
    expect(bar).toHaveAttribute('data-progress', '0.50');

    setPage(2768, 500);
    fireEvent(window, new Event('resize'));
    expect(bar).toHaveAttribute('data-progress', '0.25');
  });

  test('stops listening once unmounted', () => {
    setPage(1768, 0);
    const { unmount } = render(<ScrollProgress />);
    fireEvent.scroll(window);
    const seen = frames;
    expect(seen).toBeGreaterThan(0);

    unmount();
    fireEvent.scroll(window);
    expect(frames).toBe(seen);
  });
});
