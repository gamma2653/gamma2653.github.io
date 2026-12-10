import { afterEach, beforeEach, describe, expect, test } from '@rstest/core';
import { act, render } from '@testing-library/react';
import NeuralBackdrop from '../../src/components/neural-backdrop';
import { FOOTER_SPIKE_EVENT, sendSpike } from '../../src/lib/footer-neuron';

type Listener = (event: { matches: boolean }) => void;
type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const canvasProto = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
const originalGetContext = HTMLCanvasElement.prototype.getContext;
const originalMatchMedia = window.matchMedia;
const originalRequest = window.requestAnimationFrame;
const originalCancel = window.cancelAnimationFrame;
const globals = globalThis as { IntersectionObserver?: unknown };
const originalObserver = globals.IntersectionObserver;
const originalRatio = Object.getOwnPropertyDescriptor(window, 'devicePixelRatio');
const REDUCED = '(prefers-reduced-motion: reduce)';

/** A 2D context that records what was drawn. */
function stubContext() {
  const calls = { arc: 0, clearRect: 0, setTransform: 0 };
  const noop = () => {};
  const context = {
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fill: noop,
    arc: () => {
      calls.arc += 1;
    },
    clearRect: () => {
      calls.clearRect += 1;
    },
    setTransform: () => {
      calls.setTransform += 1;
    },
  };
  HTMLCanvasElement.prototype.getContext = (() => context) as unknown as typeof originalGetContext;
  return calls;
}

/** matchMedia with a settable reduced-motion preference; every other query never matches. */
function stubReducedMotion(initial: boolean) {
  const state = { matches: initial, listeners: new Map<string, Listener[]>() };
  const listenersOf = (query: string) => state.listeners.get(query) ?? [];
  window.matchMedia = ((query: string) => ({
    matches: query === REDUCED ? state.matches : false,
    media: query,
    addEventListener: (_: string, listener: Listener) => {
      state.listeners.set(query, [...listenersOf(query), listener]);
    },
    removeEventListener: (_: string, listener: Listener) => {
      state.listeners.set(
        query,
        listenersOf(query).filter((other) => other !== listener),
      );
    },
  })) as unknown as typeof window.matchMedia;
  return {
    /** Listeners on every query (reduced motion and the pixel ratio). */
    listenerCount: () => [...state.listeners.values()].reduce((total, listeners) => total + listeners.length, 0),
    set(matches: boolean) {
      state.matches = matches;
      listenersOf(REDUCED).forEach((listener) => listener({ matches }));
    },
    /** Fires a change on `query`, as the browser does when it stops matching. */
    change(query: string) {
      listenersOf(query).forEach((listener) => listener({ matches: false }));
    },
    /** The queries that have a listener now. */
    watched() {
      return [...state.listeners].filter(([, listeners]) => listeners.length > 0).map(([query]) => query);
    },
  };
}

function setPixelRatio(ratio: number) {
  Object.defineProperty(window, 'devicePixelRatio', { configurable: true, writable: true, value: ratio });
}

function stubAnimationFrames() {
  const state = { queued: new Map<number, FrameRequestCallback>(), next: 1, cancelled: [] as number[] };
  window.requestAnimationFrame = (callback: FrameRequestCallback) => {
    const id = state.next++;
    state.queued.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id: number) => {
    state.cancelled.push(id);
    state.queued.delete(id);
  };
  return {
    state,
    run(now: number) {
      const callbacks = [...state.queued.values()];
      state.queued.clear();
      callbacks.forEach((callback) => callback(now));
    },
  };
}

function stubIntersectionObserver() {
  const state = { callback: undefined as ObserverCallback | undefined, disconnected: false };
  class FakeIntersectionObserver {
    constructor(callback: ObserverCallback) {
      state.callback = callback;
    }
    observe() {}
    unobserve() {}
    disconnect() {
      state.disconnected = true;
    }
  }
  globals.IntersectionObserver = FakeIntersectionObserver;
  return state;
}

let tabHidden = false;

function setTabHidden(hidden: boolean) {
  tabHidden = hidden;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function canvasOf(container: HTMLElement): HTMLCanvasElement {
  const canvas = container.querySelector('canvas');
  if (!canvas) throw new Error('no canvas');
  return canvas;
}

beforeEach(() => {
  tabHidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => tabHidden });
  // jsdom lays nothing out: give the canvas a size.
  canvasProto.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: 600,
    bottom: 400,
    width: 600,
    height: 400,
    toJSON: () => ({}),
  });
});

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).hidden;
  delete canvasProto.getBoundingClientRect;
  HTMLCanvasElement.prototype.getContext = originalGetContext;
  window.matchMedia = originalMatchMedia;
  window.requestAnimationFrame = originalRequest;
  window.cancelAnimationFrame = originalCancel;
  globals.IntersectionObserver = originalObserver;
  if (originalRatio) Object.defineProperty(window, 'devicePixelRatio', originalRatio);
  else delete (window as unknown as Record<string, unknown>).devicePixelRatio;
});

describe('NeuralBackdrop', () => {
  test('is hidden from assistive technology and takes no focus', () => {
    stubContext();
    stubReducedMotion(true);
    const { container } = render(<NeuralBackdrop className="custom" />);
    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute('aria-hidden', 'true');
    expect(wrapper).toHaveClass('custom', 'pointer-events-none', 'print:hidden', 'forced-colors:hidden');
    expect(canvasOf(container)).not.toHaveAttribute('tabindex');
  });

  test('says it is off when the browser gives no 2D canvas', () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as unknown as typeof originalGetContext;
    const { container } = render(<NeuralBackdrop />);
    expect(canvasOf(container)).toHaveAttribute('data-state', 'off');
  });

  test('under reduced motion draws one still frame and requests no animation frame', () => {
    const calls = stubContext();
    stubReducedMotion(true);
    const frames = stubAnimationFrames();
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    expect(canvas).toHaveAttribute('data-state', 'still');
    expect(calls.arc).toBeGreaterThan(0);
    expect(frames.state.queued.size).toBe(0);
    // Sized for the device pixel ratio.
    expect(canvas.width).toBe(600 * Math.min(window.devicePixelRatio || 1, 2));
    expect(calls.setTransform).toBeGreaterThan(0);
  });

  test('without requestAnimationFrame shows the still frame', () => {
    stubContext();
    stubReducedMotion(false);
    (window as unknown as Record<string, unknown>).requestAnimationFrame = undefined;
    const { container } = render(<NeuralBackdrop />);
    expect(canvasOf(container)).toHaveAttribute('data-state', 'still');
  });

  test('with motion allowed it runs, drawing on every frame', () => {
    const calls = stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { container } = render(<NeuralBackdrop />);
    expect(canvasOf(container)).toHaveAttribute('data-state', 'running');
    expect(frames.state.queued.size).toBe(1);
    const before = calls.clearRect;
    act(() => frames.run(16));
    act(() => frames.run(32));
    expect(calls.clearRect).toBe(before + 2);
    expect(frames.state.queued.size).toBe(1);
  });

  test('pauses while the tab is hidden and resumes when it is shown', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    setTabHidden(true);
    expect(canvas).toHaveAttribute('data-state', 'paused');
    expect(frames.state.cancelled).toHaveLength(1);
    expect(frames.state.queued.size).toBe(0);
    setTabHidden(false);
    expect(canvas).toHaveAttribute('data-state', 'running');
    expect(frames.state.queued.size).toBe(1);
  });

  test('pauses while scrolled off-screen', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const observer = stubIntersectionObserver();
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    act(() => observer.callback?.([{ isIntersecting: false }]));
    expect(canvas).toHaveAttribute('data-state', 'paused');
    expect(frames.state.queued.size).toBe(0);
    act(() => observer.callback?.([{ isIntersecting: true }]));
    expect(canvas).toHaveAttribute('data-state', 'running');
  });

  test('takes a spike from the footer neuron and shows it as a volley on the next frame', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    expect(canvas).not.toHaveAttribute('data-volleys');
    expect(sendSpike(0.5)).toBe(true);
    expect(canvas).not.toHaveAttribute('data-volleys');
    act(() => frames.run(16));
    expect(canvas).toHaveAttribute('data-volleys', '1');
  });

  test('quiet: nothing fires until the footer neuron or a tap fires it', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { container } = render(
      <>
        <NeuralBackdrop quiet />
        <button type="button">A control</button>
      </>,
    );
    const canvas = canvasOf(container);
    const runFor = (ms: number, from: number) => {
      for (let now = from; now < from + ms; now += 16) act(() => frames.run(now));
    };
    const press = (target: Element, x: number, y: number) =>
      act(() => {
        target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: x, clientY: y }));
      });

    // Long past the opening spike of the hero's backdrop, with the pointer over it and the page scrolled.
    act(() => {
      window.dispatchEvent(new MouseEvent('pointermove', { clientX: 300, clientY: 200 }));
      window.dispatchEvent(new Event('scroll'));
    });
    runFor(8000, 0);
    expect(canvas).toHaveAttribute('data-state', 'running');
    expect(canvas).toHaveAttribute('data-active', 'false');

    // A press on a control is that control's, not a tap on the network.
    press(container.querySelector('button')!, 300, 200);
    runFor(200, 8000);
    expect(canvas).toHaveAttribute('data-active', 'false');

    expect(sendSpike(0.5)).toBe(true);
    runFor(200, 8200);
    expect(canvas).toHaveAttribute('data-volleys', '1');
    expect(canvas).toHaveAttribute('data-active', 'true');

    // The wave runs out, and the network is quiet again.
    runFor(40_000, 8400);
    expect(canvas).toHaveAttribute('data-active', 'false');

    press(document.body, 300, 200);
    runFor(200, 48_400);
    expect(canvas).toHaveAttribute('data-active', 'true');
  });

  test('quiet under reduced motion: drawn at rest, and it takes no spike', () => {
    stubContext();
    stubReducedMotion(true);
    const { container } = render(<NeuralBackdrop quiet />);
    expect(canvasOf(container)).toHaveAttribute('data-state', 'still');
    expect(sendSpike(1)).toBe(false);
  });

  test('a volley puts more on the canvas than the same frames without one', () => {
    const arcsAfter = (spike: boolean) => {
      const calls = stubContext();
      const frames = stubAnimationFrames();
      const { unmount } = render(<NeuralBackdrop />);
      if (spike) sendSpike(1);
      const before = calls.arc;
      act(() => frames.run(16));
      act(() => frames.run(32));
      unmount();
      return calls.arc - before;
    };
    stubReducedMotion(false);
    expect(arcsAfter(true)).toBeGreaterThan(arcsAfter(false));
  });

  test('keeps the latest volleys while off-screen and shows them one at a time once back', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const observer = stubIntersectionObserver();
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    act(() => observer.callback?.([{ isIntersecting: false }]));
    for (let sent = 0; sent < 8; sent++) expect(sendSpike(0)).toBe(true);
    expect(frames.state.queued.size).toBe(0);
    expect(canvas).not.toHaveAttribute('data-volleys');

    act(() => observer.callback?.([{ isIntersecting: true }]));
    act(() => frames.run(1000));
    expect(canvas).toHaveAttribute('data-volleys', '1');
    act(() => frames.run(1016));
    expect(canvas).toHaveAttribute('data-volleys', '1');
    for (let now = 1300; now <= 4000; now += 300) act(() => frames.run(now));
    expect(canvas).toHaveAttribute('data-volleys', '5');
  });

  test('leaves the spike alone under reduced motion, and once unmounted', () => {
    stubContext();
    stubReducedMotion(true);
    const { container, unmount } = render(<NeuralBackdrop />);
    expect(sendSpike(1)).toBe(false);
    expect(canvasOf(container)).not.toHaveAttribute('data-volleys');
    unmount();
    expect(window.dispatchEvent(new CustomEvent(FOOTER_SPIKE_EVENT, { cancelable: true }))).toBe(true);
  });

  test('switching to reduced motion stops the animation and leaves a still frame', () => {
    const calls = stubContext();
    const motion = stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { container } = render(<NeuralBackdrop />);
    const before = calls.clearRect;
    act(() => motion.set(true));
    expect(canvasOf(container)).toHaveAttribute('data-state', 'still');
    expect(frames.state.queued.size).toBe(0);
    expect(calls.clearRect).toBeGreaterThan(before);
  });

  test('unmounting cancels the pending frame', () => {
    stubContext();
    stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const { unmount } = render(<NeuralBackdrop />);
    const [pending] = [...frames.state.queued.keys()];
    unmount();
    expect(frames.state.cancelled).toContain(pending);
  });

  test('unmounting removes every listener and observer', async () => {
    const calls = stubContext();
    const motion = stubReducedMotion(false);
    const frames = stubAnimationFrames();
    const observer = stubIntersectionObserver();
    const { unmount } = render(<NeuralBackdrop />);
    unmount();
    expect(motion.listenerCount()).toBe(0);
    expect(observer.disconnected).toBe(true);
    const drawn = calls.clearRect;
    // Mounted, each of these would schedule a frame or draw.
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('resize'));
      await Promise.resolve();
    });
    expect(frames.state.queued.size).toBe(0);
    expect(calls.clearRect).toBe(drawn);
  });

  test('redraws the still frame on a theme switch, and stops watching the theme once unmounted', async () => {
    const calls = stubContext();
    stubReducedMotion(true);
    const { unmount } = render(<NeuralBackdrop />);
    const switchTheme = () =>
      act(async () => {
        document.documentElement.classList.toggle('dark');
        await Promise.resolve();
      });
    const before = calls.clearRect;
    await switchTheme();
    expect(calls.clearRect).toBeGreaterThan(before);
    unmount();
    const after = calls.clearRect;
    await switchTheme();
    expect(calls.clearRect).toBe(after);
  });

  test('resizes its canvas when the device pixel ratio changes, up to 2', () => {
    const calls = stubContext();
    const media = stubReducedMotion(true);
    setPixelRatio(1);
    const { container } = render(<NeuralBackdrop />);
    const canvas = canvasOf(container);
    expect(canvas.width).toBe(600);
    expect(media.watched()).toContain('(resolution: 1dppx)');
    const transforms = calls.setTransform;
    // Moved to a 3x screen: the media query on 1dppx stops matching.
    setPixelRatio(3);
    act(() => media.change('(resolution: 1dppx)'));
    expect(canvas.width).toBe(1200);
    expect(canvas.height).toBe(800);
    expect(calls.setTransform).toBeGreaterThan(transforms);
    expect(canvas).toHaveAttribute('data-state', 'still');
    expect(media.watched()).toContain('(resolution: 3dppx)');
    expect(media.watched()).not.toContain('(resolution: 1dppx)');
  });
});
