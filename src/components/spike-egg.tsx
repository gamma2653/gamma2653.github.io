import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { XMarkIcon } from '@heroicons/react/20/solid';
import { describeRoll, rollD20 } from '../lib/about';
import {
  CASCADE_MS,
  TOAST_MS,
  createSecretWatcher,
  isInDialog,
  isTypingTarget,
  sendCascadeVolleys,
  type SecretId,
} from '../lib/easter-egg';
import { MAIN_CONTENT_ID } from '../lib/main-content';
import { D20Die } from './d20-roller';

type SpikeEggProps = {
  /** Source of numbers in [0, 1) for the d20 secret; tests pass their own. */
  random?: () => number;
};

type Fired = {
  secret: SecretId;
  /** Counts every secret fired, so each one remounts (and re-announces) the toast. */
  seq: number;
  /** How many times this secret has fired. */
  count: number;
  /** The roll, for the d20 secret. */
  roll: number;
  /** For the cascade: a network on the page (the home hero's) took its volleys. */
  reached: boolean;
};

// The cascade's spokes, radiating from the centre of a 200x200 view box.
const SPOKE_COUNT = 12;
const round = (value: number) => Math.round(value * 10) / 10;
const SPOKES = Array.from({ length: SPOKE_COUNT }, (_, index) => {
  const angle = (index / SPOKE_COUNT) * 2 * Math.PI;
  return {
    x1: round(100 + 18 * Math.cos(angle)),
    y1: round(100 + 18 * Math.sin(angle)),
    x2: round(100 + 96 * Math.cos(angle)),
    y2: round(100 + 96 * Math.sin(angle)),
  };
});

const iconClass = 'mt-1 shrink-0 text-accent-600 dark:text-accent-400';

function toastFor({ secret, count, roll, reached }: Fired): { icon: ReactNode; title: string; body: string } {
  if (secret === 'cascade') {
    return {
      icon: (
        <svg viewBox="0 0 32 32" className={`${iconClass} h-8 w-8`} aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.5" />
          <path
            d="M16 3v6M16 23v6M3 16h6M23 16h6M6.8 6.8l4.2 4.2M21 21l4.2 4.2M6.8 25.2l4.2-4.2M21 11l4.2-4.2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="16" cy="16" r="3.5" fill="currentColor" />
        </svg>
      ),
      title: count > 1 ? `Cascade #${count}!` : 'Cascade!',
      body: reached
        ? 'Up, up, down, down, left, right, left, right, B, A: every neuron fired at once, and the network behind the hero caught the wave.'
        : 'Up, up, down, down, left, right, left, right, B, A: every neuron fired at once.',
    };
  }
  if (secret === 'd20') {
    return {
      icon: (
        <span className="mt-1 inline-block shrink-0 motion-safe:animate-die-roll">
          <D20Die value={roll} className="size-8" />
        </span>
      ),
      title: describeRoll(roll),
      body: 'Rolled straight from the keyboard. There is a die to click on the About page, too.',
    };
  }
  return {
    icon: (
      <svg viewBox="0 0 64 32" className={`${iconClass} h-8 w-16`} aria-hidden="true">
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
    ),
    title: count > 1 ? `Spike #${count}: that's a burst!` : 'Action potential!',
    body: 'You fired a spike. Cells that fire together wire together.',
  };
}

/**
 * The easter eggs: typing a secret outside a field or dialog shows a toast. `spike` fires
 * an "action potential", the Konami code sets off a cascade (a teal burst over
 * the page, drawn only under motion-safe, plus volleys into the home hero's
 * network) and `d20` rolls a die. The status region is always rendered, so
 * screen readers announce each toast. Closing the toast while it holds focus
 * gives focus back to where the visitor was when the secret fired, else to
 * `<main>`.
 */
export default function SpikeEgg({ random = Math.random }: SpikeEggProps) {
  const [fired, setFired] = useState<Fired | null>(null);
  const [shown, setShown] = useState(false);
  const [cascade, setCascade] = useState<number | null>(null);
  const counts = useRef<Record<SecretId, number>>({ spike: 0, cascade: 0, d20: 0 });
  const seq = useRef(0);
  const randomRef = useRef(random);
  const toastRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef<HTMLButtonElement>(null);
  /** What had focus when the last secret fired: where focus goes back to. */
  const returnTo = useRef<HTMLElement | null>(null);
  /** A secret fired while focus was in the toast: the new toast's Dismiss takes it. */
  const refocusDismiss = useRef(false);

  useEffect(() => {
    randomRef.current = random;
  }, [random]);

  /**
   * Hides the toast. If focus is inside it (a keyboard user on Dismiss), it
   * goes back to where it was when the secret fired, or to <main> when that
   * is gone, instead of falling to <body> with the unmounted button.
   */
  const close = useCallback(() => {
    const toast = toastRef.current;
    if (toast && toast.contains(document.activeElement)) {
      const back = returnTo.current;
      if (back && back.isConnected && !toast.contains(back)) back.focus();
      if (toast.contains(document.activeElement)) {
        document.getElementById(MAIN_CONTENT_ID)?.focus({ preventScroll: true });
      }
    }
    setShown(false);
  }, []);

  useEffect(() => {
    const watch = createSecretWatcher();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        close();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      // A dialog makes the page under it inert, so a toast fired from inside one could not be reached.
      if (isTypingTarget(event.target) || isInDialog(event.target)) return;
      const secret = watch(event.key);
      if (secret === null) return;
      const active = document.activeElement;
      if (toastRef.current?.contains(active)) {
        // The toast remounts for the new secret; keep focus on its Dismiss and the old place to go back to.
        refocusDismiss.current = true;
      } else {
        returnTo.current = active instanceof HTMLElement && active !== document.body ? active : null;
      }
      counts.current[secret] += 1;
      seq.current += 1;
      setFired({
        secret,
        seq: seq.current,
        count: counts.current[secret],
        roll: secret === 'd20' ? rollD20(randomRef.current) : 0,
        reached: secret === 'cascade' && sendCascadeVolleys() > 0,
      });
      setShown(true);
      if (secret === 'cascade') setCascade(seq.current);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close]);

  useEffect(() => {
    if (!refocusDismiss.current) return;
    refocusDismiss.current = false;
    dismissRef.current?.focus();
  }, [fired]);

  // Each new secret restarts the timer.
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(close, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [shown, fired, close]);

  // The cascade plays once, then leaves the page.
  useEffect(() => {
    if (cascade === null) return;
    const timer = window.setTimeout(() => setCascade(null), CASCADE_MS);
    return () => window.clearTimeout(timer);
  }, [cascade]);

  const toast = shown && fired ? toastFor(fired) : null;

  return (
    <>
      {cascade !== null && (
        <div
          key={cascade}
          data-part="cascade"
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 hidden items-center justify-center motion-safe:flex print:hidden forced-colors:hidden"
        >
          <svg
            viewBox="0 0 200 200"
            className="size-[min(80vw,80vh)] text-accent-500 dark:text-accent-400 motion-safe:animate-cascade"
          >
            {[0, 1, 2].map((ring) => (
              <circle
                key={ring}
                cx="100"
                cy="100"
                r="94"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="origin-center [transform-box:fill-box] motion-safe:animate-cascade-ring"
                style={{ animationDelay: `${ring * 150}ms` }}
              />
            ))}
            {SPOKES.map(({ x1, y1, x2, y2 }, index) => (
              <line
                key={index}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                pathLength={1}
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                className="motion-safe:animate-[trace-draw_600ms_ease-out_both]"
                style={{ animationDelay: `${(index % 3) * 60}ms` }}
              />
            ))}
            <circle cx="100" cy="100" r="10" fill="currentColor" />
          </svg>
        </div>
      )}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-end sm:inset-x-auto sm:right-6 sm:bottom-6 print:hidden"
      >
        {fired && toast && (
          <div
            key={fired.seq}
            ref={toastRef}
            className="pointer-events-auto flex max-w-sm items-start gap-3 rounded-xl border border-accent-400 dark:border-accent-500 bg-white dark:bg-gray-800 p-4 shadow-lg shadow-accent-900/10 motion-safe:animate-toast-in"
          >
            {toast.icon}
            <p className="text-sm text-gray-700 dark:text-gray-200">
              <strong className="block font-display text-base text-gray-900 dark:text-gray-100">{toast.title}</strong>
              {toast.body}
            </p>
            <button
              ref={dismissRef}
              type="button"
              onClick={close}
              aria-label="Dismiss"
              className="-m-1 shrink-0 rounded-md p-1 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-900 dark:hover:text-gray-100"
            >
              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
