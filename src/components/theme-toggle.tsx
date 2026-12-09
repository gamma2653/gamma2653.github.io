import { useId } from 'react';
import { flushSync } from 'react-dom';
import clsx from 'clsx';

import { setTheme, useTheme, type Theme } from '../lib/theme';
import {
  THEME_SWITCH_ATTRIBUTE,
  prefersReducedMotion,
  revealRadius,
  viewTransitionStarter,
} from '../lib/motion';

type ThemeToggleProps = {
  className?: string;
};

// Eight sun rays on the 24-unit icon, from radius 7 to 9.5.
const RAYS = Array.from({ length: 8 }, (_, index) => {
  const angle = (index * Math.PI) / 4;
  const at = (radius: number) =>
    [12 + radius * Math.cos(angle), 12 + radius * Math.sin(angle)].map((n) => Number(n.toFixed(2)));
  const [x1, y1] = at(7);
  const [x2, y2] = at(9.5);
  return { x1, y1, x2, y2 };
});

const morph = 'motion-safe:transition motion-safe:duration-500 motion-safe:ease-out';
const centred = 'origin-center [transform-box:fill-box]';

const REVEAL_MS = 500;

// Theme switches whose transition has not settled yet. A second click skips
// the first transition, which then settles at once; the attribute must stay
// on <html> until the last switch is done.
let switchesRunning = 0;

/** What is on screen now: the class on <html> is the source of truth. */
function nextTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'light' : 'dark';
}

export default function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const maskId = `theme-toggle-mask-${useId().replace(/[^\w-]/g, '')}`;

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    const start = viewTransitionStarter();
    if (!start || prefersReducedMotion()) {
      setTheme(nextTheme());
      return;
    }

    // Reveal the new theme as a circle growing from the middle of the button.
    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const root = document.documentElement;
    root.setAttribute(THEME_SWITCH_ATTRIBUTE, '');
    switchesRunning += 1;

    const transition = start(() => {
      // The theme is read when the update runs, so two quick clicks toggle twice.
      flushSync(() => setTheme(nextTheme()));
    });
    transition.ready.then(
      () => {
        if (typeof root.animate !== 'function') return;
        const radius = revealRadius(x, y, window.innerWidth, window.innerHeight);
        try {
          root.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
            { duration: REVEAL_MS, easing: 'ease-in-out', pseudoElement: '::view-transition-new(root)' },
          );
        } catch {
          // No pseudo-element animations: the snapshot simply cross-fades.
        }
      },
      () => {},
    );
    const cleanUp = () => {
      switchesRunning -= 1;
      if (switchesRunning === 0) root.removeAttribute(THEME_SWITCH_ATTRIBUTE);
    };
    transition.finished.then(cleanUp, cleanUp);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={clsx(
        'inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500 motion-safe:transition motion-safe:active:scale-90',
        className,
      )}
    >
      {/* A disc that a sliding cutter turns into a crescent (moon), or that
          shrinks inside rotating rays (sun). Without motion it just swaps. */}
      <svg
        viewBox="0 0 24 24"
        className="h-5 w-5"
        aria-hidden="true"
        data-icon={isDark ? 'sun' : 'moon'}
      >
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="white" />
          <circle
            cx="17.5"
            cy="6.5"
            r="6.5"
            fill="black"
            className={clsx(morph, isDark ? 'translate-x-3 -translate-y-3' : 'translate-x-0 translate-y-0')}
          />
        </mask>
        <g mask={`url(#${maskId})`}>
          <circle
            cx="12"
            cy="12"
            r="8"
            fill="currentColor"
            className={clsx(morph, centred, isDark ? 'scale-50' : 'scale-100')}
          />
        </g>
        <g
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className={clsx(
            morph,
            centred,
            isDark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0',
          )}
        >
          {RAYS.map((ray, index) => (
            <line key={index} {...ray} />
          ))}
        </g>
      </svg>
    </button>
  );
}
