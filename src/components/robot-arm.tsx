import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import clsx from 'clsx';
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon } from '@heroicons/react/20/solid';
import { prefersReducedMotion } from '../lib/motion';
import {
  ARM_HEIGHT,
  ARM_WIDTH,
  BIG_STEP,
  FLOOR_PATH,
  NUT_PATH,
  PEDESTAL_PATH,
  REACH_PATH,
  STEP,
  TRAY_PATH,
  aim,
  blendPose,
  forward,
  gripperPath,
  linkPath,
  moveMs,
  nudge,
  settle,
  startWorkcell,
  toViewBox,
  toggleGrip,
  trayParts,
  type Pose,
  type Workcell,
  type XY,
} from '../lib/robot-arm';

type RobotArmProps = {
  /** Timestamps in milliseconds; tests pass their own clock. */
  now?: () => number;
};

/** What happens when a move ends: after a click or tap, the part there is picked up or dropped. */
type Pending = 'settle' | null;

const clock = () => performance.now();

const LINE = { stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** The pale fill of closed shapes, as in the header motif; Canvas in forced colours. */
const PANEL = 'fill-accent-100 dark:fill-accent-900 forced-colors:fill-[Canvas]';
const DOT = 'fill-accent-500 dark:fill-accent-300';
const STRONG = 'text-accent-700 dark:text-accent-300';
const GUIDE = 'stroke-gray-300 dark:stroke-gray-600';

const padButton =
  'cursor-pointer rounded-lg border border-gray-300 bg-white p-2 text-gray-700 shadow-sm hover:border-accent-500 hover:text-accent-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-accent-400 dark:hover:text-accent-200';
const gripButton =
  'cursor-pointer rounded-lg border border-accent-600 bg-white px-3 py-1.5 text-sm font-semibold text-accent-800 shadow-sm hover:bg-accent-50 dark:border-accent-400 dark:bg-gray-800 dark:text-accent-200 dark:hover:bg-gray-700';

const NUDGES = [
  { label: 'Move left', Icon: ArrowLeftIcon, dx: -1, dy: 0 },
  { label: 'Move up', Icon: ArrowUpIcon, dx: 0, dy: -1 },
  { label: 'Move down', Icon: ArrowDownIcon, dx: 0, dy: 1 },
  { label: 'Move right', Icon: ArrowRightIcon, dx: 1, dy: 0 },
] as const;

const KEY_MOVES: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function Nut() {
  return (
    <>
      <path d={NUT_PATH} {...LINE} strokeWidth={2} className={PANEL} />
      <circle r={2} stroke="currentColor" strokeWidth={1.5} />
    </>
  );
}

function Joint({ at, r }: { at: XY; r: number }) {
  return (
    <>
      <circle cx={at.x} cy={at.y} r={r} stroke="currentColor" strokeWidth={2.5} className={PANEL} />
      <circle cx={at.x} cy={at.y} r={Math.min(2.5, r / 2)} className={DOT} />
    </>
  );
}

/**
 * The Robotics page's workbench: a line-art robot arm the visitor drives to
 * pick up a part and drop it in the tray (geometry and rules in
 * src/lib/robot-arm.ts). A click or tap sends the gripper there and picks up
 * or drops the part on arrival; a mouse or pen can drag it; the arrow keys
 * (Shift for longer steps) and the buttons under it steer it, and Space,
 * Enter or Grip / Release work the gripper. Each part placed is counted in a
 * live status line.
 *
 * A move eases there over animation frames and stops when it arrives, so
 * nothing runs until the visitor acts and the arm rests where it was sent.
 * Under reduced motion every move happens at once. A finger dragging across
 * it scrolls the page: only a tap aims. Hidden in print.
 */
export default function RobotArm({ now = clock }: RobotArmProps) {
  const [cell, setCell] = useState<Workcell>(startWorkcell);
  const [shown, setShown] = useState<Pose>(() => cell.pose);
  const [moving, setMoving] = useState(false);
  const cellRef = useRef(cell);
  const shownRef = useRef(shown);
  const frameRef = useRef(0);
  const pendingRef = useRef<Pending>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const headingId = useId();
  const helpId = useId();

  useEffect(() => {
    const frames = frameRef;
    return () => {
      if (frames.current !== 0) window.cancelAnimationFrame(frames.current);
      frames.current = 0;
    };
  }, []);

  function commit(next: Workcell) {
    cellRef.current = next;
    setCell(next);
  }

  function draw(pose: Pose) {
    shownRef.current = pose;
    setShown(pose);
  }

  function stop() {
    if (frameRef.current !== 0) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    setMoving(false);
  }

  function arrive() {
    stop();
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending === 'settle') commit(settle(cellRef.current));
  }

  function moveTo(next: Workcell, pending: Pending) {
    commit(next);
    pendingRef.current = pending;
    if (frameRef.current !== 0) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    const from = shownRef.current;
    const to = next.pose;
    const ms = moveMs(from, to);
    if (ms === 0 || prefersReducedMotion() || typeof window.requestAnimationFrame !== 'function') {
      draw(to);
      arrive();
      return;
    }
    const start = now();
    setMoving(true);
    const step = () => {
      const progress = (now() - start) / ms;
      if (progress >= 1) {
        frameRef.current = 0;
        draw(to);
        arrive();
        return;
      }
      draw(blendPose(from, to, progress));
      frameRef.current = window.requestAnimationFrame(step);
    };
    frameRef.current = window.requestAnimationFrame(step);
  }

  function aimAtPointer(event: MouseEvent<HTMLDivElement>, pending: Pending) {
    const box = svgRef.current?.getBoundingClientRect();
    const point = box ? toViewBox(event.clientX, event.clientY, box) : null;
    if (point) moveTo(aim(cellRef.current, point, 'pointer'), pending);
  }

  // A finger dragging across the workbench is left to scroll the page: only a mouse or pen held down steers.
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'touch' || (event.buttons & 1) === 0) return;
    aimAtPointer(event, null);
  }

  function nudgeBy(dx: number, dy: number) {
    moveTo(nudge(cellRef.current, dx, dy), null);
  }

  // Gripping during a move finishes the move first, so the hand closes where it was going.
  function gripOrRelease() {
    if (frameRef.current !== 0) {
      stop();
      draw(cellRef.current.pose);
    }
    pendingRef.current = null;
    commit(toggleGrip(cellRef.current));
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const move = KEY_MOVES[event.key];
    if (move) {
      const step = event.shiftKey ? BIG_STEP : STEP;
      nudgeBy(move[0] * step, move[1] * step);
    } else if (event.key === ' ' || event.key === 'Enter') {
      if (!event.repeat) gripOrRelease();
    } else {
      return;
    }
    event.preventDefault();
    // Handled here, so the site-wide keys (the Konami code is made of arrows) never see it.
    event.stopPropagation();
  }

  const arm = forward(shown);
  const { tip } = arm;
  const partSpot = cell.holding ? tip : cell.part;
  const target = cell.target;

  return (
    <section aria-labelledby={headingId} data-part="workbench" className="print:hidden">
      <h2 id={headingId} className="font-display text-xl sm:text-2xl font-bold mb-4 sm:mb-6">
        Workbench
      </h2>
      <p id={helpId} className="max-w-prose text-sm sm:text-base text-gray-600 dark:text-gray-400">
        Pick up the part and drop it in the tray. Click or tap where the gripper should go; the dashed arc is as far
        as the arm reaches. With a keyboard, focus the arm and steer with the arrow keys (Shift for longer steps),
        then press Space or Enter to grip and release.
      </p>
      <div className="mt-4 max-w-xl">
        <div
          role="application"
          tabIndex={0}
          aria-label="Robot arm"
          aria-describedby={helpId}
          aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Space Enter"
          onKeyDown={onKeyDown}
          onClick={(event) => aimAtPointer(event, 'settle')}
          onPointerMove={onPointerMove}
          className="cursor-crosshair select-none rounded-xl border border-gray-200 bg-white shadow-sm hover:border-accent-400 dark:border-gray-700 dark:bg-gray-800"
        >
          <svg
            ref={svgRef}
            aria-hidden="true"
            data-part="workcell"
            data-state={moving ? 'moving' : 'still'}
            data-tip={`${Math.round(tip.x)} ${Math.round(tip.y)}`}
            data-holding={cell.holding ? 'true' : 'false'}
            viewBox={`0 0 ${ARM_WIDTH} ${ARM_HEIGHT}`}
            width={ARM_WIDTH}
            height={ARM_HEIGHT}
            fill="none"
            className="block h-auto w-full text-accent-600 dark:text-accent-400 forced-colors:text-[CanvasText]"
          >
            <path data-part="reach" d={REACH_PATH} strokeWidth={1.5} strokeDasharray="3 5" className={GUIDE} />
            <path d={FLOOR_PATH} strokeWidth={2} strokeLinecap="round" className={GUIDE} />
            <g data-part="tray" data-count={cell.placed} className={STRONG}>
              <path d={TRAY_PATH} {...LINE} strokeWidth={2.5} className={PANEL} />
              {trayParts(cell.placed).map((spot) => (
                <g key={spot.x} transform={`translate(${spot.x} ${spot.y})`}>
                  <Nut />
                </g>
              ))}
            </g>
            <path d={PEDESTAL_PATH} {...LINE} strokeWidth={2.5} className={PANEL} />
            <path data-part="links" d={linkPath(arm)} {...LINE} strokeWidth={9} />
            <path
              d={linkPath(arm)}
              {...LINE}
              strokeWidth={4}
              className="stroke-accent-100 dark:stroke-accent-900 forced-colors:stroke-[Canvas]"
            />
            {/* One element per part, so a part let go over the table falls from the hand (motion-safe). */}
            <g
              key={`part-${cell.placed}`}
              data-part="part"
              data-held={cell.holding ? 'true' : 'false'}
              style={{ transform: `translate(${partSpot.x}px, ${partSpot.y}px)` }}
              className={clsx(
                STRONG,
                !cell.holding && 'motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-in',
              )}
            >
              <Nut />
            </g>
            <path data-part="gripper" d={gripperPath(tip, cell.holding)} {...LINE} strokeWidth={2.5} />
            <Joint at={arm.shoulder} r={8} />
            <Joint at={arm.elbow} r={6} />
            <Joint at={arm.wrist} r={4.5} />
            {target && (
              <g
                data-part="target"
                data-reached={cell.reached ? 'true' : 'false'}
                stroke="currentColor"
                strokeWidth={1.5}
                className="text-gray-500 dark:text-gray-400"
              >
                <circle cx={target.x} cy={target.y} r={5} strokeDasharray="2 2" />
                {!cell.reached && (
                  <path d={`M${cell.tip.x} ${cell.tip.y} L${target.x} ${target.y}`} strokeDasharray="3 3" />
                )}
              </g>
            )}
          </svg>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {NUDGES.map(({ label, Icon, dx, dy }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              onClick={() => nudgeBy(dx * STEP, dy * STEP)}
              className={padButton}
            >
              <Icon aria-hidden="true" className="size-5" />
            </button>
          ))}
          <button type="button" onClick={gripOrRelease} className={gripButton}>
            {cell.holding ? 'Release' : 'Grip'}
          </button>
          <p className="text-sm tabular-nums text-gray-600 dark:text-gray-300">
            In the tray: <span data-part="placed">{cell.placed}</span>
          </p>
        </div>
        {/* A row of its own, reserved while empty, so a message never moves the controls. */}
        <p role="status" className="mt-2 min-h-5 text-sm text-gray-600 dark:text-gray-300">
          {cell.note !== '' && <span key={cell.said}>{cell.note}</span>}
        </p>
      </div>
    </section>
  );
}
