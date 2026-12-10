import clsx from 'clsx';
import { useState } from 'react';
import { D20_SIDES, describeRoll, rollD20 } from '../lib/about';

type D20DieProps = {
  /** The number on the die's face. */
  value: number;
  /** Full turns to show; each change turns the die (motion-safe only). */
  turns?: number;
  /** Size and any other classes. */
  className?: string;
};

/**
 * The d20's face, decorative (`aria-hidden`). Used by `D20Roller` and by the
 * d20 secret in `SpikeEgg`.
 */
export function D20Die({ value, turns = 0, className }: D20DieProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className={clsx('shrink-0 motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out', className)}
      style={{ transform: `rotate(${turns * 360}deg)` }}
    >
      <polygon
        points="24,3 42,13.5 42,34.5 24,45 6,34.5 6,13.5"
        strokeWidth={2.5}
        strokeLinejoin="round"
        className="fill-accent-50 stroke-accent-600 dark:fill-gray-900 dark:stroke-accent-300"
      />
      <polygon
        points="24,11 36,31 12,31"
        fill="none"
        strokeWidth={1.5}
        strokeLinejoin="round"
        className="stroke-accent-300 dark:stroke-accent-700"
      />
      <text
        x={24}
        y={28}
        textAnchor="middle"
        className="fill-accent-800 font-display text-[11px] font-bold dark:fill-accent-100"
      >
        {value}
      </text>
    </svg>
  );
}

type D20RollerProps = {
  /** Source of numbers in [0, 1); tests pass their own. */
  random?: () => number;
};

/**
 * A die to roll for fun. The die turns a full turn per roll (motion-safe only,
 * so under reduced motion just the number changes) and the result is
 * announced in a polite live region. Each roll puts a new node there, so a
 * result equal to the last one is announced again.
 */
export default function D20Roller({ random = Math.random }: D20RollerProps) {
  const [roll, setRoll] = useState<number | null>(null);
  const [turns, setTurns] = useState(0);
  const critical = roll === D20_SIDES;

  function handleRoll() {
    setRoll(rollD20(random));
    setTurns((count) => count + 1);
  }

  return (
    <div className="mt-6 flex flex-wrap items-center gap-4">
      <button
        type="button"
        onClick={handleRoll}
        className="inline-flex items-center gap-3 rounded-lg border border-accent-600 bg-white px-4 py-2 font-semibold text-accent-800 shadow-sm hover:bg-accent-50 dark:border-accent-400 dark:bg-gray-800 dark:text-accent-200 dark:hover:bg-gray-700"
      >
        <D20Die value={roll ?? D20_SIDES} turns={turns} className="size-10" />
        Roll a d20
      </button>
      <p
        role="status"
        className={clsx(
          'min-h-6 text-sm font-semibold sm:text-base',
          critical ? 'text-accent-800 dark:text-accent-200' : 'text-gray-700 dark:text-gray-300',
        )}
      >
        {roll !== null && <span key={turns}>{describeRoll(roll)}</span>}
      </p>
    </div>
  );
}
