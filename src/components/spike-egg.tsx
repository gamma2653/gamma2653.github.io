import { useEffect, useState } from 'react';
import { XMarkIcon } from '@heroicons/react/20/solid';
import {
  SECRET_SEQUENCE,
  TOAST_MS,
  createSequenceMatcher,
  isTypingTarget,
} from '../lib/easter-egg';

/**
 * The easter egg: typing the secret sequence outside a field fires an
 * "action potential" toast. The status region is always rendered, so screen
 * readers announce the toast when it appears.
 */
export default function SpikeEgg() {
  const [spikes, setSpikes] = useState(0);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const matches = createSequenceMatcher(SECRET_SEQUENCE);
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setShown(false);
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
      if (matches(event.key)) {
        setSpikes((count) => count + 1);
        setShown(true);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Each new spike restarts the timer.
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(false), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [shown, spikes]);

  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6 print:hidden"
    >
      {shown && (
        <div
          key={spikes}
          className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border border-accent-400 dark:border-accent-500 bg-white dark:bg-gray-800 p-4 shadow-lg shadow-accent-900/10 motion-safe:animate-toast-in"
        >
          <svg viewBox="0 0 64 32" className="mt-1 h-8 w-16 shrink-0 text-accent-600 dark:text-accent-400" aria-hidden="true">
            <path
              d="M0 26 H18 C22 26 22 22 25 22 L29 3 L34 30 C36 28 38 26 42 26 H64"
              pathLength={1}
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="motion-safe:animate-[trace-draw_700ms_ease-out_both]"
            />
          </svg>
          <p className="text-sm text-gray-700 dark:text-gray-200">
            <strong className="block font-display text-base text-gray-900 dark:text-gray-100">
              {spikes > 1 ? `Spike #${spikes}: that's a burst!` : 'Action potential!'}
            </strong>
            You fired a spike. Cells that fire together wire together.
          </p>
          <button
            type="button"
            onClick={() => setShown(false)}
            aria-label="Dismiss"
            className="-m-1 shrink-0 rounded-md p-1 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-gray-100"
          >
            <XMarkIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
