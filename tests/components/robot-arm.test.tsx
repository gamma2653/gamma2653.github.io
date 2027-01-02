import { afterEach, beforeEach, describe, expect, test } from '@rstest/core';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import RobotArm from '../../src/components/robot-arm';
import {
  BIG_STEP,
  FLOOR_Y,
  GRIPPED_NOTE,
  MISSED_NOTE,
  OUT_OF_REACH_NOTE,
  PART_HALF,
  PART_SPOTS,
  REST_TIP,
  STEP,
  placedNote,
  trayParts,
} from '../../src/lib/robot-arm';

const originalMatchMedia = window.matchMedia;
const originalRequest = window.requestAnimationFrame;
const originalCancel = window.cancelAnimationFrame;
let time = 0;
let frames = new Map<number, FrameRequestCallback>();
let lastFrame = 0;

const PART = { x: PART_SPOTS[0], y: FLOOR_Y - PART_HALF };
const TRAY_SPOT = { x: 266, y: 150 };
const REST = `${REST_TIP.x} ${REST_TIP.y}`;

function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

/** Animation frames that run only when the test says so. */
function stubFrames() {
  window.requestAnimationFrame = ((callback: FrameRequestCallback) => {
    lastFrame += 1;
    frames.set(lastFrame, callback);
    return lastFrame;
  }) as typeof window.requestAnimationFrame;
  window.cancelAnimationFrame = ((id: number) => {
    frames.delete(id);
  }) as typeof window.cancelAnimationFrame;
}

function runFrames(ms: number) {
  act(() => {
    time += ms;
    const due = [...frames.values()];
    frames.clear();
    for (const callback of due) callback(time);
  });
}

beforeEach(() => {
  time = 1000;
  frames = new Map();
  lastFrame = 0;
  setReducedMotion(true);
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  window.requestAnimationFrame = originalRequest;
  window.cancelAnimationFrame = originalCancel;
});

function renderArm() {
  const view = render(<RobotArm now={() => time} />);
  const bench = within(screen.getByRole('region', { name: 'Workbench' }));
  const app = bench.getByRole('application', { name: 'Robot arm' });
  const art = view.container.querySelector('svg[data-part="workcell"]') as SVGSVGElement;
  // jsdom lays nothing out: draw it 320 by 200 at the top left, so client and view-box points match.
  art.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 320, bottom: 200, width: 320, height: 200, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
  const clickAt = (point: { x: number; y: number }) => fireEvent.click(app, { clientX: point.x, clientY: point.y });
  const part = (name: string) => view.container.querySelector(`[data-part="${name}"]`) as Element;
  return { ...view, bench, app, art, clickAt, part, status: bench.getByRole('status') };
}

describe('RobotArm', () => {
  test('is a named region with a described, focusable arm, its controls and an empty status line; not printed', () => {
    const { bench, app, art, status } = renderArm();
    expect(screen.getByRole('region', { name: 'Workbench' })).toHaveClass('print:hidden');
    expect(app).toHaveAttribute('tabindex', '0');
    expect(app).toHaveAccessibleDescription(/arrow keys/);
    expect(art).toHaveAttribute('aria-hidden', 'true');
    for (const name of ['Move left', 'Move up', 'Move down', 'Move right', 'Grip']) {
      expect(bench.getByRole('button', { name })).toBeInTheDocument();
    }
    expect(status).toBeEmptyDOMElement();
    expect(bench.getByText(/In the tray:/)).toHaveTextContent('In the tray: 0');
  });

  test('rests at its starting pose and asks for no frame until it is used', () => {
    stubFrames();
    setReducedMotion(false);
    const { art } = renderArm();
    expect(art).toHaveAttribute('data-state', 'still');
    expect(art).toHaveAttribute('data-tip', REST);
    expect(frames.size).toBe(0);
  });

  test('a click on the part picks it up, and a click on the tray drops it in and counts it', () => {
    const { art, bench, clickAt, part, status } = renderArm();
    clickAt(PART);
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(art).toHaveAttribute('data-tip', `${PART.x} ${PART.y}`);
    expect(status).toHaveTextContent(GRIPPED_NOTE);
    expect(bench.getByRole('button', { name: 'Release' })).toBeInTheDocument();

    clickAt(TRAY_SPOT);
    expect(status).toHaveTextContent(placedNote(1));
    expect(art).toHaveAttribute('data-holding', 'false');
    expect(part('tray')).toHaveAttribute('data-count', '1');
    expect(part('placed')).toHaveTextContent('1');
    expect((part('part') as SVGGElement).style.transform).toBe(`translate(${PART_SPOTS[1]}px, ${PART.y}px)`);
  });

  test('a part let go over the tray falls into the pile from the hand, under motion-safe only', () => {
    const { clickAt, container, part } = renderArm();
    clickAt(PART);
    clickAt(TRAY_SPOT);
    const newest = part('newest') as SVGGElement;
    expect(newest).toHaveClass('motion-safe:animate-part-drop');
    expect(newest).not.toHaveClass('animate-part-drop');
    const [slot] = trayParts(1);
    expect(Number.parseFloat(newest.style.getPropertyValue('--drop-x'))).toBeCloseTo(TRAY_SPOT.x - slot.x, 1);
    expect(Number.parseFloat(newest.style.getPropertyValue('--drop-y'))).toBeCloseTo(TRAY_SPOT.y - slot.y, 1);

    // Only the newest one falls; the one before it stays where it lies.
    clickAt({ x: PART_SPOTS[1], y: PART.y });
    clickAt(TRAY_SPOT);
    expect(part('tray')).toHaveAttribute('data-count', '2');
    expect(container.querySelectorAll('[data-part="newest"]')).toHaveLength(1);
  });

  test('a click out of reach stretches toward it, marks it and says so', () => {
    const { clickAt, part, status } = renderArm();
    clickAt({ x: 12, y: 12 });
    expect(status).toHaveTextContent(OUT_OF_REACH_NOTE);
    expect(part('target')).toHaveAttribute('data-reached', 'false');
    // A point it does reach needs no marker once it is there.
    clickAt({ x: 200, y: 120 });
    expect(part('target')).toBeNull();
  });

  test('steers with the arrow keys (Shift for longer steps) and grips with Space', () => {
    const { app, art, status } = renderArm();
    expect(fireEvent.keyDown(app, { key: 'ArrowRight' })).toBe(false);
    expect(art).toHaveAttribute('data-tip', `${REST_TIP.x + STEP} ${REST_TIP.y}`);
    expect(fireEvent.keyDown(app, { key: 'ArrowUp', shiftKey: true })).toBe(false);
    expect(art).toHaveAttribute('data-tip', `${REST_TIP.x + STEP} ${REST_TIP.y - BIG_STEP}`);
    expect(fireEvent.keyDown(app, { key: ' ' })).toBe(false);
    expect(status).toHaveTextContent(MISSED_NOTE);

    // Keys it does not use, and keys with Ctrl, are left to the browser.
    expect(fireEvent.keyDown(app, { key: 'ArrowLeft', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(app, { key: 'x' })).toBe(true);
    expect(art).toHaveAttribute('data-tip', `${REST_TIP.x + STEP} ${REST_TIP.y - BIG_STEP}`);
  });

  test('the keys it uses never reach the site-wide shortcuts', () => {
    const { app } = renderArm();
    const seen: string[] = [];
    const listener = (event: KeyboardEvent) => seen.push(event.key);
    window.addEventListener('keydown', listener);
    try {
      fireEvent.keyDown(app, { key: 'ArrowLeft' });
      fireEvent.keyDown(app, { key: 'Enter' });
      fireEvent.keyDown(app, { key: 'g' });
    } finally {
      window.removeEventListener('keydown', listener);
    }
    expect(seen).toEqual(['g']);
  });

  test('the buttons under it move it a step and work the gripper', () => {
    const { art, bench, status } = renderArm();
    fireEvent.click(bench.getByRole('button', { name: 'Move left' }));
    expect(art).toHaveAttribute('data-tip', `${REST_TIP.x - STEP} ${REST_TIP.y}`);
    fireEvent.click(bench.getByRole('button', { name: 'Move down' }));
    expect(art).toHaveAttribute('data-tip', `${REST_TIP.x - STEP} ${REST_TIP.y + STEP}`);
    fireEvent.click(bench.getByRole('button', { name: 'Grip' }));
    expect(status).toHaveTextContent(MISSED_NOTE);
  });

  test('a finger dragging across it is left to scroll the page; a mouse held down steers', () => {
    const { app, art } = renderArm();
    expect(app.style.touchAction).toBe('');
    expect(app).not.toHaveClass('touch-none');
    fireEvent.pointerMove(app, { pointerType: 'touch', buttons: 1, clientX: 200, clientY: 120 });
    expect(art).toHaveAttribute('data-tip', REST);
    fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 0, clientX: 200, clientY: 120 });
    expect(art).toHaveAttribute('data-tip', REST);
    fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 1, clientX: 200, clientY: 120 });
    expect(art).toHaveAttribute('data-tip', '200 120');
  });

  test('the part can be dragged to the tray: pressing on it picks it up, letting go drops it in', () => {
    const { app, art, part, status } = renderArm();
    fireEvent.pointerDown(app, { pointerType: 'mouse', button: 0, buttons: 1, clientX: PART.x, clientY: PART.y });
    expect(art).toHaveAttribute('data-holding', 'true');
    fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 1, clientX: TRAY_SPOT.x, clientY: TRAY_SPOT.y });
    expect(art).toHaveAttribute('data-tip', `${TRAY_SPOT.x} ${TRAY_SPOT.y}`);
    expect(part('tray')).toHaveAttribute('data-count', '0');
    fireEvent.click(app, { clientX: TRAY_SPOT.x, clientY: TRAY_SPOT.y });
    expect(part('tray')).toHaveAttribute('data-count', '1');
    expect(status).toHaveTextContent(placedNote(1));
  });

  test('a plain press and click on the part picks it up once and keeps saying so', () => {
    const { app, art, clickAt, status } = renderArm();
    fireEvent.pointerDown(app, { pointerType: 'mouse', button: 0, buttons: 1, clientX: PART.x, clientY: PART.y });
    fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 1, clientX: PART.x + 1, clientY: PART.y });
    clickAt(PART);
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(art).toHaveAttribute('data-tip', `${PART.x} ${PART.y}`);
    expect(status).toHaveTextContent(GRIPPED_NOTE);
  });

  test('a finger going down on the part does nothing until it is a tap', () => {
    const { app, art } = renderArm();
    fireEvent.pointerDown(app, { pointerType: 'touch', button: 0, buttons: 1, clientX: PART.x, clientY: PART.y });
    expect(art).toHaveAttribute('data-tip', REST);
    expect(art).toHaveAttribute('data-holding', 'false');
  });

  test('with motion, a quick drag from the part to the tray still picks it up first', () => {
    stubFrames();
    setReducedMotion(false);
    const { app, art, part } = renderArm();
    fireEvent.pointerDown(app, { pointerType: 'mouse', button: 0, buttons: 1, clientX: PART.x, clientY: PART.y });
    fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 1, clientX: TRAY_SPOT.x, clientY: TRAY_SPOT.y });
    fireEvent.click(app, { clientX: TRAY_SPOT.x, clientY: TRAY_SPOT.y });
    runFrames(1000);
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(art).toHaveAttribute('data-tip', `${PART.x} ${PART.y}`);
    expect(art).toHaveAttribute('data-state', 'moving');
    runFrames(1000);
    expect(art).toHaveAttribute('data-holding', 'false');
    expect(art).toHaveAttribute('data-state', 'still');
    expect(part('tray')).toHaveAttribute('data-count', '1');
    expect(frames.size).toBe(0);
  });

  test('a click on the tray while the arm is on its way to the part waits for the part', () => {
    stubFrames();
    setReducedMotion(false);
    const { clickAt, part } = renderArm();
    clickAt(PART);
    runFrames(100);
    clickAt(TRAY_SPOT);
    runFrames(1000);
    runFrames(1000);
    expect(part('tray')).toHaveAttribute('data-count', '1');
    expect(frames.size).toBe(0);
  });

  test('a part let go over the table falls, under motion-safe only', () => {
    const { bench, clickAt, part } = renderArm();
    clickAt(PART);
    expect(part('part')).not.toHaveClass('motion-safe:transition-transform');
    fireEvent.click(bench.getByRole('button', { name: 'Release' }));
    const loose = part('part');
    expect(loose).toHaveClass('motion-safe:transition-transform');
    expect(loose).not.toHaveClass('transition-transform');
    expect((loose as SVGGElement).style.transform).toBe(`translate(${PART.x}px, ${PART.y}px)`);
  });

  test('with motion it swings there over frames, grips on arrival, then stops asking for frames', () => {
    stubFrames();
    setReducedMotion(false);
    const { art, clickAt, status } = renderArm();
    clickAt(PART);
    expect(art).toHaveAttribute('data-state', 'moving');
    expect(art).toHaveAttribute('data-holding', 'false');
    // It will grip by itself, so nothing tells the visitor to.
    expect(status).toBeEmptyDOMElement();

    runFrames(300);
    expect(art).toHaveAttribute('data-state', 'moving');
    expect(art.getAttribute('data-tip')).not.toBe(REST);
    expect(art.getAttribute('data-tip')).not.toBe(`${PART.x} ${PART.y}`);

    runFrames(1000);
    expect(art).toHaveAttribute('data-state', 'still');
    expect(art).toHaveAttribute('data-tip', `${PART.x} ${PART.y}`);
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(status).toHaveTextContent(GRIPPED_NOTE);
    expect(frames.size).toBe(0);
  });

  test('under reduced motion it is there at once and never asks for a frame', () => {
    stubFrames();
    setReducedMotion(true);
    const { art, clickAt } = renderArm();
    clickAt(PART);
    expect(art).toHaveAttribute('data-state', 'still');
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(frames.size).toBe(0);
  });

  test('keeps up with a drag: each new point carries the motion on instead of starting it over', () => {
    stubFrames();
    setReducedMotion(false);
    const { app, art } = renderArm();
    for (let move = 0; move < 10; move++) {
      fireEvent.pointerMove(app, { pointerType: 'mouse', buttons: 1, clientX: 200 + move * 8, clientY: 104 });
      runFrames(16);
    }
    expect(art).toHaveAttribute('data-state', 'moving');
    expect(Number((art.getAttribute('data-tip') ?? '').split(' ')[0])).toBeGreaterThan(220);

    for (let frame = 0; frame < 60; frame++) runFrames(16);
    expect(art).toHaveAttribute('data-state', 'still');
    expect(art).toHaveAttribute('data-tip', '272 104');
    expect(frames.size).toBe(0);
  });

  test('steering on after asking for a grip does not lose the grip', () => {
    stubFrames();
    setReducedMotion(false);
    const { app, art, clickAt } = renderArm();
    clickAt(PART);
    fireEvent.keyDown(app, { key: ' ' });
    expect(art).toHaveAttribute('data-holding', 'false');
    fireEvent.keyDown(app, { key: 'ArrowUp', shiftKey: true });
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(art).toHaveAttribute('data-state', 'moving');
  });

  test('gripping during a move waits for the arm to arrive, then grips once', () => {
    stubFrames();
    setReducedMotion(false);
    const { art, bench, clickAt, status } = renderArm();
    clickAt(PART);
    fireEvent.click(bench.getByRole('button', { name: 'Grip' }));
    expect(art).toHaveAttribute('data-state', 'moving');
    expect(art).toHaveAttribute('data-holding', 'false');
    expect(art).toHaveAttribute('data-tip', REST);
    runFrames(1000);
    expect(art).toHaveAttribute('data-state', 'still');
    expect(art).toHaveAttribute('data-tip', `${PART.x} ${PART.y}`);
    expect(art).toHaveAttribute('data-holding', 'true');
    expect(status).toHaveTextContent(GRIPPED_NOTE);
    expect(frames.size).toBe(0);
  });

  test('stops its frames when it leaves the page', () => {
    stubFrames();
    setReducedMotion(false);
    const { clickAt, unmount } = renderArm();
    clickAt(PART);
    expect(frames.size).toBe(1);
    unmount();
    expect(frames.size).toBe(0);
  });
});
