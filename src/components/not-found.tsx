import { Link, useRouterState } from '@tanstack/react-router';
import Page from './page';
import PageHeader from './page-header';

const WAYS_BACK = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About' },
  { to: '/software', label: 'Software' },
  { to: '/robotics', label: 'Robotics' },
  { to: '/academics', label: 'Academics' },
  { to: '/contact', label: 'Contact' },
] as const;

// A membrane potential with three bumps, none of which reaches the dashed
// firing threshold at y = 24: the signal never becomes a spike.
const TRACE =
  'M0 64 H36 C46 64 48 44 56 44 C64 44 66 64 76 64 H112 C122 64 124 38 132 38 C140 38 142 64 152 64 H188 C198 64 200 31 208 31 C216 31 218 64 228 64 H320';

/** Rendered by the root route for any address that matches no page. */
export default function NotFound() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  return (
    <Page>
      <p className="mb-2 font-display text-sm font-semibold uppercase tracking-widest text-accent-700 dark:text-accent-300">
        Error 404
      </p>
      <PageHeader title="No spike reached this page">
        <p>
          Nothing lives at{' '}
          <code className="rounded bg-gray-200 dark:bg-gray-800 px-1.5 py-0.5 text-[0.9em] break-all">{pathname}</code>.
          The signal stayed below threshold and never fired.
        </p>
      </PageHeader>

      <figure className="max-w-xl">
        <svg
          viewBox="0 0 320 80"
          role="img"
          aria-label="A membrane potential trace: three bumps, all below the firing threshold"
          className="h-auto w-full"
        >
          <line
            x1="0"
            x2="320"
            y1="24"
            y2="24"
            strokeWidth="1.5"
            strokeDasharray="6 6"
            className="stroke-gray-400 dark:stroke-gray-500"
          />
          <text
            x="318"
            y="18"
            textAnchor="end"
            className="fill-gray-600 dark:fill-gray-300 text-[10px] font-medium"
          >
            threshold
          </text>
          <path
            d={TRACE}
            pathLength={1}
            fill="none"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-accent-600 dark:stroke-accent-400 motion-safe:animate-trace-draw"
          />
        </svg>
        <figcaption className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          Three tries, no action potential.
        </figcaption>
      </figure>

      <h2 className="mt-10 font-display text-xl font-semibold">Try a route that fires</h2>
      <ul aria-label="Pages" className="mt-4 flex flex-wrap gap-2">
        {WAYS_BACK.map(({ to, label }) => (
          <li key={to}>
            <Link
              to={to}
              activeOptions={{ exact: true }}
              className="inline-flex items-center rounded-full border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-4 py-1.5 text-sm font-medium no-underline hover:border-accent-400 motion-safe:transition motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
