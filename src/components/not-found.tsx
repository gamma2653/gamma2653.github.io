import { Link, useRouterState } from '@tanstack/react-router';
import Page from './page';
import { SITE_PAGES, closestPage } from '../lib/not-found';

const live = 'text-accent-600 dark:text-accent-400';
const dead = 'text-gray-400 dark:text-gray-600';

/**
 * A neuron whose axon is cut. A pulse runs from the soma to the cut and
 * sparks there a few times (motion-safe only), then everything rests; under
 * reduced motion the pulse is hidden and the spark is drawn still.
 */
function SeveredNeuron({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 280 180" width="280" height="180" fill="none" className={className}>
      <g className={live} stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M62 80 L36 58 M44 65 L28 66 M62 100 L34 120 M44 112 L40 134 M74 71 L64 42 M68 55 L52 46" />
        <path d="M100 90 H158" />
        <circle cx="80" cy="90" r="20" className="fill-accent-100 dark:fill-accent-950" />
      </g>
      <path
        d="M100 90 H158"
        pathLength={1}
        strokeDasharray="0.15 1"
        strokeWidth="6"
        strokeLinecap="round"
        stroke="currentColor"
        className="text-accent-400 motion-reduce:hidden motion-safe:animate-axon-pulse"
      />
      <g
        data-part="spark"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="text-accent-500 origin-center [transform-box:fill-box] motion-safe:animate-spark"
      >
        <path d="M171 76 V82 M171 98 V104 M162 82 L165 85 M177 95 L180 98 M180 82 L177 85 M162 98 L165 95" />
        <circle cx="171" cy="90" r="3" fill="currentColor" />
      </g>
      <g className={dead} stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeDasharray="4 7">
        <path d="M184 90 H238 M238 90 L256 72 M238 90 L262 92 M238 90 L252 112" />
      </g>
      <g className={dead} stroke="currentColor" strokeWidth="2">
        <circle cx="258" cy="70" r="4" />
        <circle cx="265" cy="92" r="4" />
        <circle cx="254" cy="115" r="4" />
      </g>
    </svg>
  );
}

const pill =
  'inline-flex items-center rounded-full border border-accent-700 dark:border-accent-300 px-3 py-1.5 text-sm font-medium no-underline hover:bg-accent-50 dark:hover:bg-gray-800';

/** The page for a route that does not exist: the root route's `notFoundComponent`. */
export default function NotFound() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const suggestion = closestPage(pathname);

  return (
    <Page>
      <section
        aria-labelledby="not-found-title"
        className="grid items-center gap-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-12"
      >
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold uppercase tracking-widest text-accent-700 dark:text-accent-300">
            Error 404
          </p>
          <h1 id="not-found-title" className="mt-2 font-display text-4xl sm:text-5xl font-bold tracking-tight">
            Signal lost
          </h1>
          <p className="mt-4 max-w-prose text-lg text-gray-700 dark:text-gray-200">
            Nothing fires at{' '}
            <code className="break-all rounded bg-gray-200 px-1.5 py-0.5 font-mono text-base text-gray-900 dark:bg-gray-800 dark:text-gray-100">
              {pathname}
            </code>
            . The axon you followed was cut somewhere along the way, so the spike never arrived.
          </p>
          {suggestion && (
            <p className="mt-4 text-lg">
              Did you mean{' '}
              <Link to={suggestion.path} className="font-semibold">
                {suggestion.label}
              </Link>
              ?
            </p>
          )}
          <nav aria-labelledby="reroute-title" className="mt-8">
            <h2 id="reroute-title" className="font-display text-base font-semibold">
              Reroute the signal
            </h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {SITE_PAGES.map(({ path, label }) => (
                <li key={path}>
                  <Link to={path} className={pill}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className="mt-8 text-sm text-gray-600 dark:text-gray-400">
            No neurons were harmed. This one is only a drawing.
          </p>
        </div>
        <SeveredNeuron className="h-auto w-full max-w-xs justify-self-center md:max-w-sm md:justify-self-end" />
      </section>
    </Page>
  );
}
