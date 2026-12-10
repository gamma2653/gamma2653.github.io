import { useState } from 'react';
import clsx from 'clsx';
import { ArrowUpIcon } from '@heroicons/react/20/solid';
import { backToTop, spikeNote } from '../lib/footer';
import { openShortcuts } from '../lib/shortcuts';

const footerButton =
  'group inline-flex items-center gap-2 rounded-full border border-gray-300 dark:border-gray-600 px-3 py-1.5 font-medium text-gray-700 dark:text-gray-200 hover:border-accent-500 hover:text-accent-800 dark:hover:border-accent-400 dark:hover:text-accent-200 cursor-pointer';

/**
 * The site footer, after `<main>` on every page. Besides the copyright it has
 * a small neuron to play with: each press of "Fire a neuron" sends a spike down
 * a tiny axon (only under `motion-safe:`) and lights its terminal, and a live
 * status line counts the spikes. "Back to top" returns to the content.
 */
export default function SiteFooter() {
  const [spikes, setSpikes] = useState(0);
  const lit = spikes > 0;

  return (
    <footer className="print:hidden border-t border-gray-200 dark:border-gray-700">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between text-xs sm:text-sm text-gray-600 dark:text-gray-400">
        <div>
          <p>&copy; {new Date().getFullYear()} Christopher De Jesus. All rights reserved.</p>
          <p className="mt-1 text-xs">Built with React, TypeScript, and Tailwind CSS.</p>
          <p className="mt-1 text-xs">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={openShortcuts}
              className="cursor-pointer rounded-sm text-gray-600 dark:text-gray-400 hover:text-accent-800 dark:hover:text-accent-200"
            >
              Press{' '}
              <kbd className="rounded border border-b-2 border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 px-1 font-mono text-[0.7rem] font-semibold text-gray-800 dark:text-gray-100">
                ?
              </kbd>{' '}
              for keyboard shortcuts
            </button>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button type="button" onClick={() => setSpikes((count) => count + 1)} className={footerButton}>
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              className="size-4 text-accent-600 dark:text-accent-400 motion-safe:transition-transform motion-safe:group-hover:scale-110"
            >
              <path d="M3 4l4 4M3 16l4-4M10 2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
              <circle cx="10" cy="10" r="3.5" fill="currentColor" />
              <path d="M13.5 10H19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Fire a neuron
          </button>

          <span data-part="axon" aria-hidden="true" className="relative block h-3 w-20 sm:w-28 overflow-hidden">
            <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-gray-300 dark:bg-gray-600" />
            {lit && (
              <span
                key={spikes}
                data-part="spike"
                className="absolute inset-0 hidden motion-safe:block motion-safe:animate-spike-travel"
              >
                <span className="absolute left-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-accent-500 dark:bg-accent-400" />
              </span>
            )}
            <span
              key={`terminal-${spikes}`}
              data-part="terminal"
              data-lit={lit ? 'true' : 'false'}
              className={clsx(
                'absolute right-0 top-1/2 size-2.5 -translate-y-1/2 rounded-full',
                lit ? 'bg-accent-600 dark:bg-accent-400 motion-safe:animate-terminal-flash' : 'bg-gray-300 dark:bg-gray-600',
              )}
            />
          </span>

          <p role="status" className="tabular-nums">
            {spikeNote(spikes)}
          </p>

          <button type="button" onClick={backToTop} className={clsx(footerButton, 'sm:ml-3')}>
            Back to top
            <ArrowUpIcon
              aria-hidden="true"
              className="size-4 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5"
            />
          </button>
        </div>
      </div>
    </footer>
  );
}
