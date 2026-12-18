import { pageTitle } from '../lib/site';
import { createFileRoute, Link } from '@tanstack/react-router'
import clsx from 'clsx';
import { useState } from 'react';
import Page from '../components/page';
import { LINKS } from '../data/links';
import { externalLink } from '../lib/external-link';
import { HERO_ENTER, heroStep } from '../lib/page-hero';
import Card from '../components/card';
import SectionDivider from '../components/section-divider';

export const Route = createFileRoute('/contact')({
  component: RouteComponent,
  head: () => ({ meta: [{ title: pageTitle('Contact') }] }),
})

const channels = [
  {
    name: 'Send me a message',
    href: LINKS.contactForm,
    kicker: 'Direct line',
    description: 'A short contact form, hosted on Google Forms. Opens in a new tab.',
    primary: true,
  },
  {
    name: 'LinkedIn',
    href: LINKS.linkedin,
    kicker: 'Professional',
    description: 'Connect or message me professionally.',
    primary: false,
  },
  {
    name: 'GitHub',
    href: LINKS.github,
    kicker: 'Code',
    description: 'Browse my code or open an issue.',
    primary: false,
  },
];

const membrane = 'text-accent-600 dark:text-accent-400';
const cytoplasm = 'fill-accent-100 dark:fill-accent-950';
const TRANSMITTER_Y = [68, 80, 92];
/** When a sent spike reaches the bouton; matches `--animate-synapse-spike` in src/styles.css. */
const SPIKE_ARRIVES_MS = 450;
/** Gap between the transmitter dots released by one sent spike. */
const RELEASE_STAGGER_MS = 120;

function sentNote(sent: number): string {
  return sent === 1 ? '1 spike crossed from you to me.' : `${sent} spikes crossed from you to me.`;
}

/**
 * A synapse from "you" to "me": vesicles in the bouton, transmitter in the
 * cleft and receptors on the far side. The transmitter crosses the cleft a
 * few times (motion-safe only) and rests where it lands. Each spike `sent`
 * runs down the axon and releases the transmitter once more (motion-safe
 * one-offs that end at rest; remounted by key so each press replays them).
 */
function Synapse({ sent, className }: { sent: number; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 320 160" width="320" height="160" fill="none" className={className}>
      <g className={membrane} stroke="currentColor" strokeWidth="3" strokeLinecap="round">
        <path d="M0 80 H70" strokeWidth="4" />
        <path d="M70 66 C92 30 150 34 150 80 C150 126 92 130 70 94 Z" className={cytoplasm} />
        <path d="M320 26 H196 C178 50 178 110 196 134 H320" className={cytoplasm} />
      </g>
      <g className={membrane} stroke="currentColor" strokeWidth="1.5">
        <circle cx="104" cy="70" r="5" />
        <circle cx="120" cy="90" r="5" />
        <circle cx="98" cy="92" r="4" />
        <circle cx="126" cy="62" r="4" />
      </g>
      <path
        d="M186 62 H192 M184 80 H190 M186 98 H192"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        className="text-accent-700 dark:text-accent-300"
      />
      {sent > 0 && (
        <circle
          key={`spike-${sent}`}
          data-part="synapse-spike"
          cx="0"
          cy="80"
          r="5"
          fill="currentColor"
          className="text-accent-500 opacity-0 motion-safe:animate-synapse-spike"
        />
      )}
      {TRANSMITTER_Y.map((y, index) => (
        <circle
          key={`${y}-${sent}`}
          data-part="transmitter"
          cx="166"
          cy={y}
          r="2.5"
          fill="currentColor"
          className={clsx(
            'text-accent-500',
            sent === 0 ? 'motion-safe:animate-transmit' : 'motion-safe:animate-transmit-once',
          )}
          style={{
            animationDelay: `${sent === 0 ? index * 300 : SPIKE_ARRIVES_MS + index * RELEASE_STAGGER_MS}ms`,
          }}
        />
      ))}
      <g className="fill-gray-600 dark:fill-gray-300 font-display text-sm font-semibold" textAnchor="middle">
        <text x="108" y="152">you</text>
        <text x="258" y="152">me</text>
      </g>
    </svg>
  );
}

function RouteComponent() {
  const [sent, setSent] = useState(0);
  return (
    <Page>
      <header className="mb-8 sm:mb-12 grid items-center gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-10">
        <div className="max-w-prose">
          <p
            className={`font-display text-sm font-semibold uppercase tracking-widest text-accent-700 dark:text-accent-300 ${HERO_ENTER}`}
            style={heroStep(0)}
          >
            Open channels
          </p>
          <h1
            className={`mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight ${HERO_ENTER}`}
            style={heroStep(1)}
          >
            Get in Touch
          </h1>
          <div
            className={`mt-3 space-y-2 text-base sm:text-lg text-gray-600 dark:text-gray-300 ${HERO_ENTER}`}
            style={heroStep(2)}
          >
            <p>
              I'd love to hear from you! Pick whichever option works best and I'll get back to you as soon as possible.
            </p>
          </div>
        </div>
        <div
          className={`hidden sm:flex w-full max-w-sm flex-col items-center gap-3 md:justify-self-end ${HERO_ENTER}`}
          style={heroStep(3)}
        >
          <Synapse sent={sent} className="h-auto w-full" />
          {/* The status line has a row of its own, reserved while empty, so a press never moves the button. */}
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setSent((count) => count + 1)}
              className="rounded-lg border border-accent-600 bg-white px-3 py-1.5 text-sm font-semibold text-accent-800 shadow-sm hover:bg-accent-50 dark:border-accent-400 dark:bg-gray-800 dark:text-accent-200 dark:hover:bg-gray-700"
            >
              Send a spike
            </button>
            <p role="status" className="min-h-5 text-center text-sm text-gray-600 dark:text-gray-300">
              {sent > 0 && <span key={sent}>{sentNote(sent)}</span>}
            </p>
          </div>
        </div>
      </header>

      <ul className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {channels.map((channel, index) => (
          <Card
            key={channel.name}
            as="li"
            interactive
            // `!`: Card's own border-gray-* would otherwise win (same property, later in the CSS).
            className={clsx('group relative', channel.primary && 'border-accent-500! dark:border-accent-400!')}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-xs font-semibold uppercase tracking-widest text-accent-700 dark:text-accent-300">
                <span aria-hidden="true" className="mr-2 tabular-nums text-gray-600 dark:text-gray-400">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {channel.kicker}
              </p>
              <span aria-hidden="true" data-part="node" className="relative flex size-3">
                {/* animate-ping repeats forever; one ping per hover or focus, then it rests under the core. */}
                <span
                  data-part="halo"
                  style={{ animationIterationCount: 1 }}
                  className="absolute inset-0 rounded-full bg-accent-400 opacity-0 motion-safe:group-hover:animate-ping motion-safe:group-hover:opacity-75 motion-safe:group-focus-within:animate-ping motion-safe:group-focus-within:opacity-75" />
                <span className="relative size-3 rounded-full border-2 border-accent-600 dark:border-accent-400 bg-white dark:bg-gray-800 group-hover:bg-accent-600 group-focus-within:bg-accent-600 dark:group-hover:bg-accent-400 dark:group-focus-within:bg-accent-400" />
              </span>
            </div>
            <a
              href={channel.href}
              {...externalLink}
              className={clsx(
                'mt-3 block font-semibold no-underline after:absolute after:inset-0 after:rounded-xl',
                channel.primary
                  ? 'text-lg sm:text-xl'
                  : 'text-lg text-gray-900 hover:text-accent-700 dark:text-white dark:hover:text-accent-300',
              )}
            >
              {channel.name}
            </a>
            <p className="mt-1 text-sm sm:text-base text-gray-600 dark:text-gray-400">{channel.description}</p>
          </Card>
        ))}
      </ul>

      <SectionDivider />
      <p className="max-w-prose text-sm sm:text-base text-gray-600 dark:text-gray-400">
        Every channel ends at the same neuron, so pick whichever feels easiest. Curious what I work on first? Browse
        the <Link to="/software">projects</Link>.
      </p>
    </Page>
  )
}
