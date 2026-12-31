import { useRef, useState } from 'react';
import clsx from 'clsx';
import { CheckIcon } from '@heroicons/react/20/solid';
import SectionDivider from './section-divider';
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GATE_HEIGHT,
  GATE_RULES,
  GATE_WIDTH,
  LAMP_RADIUS,
  LAMP_X,
  LEVELS,
  STEP_MS,
  circuitInWords,
  depths,
  flip,
  gateKinds,
  junctions,
  lampDelay,
  lampGate,
  newGame,
  nextUnsolved,
  openLevel,
  playAgain,
  signalsFor,
  wires,
  type Gate,
} from '../lib/logic-circuit';
import { radialTicks } from '../lib/page-hero';

const HEADING_ID = 'circuit-puzzle-heading';

const RAY_ANGLES = [-90, -45, 0, 45, 90, 135, 180, 225];

/** Fades a part in its new state over its old one when the signal gets there. */
const ARRIVE = 'motion-safe:animate-signal-in';

const OUTLINED =
  'border-accent-600 bg-white text-accent-800 hover:bg-accent-50 dark:border-accent-400 dark:bg-gray-800 dark:text-accent-200 dark:hover:bg-gray-700';
const FILLED = 'border-accent-700 bg-accent-700 text-white hover:bg-accent-800 dark:border-accent-400';

function stroke(on: boolean): string {
  return on
    ? 'stroke-accent-600 dark:stroke-accent-400 forced-colors:stroke-[Highlight]'
    : 'stroke-gray-400 dark:stroke-gray-500 forced-colors:stroke-[GrayText]';
}

function dotFill(on: boolean): string {
  return on
    ? 'fill-accent-600 dark:fill-accent-400 forced-colors:fill-[Highlight]'
    : 'fill-white dark:fill-gray-800 forced-colors:fill-[Canvas]';
}

function panelFill(on: boolean): string {
  return on
    ? 'fill-accent-100 dark:fill-accent-900 forced-colors:fill-[Canvas]'
    : 'fill-gray-50 dark:fill-gray-900 forced-colors:fill-[Canvas]';
}

/** A gate's box and the dot at its output, which is filled when the gate is on. */
function GateBody({ gate, on }: { gate: Gate; on: boolean }) {
  return (
    <>
      <rect
        x={gate.x - GATE_WIDTH / 2}
        y={gate.y - GATE_HEIGHT / 2}
        width={GATE_WIDTH}
        height={GATE_HEIGHT}
        rx={6}
        strokeWidth={2.5}
        className={clsx(panelFill(on), stroke(on))}
      />
      <circle cx={gate.x + GATE_WIDTH / 2} cy={gate.y} r={4} strokeWidth={2} className={clsx(dotFill(on), stroke(on))} />
    </>
  );
}

/**
 * The Software page's toy: a small logic circuit drawn as traces. The visitor
 * flips the switches, the signal runs through the gates, and the level is
 * solved when the lamp lights. The levels and the logic are in
 * src/lib/logic-circuit.ts.
 *
 * The switches are real buttons laid over the drawing, which is decorative:
 * every flip is announced in a polite live region, and "The circuit in words"
 * says what the drawing shows. A flip redraws only the traces that change,
 * one stage after another, once, all `motion-safe:`; under reduced motion the
 * new state shows at once. Not printed.
 */
export default function CircuitPuzzle() {
  const [game, setGame] = useState(newGame);
  const firstSwitchRef = useRef<HTMLButtonElement>(null);

  const level = LEVELS[game.level];
  const now = signalsFor(level, game.switches);
  const before = signalsFor(level, game.before);
  const depth = depths(level);
  const last = lampGate(level);
  const lit = now[last.id];
  const lampChanged = lit !== before[last.id];
  const lampArrives = { animationDelay: `${lampDelay(level)}ms` };
  const rays = radialTicks(LAMP_X, last.y, LAMP_RADIUS + 3, LAMP_RADIUS + 6, RAY_ANGLES);
  const next = nextUnsolved(game);

  function goOn() {
    setGame(next === null ? playAgain(game) : openLevel(game, next));
    // The button pressed may go away, so focus moves to where the level is played.
    firstSwitchRef.current?.focus();
  }

  return (
    <section aria-labelledby={HEADING_ID} className="print:hidden">
      <SectionDivider />
      <h2 id={HEADING_ID} className="font-display text-xl sm:text-2xl font-bold mb-2">
        Light the lamp
      </h2>
      <p className="max-w-prose text-sm leading-relaxed text-gray-600 sm:text-base dark:text-gray-300">
        Under all that software it is switches and gates. Flip the switches on the left until the signal reaches the lamp.
      </p>

      <div role="group" aria-label="Levels" className="mt-4 flex flex-wrap gap-2">
        {LEVELS.map(({ name }, index) => (
          <button
            key={name}
            type="button"
            aria-label={`Level ${index + 1}${game.solved[index] ? ', solved' : ''}`}
            aria-current={index === game.level ? 'true' : undefined}
            onClick={() => setGame(openLevel(game, index))}
            className={clsx(
              'inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-0.5 rounded-md border px-2 font-display font-bold',
              index === game.level ? FILLED : OUTLINED,
            )}
          >
            {index + 1}
            {game.solved[index] && (
              <CheckIcon
                aria-hidden="true"
                data-part="level-solved"
                className={clsx('size-4', game.justSolved && index === game.level && ARRIVE)}
                style={lampArrives}
              />
            )}
          </button>
        ))}
      </div>

      <div className="mt-4 max-w-2xl rounded-lg border border-gray-200 bg-white p-3 sm:p-5 dark:border-gray-700 dark:bg-gray-800">
        <h3 className="font-display text-base font-bold sm:text-lg">
          Level {game.level + 1}: {level.name}
        </h3>

        <div role="group" aria-label="Switches" className="relative mt-3 aspect-[8/5] w-full">
          <svg
            aria-hidden="true"
            data-part="circuit"
            data-lit={lit ? 'true' : 'false'}
            viewBox={`0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}`}
            fill="none"
            className="pointer-events-none block size-full"
          >
            {wires(level).map(({ id, source, path, delay }) => (
              <g key={`${game.level}-${id}`} strokeWidth={3} strokeLinejoin="round">
                <path d={path} data-part="wire" className={stroke(before[source])} />
                {now[source] !== before[source] && (
                  <path
                    key={game.moves}
                    d={path}
                    pathLength={1}
                    data-part="signal"
                    className={clsx(stroke(now[source]), 'motion-safe:animate-trace-draw')}
                    style={{ animationDelay: `${delay}ms`, animationDuration: `${STEP_MS}ms` }}
                  />
                )}
              </g>
            ))}

            {junctions(level).map(({ source, x, y, delay }) => (
              <g key={`${game.level}-${x}-${y}`} strokeWidth={3}>
                <circle cx={x} cy={y} r={2.5} className={stroke(before[source])} />
                {now[source] !== before[source] && (
                  <circle
                    key={game.moves}
                    cx={x}
                    cy={y}
                    r={2.5}
                    className={clsx(stroke(now[source]), ARRIVE)}
                    style={{ animationDelay: `${delay}ms` }}
                  />
                )}
              </g>
            ))}

            {level.gates.map((gate) => (
              <g key={`${game.level}-${gate.id}`} data-part="gate" data-on={now[gate.id] ? 'true' : 'false'}>
                <GateBody gate={gate} on={before[gate.id]} />
                {now[gate.id] !== before[gate.id] && (
                  <g key={game.moves} className={ARRIVE} style={{ animationDelay: `${depth[gate.id] * STEP_MS}ms` }}>
                    <GateBody gate={gate} on={now[gate.id]} />
                  </g>
                )}
                <text
                  x={gate.x}
                  y={gate.y + 4}
                  textAnchor="middle"
                  className="fill-gray-900 font-display text-[12px] font-bold dark:fill-gray-100 forced-colors:fill-[CanvasText]"
                >
                  {gate.kind}
                </text>
              </g>
            ))}

            <circle
              cx={LAMP_X}
              cy={last.y}
              r={LAMP_RADIUS}
              strokeWidth={2.5}
              className={clsx(dotFill(before[last.id]), stroke(before[last.id]))}
            />
            {(lit || lampChanged) && (
              <g
                key={`lamp-${game.moves}`}
                data-part="lamp"
                className={clsx(lampChanged && ARRIVE)}
                style={lampChanged ? lampArrives : undefined}
              >
                <circle
                  cx={LAMP_X}
                  cy={last.y}
                  r={LAMP_RADIUS}
                  strokeWidth={2.5}
                  className={clsx(dotFill(lit), stroke(lit))}
                />
                {lit && (
                  <path d={rays} strokeWidth={2} strokeLinecap="round" className={stroke(true)} />
                )}
                {lit && lampChanged && (
                  <circle
                    cx={LAMP_X}
                    cy={last.y}
                    r={LAMP_RADIUS + 1}
                    strokeWidth={2}
                    data-part="lamp-ring"
                    className={clsx(
                      stroke(true),
                      'hidden origin-center [transform-box:fill-box] motion-safe:block motion-safe:animate-pad-ring',
                    )}
                    style={lampArrives}
                  />
                )}
              </g>
            )}
            {/* The rays of a lamp going dark stay until the signal gets there, then fade out. */}
            {!lit && lampChanged && (
              <path
                key={`rays-${game.moves}`}
                d={rays}
                strokeWidth={2}
                strokeLinecap="round"
                data-part="lamp-rays-out"
                className={clsx(stroke(true), 'opacity-0', ARRIVE)}
                style={{ ...lampArrives, animationDirection: 'reverse' }}
              />
            )}
          </svg>

          {level.inputs.map(({ id, y }, index) => {
            const on = game.switches[index];
            return (
              <button
                key={id}
                ref={index === 0 ? firstSwitchRef : undefined}
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={`Switch ${id}`}
                onClick={() => setGame(flip(game, index))}
                style={{ top: `${(y / BOARD_HEIGHT) * 100}%` }}
                className={clsx(
                  'absolute left-0 flex h-9 w-11 -translate-y-1/2 cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-md border font-display text-sm font-bold shadow-sm sm:h-10',
                  on ? FILLED : OUTLINED,
                )}
              >
                {id}
                <span aria-hidden="true" className="font-mono">
                  {on ? 1 : 0}
                </span>
              </button>
            );
          })}
        </div>

        <p
          role="status"
          className="mt-3 min-h-12 text-sm font-semibold text-gray-700 sm:min-h-6 sm:text-base dark:text-gray-200"
        >
          {game.note && (
            <span
              key={game.moves}
              className={clsx(lampChanged && ARRIVE)}
              style={lampChanged ? lampArrives : undefined}
            >
              {game.note}
            </span>
          )}
        </p>

        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setGame(openLevel(game, game.level))}
            className={clsx('cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold', OUTLINED)}
          >
            Start over
          </button>
          {game.solved[game.level] && (
            <button
              type="button"
              onClick={goOn}
              className={clsx(
                'cursor-pointer rounded-md border px-3 py-2 text-sm font-semibold',
                FILLED,
                game.justSolved && ARRIVE,
              )}
              style={lampArrives}
            >
              {next === null ? 'Play again from level 1' : 'Next level'}
            </button>
          )}
        </div>

        <ul aria-label="What the gates do" className="mt-4 space-y-1 text-sm text-gray-600 dark:text-gray-300">
          {gateKinds(level).map((kind) => (
            <li key={kind}>
              <strong className="font-display text-gray-900 dark:text-gray-100">{kind}</strong> is {GATE_RULES[kind]}
            </li>
          ))}
        </ul>

        <details className="mt-3 text-sm text-gray-600 dark:text-gray-300">
          <summary className="w-fit cursor-pointer rounded-sm font-semibold text-accent-800 dark:text-accent-200">
            The circuit in words
          </summary>
          <ul aria-label="The circuit in words" className="mt-2 space-y-1">
            {circuitInWords(level, now).map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        </details>
      </div>
    </section>
  );
}
