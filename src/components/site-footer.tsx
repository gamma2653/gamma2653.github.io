import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ArrowUpIcon, ArrowsPointingOutIcon, SpeakerWaveIcon, SpeakerXMarkIcon } from '@heroicons/react/20/solid';
import NetworkFocus from './network-focus';
import { backToTop } from '../lib/footer';
import {
  DELIVERED_NOTE,
  FLAT_TRACE,
  FOCUS_NOTE,
  HINT_NOTE,
  RESTING_NOTE,
  THRESHOLD,
  TRACE_HEIGHT,
  TRACE_PEAK,
  TRACE_WIDTH,
  TRACE_WINDOW_MS,
  UNWIRED,
  advance,
  axonWidth,
  phaseOf,
  pressNote,
  pressRate,
  recordPress,
  restingNeuron,
  rhythmNote,
  sendSpike,
  spikeNote,
  stimulate,
  tracePath,
  traceY,
  travelMs,
  trimTrace,
  type Outcome,
  type Phase,
  type TraceSample,
} from '../lib/footer-neuron';
import { prefersReducedMotion } from '../lib/motion';
import { createSpikeSound, spikeSoundSupported, type SpikeSound } from '../lib/spike-sound';
import { openShortcuts } from '../lib/shortcuts';

const footerButton =
  'group inline-flex items-center gap-2 rounded-full border border-gray-300 dark:border-gray-600 px-3 py-1.5 font-medium text-gray-700 dark:text-gray-200 hover:border-accent-500 hover:text-accent-800 dark:hover:border-accent-400 dark:hover:text-accent-200 cursor-pointer';

/** How often the neuron is looked at while nothing is drawn frame by frame. */
const SETTLING_MS = 100;
const RHYTHM_MS = 250;
const WIRING_MS = 500;
/** The terminal flashes as the spike arrives, late in its own animation. */
const FLASH_PER_TRAVEL = 7 / 6;

const clock = () => performance.now();

type SiteFooterProps = {
  /** Timestamps in milliseconds; tests pass their own clock. */
  now?: () => number;
};

/**
 * The site footer, after `<main>` on every page. Besides the copyright it has
 * a neuron to play with (the model is in src/lib/footer-neuron.ts). Each press
 * of "Stimulate the neuron" adds charge that leaks away, so it fires only
 * when pressed fast enough; a spike runs down the axon, lights its terminal
 * and is counted in a live status line. The neuron is refractory for a moment
 * after a spike, its axon thickens and conducts faster with use, the line
 * under the status names the rhythm of the presses, and a spike is offered to
 * the network behind the home hero. "Spike sound" turns on a click per spike.
 * "Back to top" returns to the content.
 *
 * "Focus on the network" opens `NetworkFocus`: the page is swept away and the
 * neuron's controls move into a view with a quiet network, where only the
 * visitor's spikes run. The neuron is the same one, so its count carries over.
 *
 * Nothing runs until the first press, and everything stops once the neuron
 * is back at rest and its axon has faded.
 */
export default function SiteFooter({ now = clock }: SiteFooterProps) {
  const [spikes, setSpikes] = useState(0);
  const [note, setNote] = useState(RESTING_NOTE);
  const [phase, setPhase] = useState<Phase>('resting');
  const [strength, setStrength] = useState(0);
  const [travel, setTravel] = useState(() => travelMs(0));
  const [rate, setRate] = useState<number | null>(null);
  const [delivered, setDelivered] = useState(false);
  const [canSound] = useState(spikeSoundSupported);
  const [soundOn, setSoundOn] = useState(false);
  const [focused, setFocused] = useState(false);
  /** False while the neuron's controls are in the focused view, until it has swept away. */
  const [docked, setDocked] = useState(true);

  const traceRef = useRef<SVGPathElement>(null);
  const pressRef = useRef<() => void>(() => {});
  const soundRef = useRef<SpikeSound | null>(null);
  const focusedRef = useRef(false);
  const stimulateRef = useRef<HTMLButtonElement>(null);
  const lit = spikes > 0;

  useEffect(() => {
    let model = restingNeuron(now());
    let presses: number[] = [];
    let samples: TraceSample[] = [];
    /** The press whose note is on show and goes away by itself. */
    let passing: Outcome | null = null;
    let lastActive = -Infinity;
    let frame = 0;
    let timeout = 0;
    const canFrame = typeof window.requestAnimationFrame === 'function';

    const cancel = () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      if (timeout !== 0) window.clearTimeout(timeout);
      frame = 0;
      timeout = 0;
    };

    const tick = () => {
      frame = 0;
      timeout = 0;
      const t = now();
      model = advance(model, t);
      const current = phaseOf(model);
      setPhase(current);
      if (current !== 'resting') lastActive = t;
      if ((passing === 'refractory' && model.refractory <= 0) || (passing === 'charged' && current === 'resting')) {
        passing = null;
        setNote(spikeNote(model.spikes));
      }
      setStrength(model.strength < UNWIRED ? 0 : Math.round(model.strength * 20) / 20);
      const hz = pressRate(presses, t);
      setRate(hz === null ? null : Math.round(hz * 10) / 10);

      const animate = canFrame && !prefersReducedMotion();
      const tracing = animate && t - lastActive < TRACE_WINDOW_MS;
      if (tracing) {
        samples = trimTrace([...samples, { at: t, v: model.v }], t);
        traceRef.current?.setAttribute('d', tracePath(samples, t));
      } else if (samples.length > 0) {
        samples = [];
        traceRef.current?.setAttribute('d', FLAT_TRACE);
      }

      if (tracing) frame = window.requestAnimationFrame(tick);
      else if (current !== 'resting') timeout = window.setTimeout(tick, SETTLING_MS);
      else if (hz !== null) timeout = window.setTimeout(tick, RHYTHM_MS);
      else if (model.strength >= UNWIRED) timeout = window.setTimeout(tick, WIRING_MS);
    };

    pressRef.current = () => {
      const t = now();
      const before = advance(model, t);
      const { state, outcome } = stimulate(before, t);
      model = state;
      presses = recordPress(presses, t);

      if (samples.length === 0) samples.push({ at: t - TRACE_WINDOW_MS, v: 0 });
      samples.push({ at: t, v: before.v });
      if (outcome === 'fired') samples.push({ at: t, v: THRESHOLD }, { at: t, v: TRACE_PEAK });
      samples.push({ at: t, v: model.v });

      if (outcome === 'fired') {
        setSpikes(model.spikes);
        setTravel(travelMs(model.strength));
        soundRef.current?.play();
        // In the focused view the spike is taken by the network in front of the visitor, not the one up the page.
        if (sendSpike(model.strength) && !focusedRef.current) setDelivered(true);
      }
      passing = outcome === 'fired' ? null : outcome;
      setNote(pressNote(outcome, model));
      cancel();
      tick();
    };

    return () => {
      cancel();
      pressRef.current = () => {};
    };
  }, [now]);

  useEffect(
    () => () => {
      soundRef.current?.close();
      soundRef.current = null;
    },
    [],
  );

  // The view opens with the neuron under the visitor's hand. Headless UI focuses it too
  // (`data-autofocus`), but not after a tap on a touch screen.
  useEffect(() => {
    if (!focused) return;
    const focus = () => stimulateRef.current?.focus({ preventScroll: true });
    focus();
    if (typeof window.requestAnimationFrame !== 'function') return;
    const frame = window.requestAnimationFrame(focus);
    return () => window.cancelAnimationFrame(frame);
  }, [focused]);

  function toggleSound() {
    if (soundRef.current) {
      soundRef.current.close();
      soundRef.current = null;
      setSoundOn(false);
      return;
    }
    const sound = createSpikeSound();
    if (!sound) return;
    soundRef.current = sound;
    // One click straight away, so the visitor hears what they turned on.
    sound.play();
    setSoundOn(true);
  }

  function openFocus() {
    focusedRef.current = true;
    setFocused(true);
    setDocked(false);
  }

  function closeFocus() {
    focusedRef.current = false;
    setFocused(false);
  }

  const SoundIcon = soundOn ? SpeakerWaveIcon : SpeakerXMarkIcon;

  const neuron = (
    <>
      <button
        type="button"
        data-state={phase}
        ref={stimulateRef}
        data-autofocus={docked ? undefined : true}
        onClick={() => pressRef.current()}
        className={footerButton}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 20 20"
          className="size-4 text-accent-600 dark:text-accent-400 motion-safe:transition-transform motion-safe:group-hover:scale-110"
        >
          <path d="M3 4l4 4M3 16l4-4M10 2v4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <circle
            cx="10"
            cy="10"
            r="3.5"
            fill="currentColor"
            className="group-data-[state=refractory]:opacity-30 motion-safe:transition-opacity"
          />
          <path d="M13.5 10H19" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        Stimulate the neuron
      </button>

      <svg
        data-part="trace"
        aria-hidden="true"
        viewBox={`0 0 ${TRACE_WIDTH} ${TRACE_HEIGHT}`}
        className="hidden motion-safe:block h-6 w-[72px] shrink-0 overflow-visible text-accent-600 dark:text-accent-400"
      >
        <line
          x1="0"
          x2={TRACE_WIDTH}
          y1={traceY(THRESHOLD)}
          y2={traceY(THRESHOLD)}
          strokeWidth="1"
          strokeDasharray="2 3"
          className="stroke-gray-300 dark:stroke-gray-600"
        />
        <path
          ref={traceRef}
          d={FLAT_TRACE}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>

      <span
        data-part="axon"
        data-strength={strength}
        aria-hidden="true"
        className="relative block h-3 w-20 sm:w-28 shrink-0 overflow-hidden"
      >
        <span
          data-part="fibre"
          style={{ height: axonWidth(strength) }}
          className={clsx(
            'absolute inset-x-0 top-1/2 -translate-y-1/2 rounded-full motion-safe:transition-[height,background-color] motion-safe:duration-300',
            strength > 0 ? 'bg-accent-300 dark:bg-accent-800' : 'bg-gray-300 dark:bg-gray-600',
          )}
        />
        {lit && (
          <span
            key={spikes}
            data-part="spike"
            style={{ animationDuration: `${travel}ms` }}
            className="absolute inset-0 hidden motion-safe:block motion-safe:animate-spike-travel"
          >
            <span className="absolute left-0 top-1/2 size-2 -translate-y-1/2 rounded-full bg-accent-500 dark:bg-accent-400" />
          </span>
        )}
        <span
          key={`terminal-${spikes}`}
          data-part="terminal"
          data-lit={lit ? 'true' : 'false'}
          style={{ animationDuration: `${Math.round(travel * FLASH_PER_TRAVEL)}ms` }}
          className={clsx(
            'absolute right-0 top-1/2 size-2.5 -translate-y-1/2 rounded-full',
            lit ? 'bg-accent-600 dark:bg-accent-400 motion-safe:animate-terminal-flash' : 'bg-gray-300 dark:bg-gray-600',
          )}
        />
      </span>

      <div className="w-64 max-w-full">
        <p role="status" className="tabular-nums">
          {note}
        </p>
        <p data-part="rhythm" className="mt-0.5 text-xs tabular-nums">
          {rate !== null ? rhythmNote(rate) : !docked ? FOCUS_NOTE : delivered ? DELIVERED_NOTE : HINT_NOTE}
        </p>
      </div>
    </>
  );

  return (
    <footer className="print:hidden border-t border-gray-200 dark:border-gray-700">
      <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between text-xs sm:text-sm text-gray-600 dark:text-gray-400">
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
          {docked && neuron}

          <div className="flex flex-wrap items-center gap-2">
            {canSound && (
              <button
                type="button"
                aria-label="Spike sound"
                aria-pressed={soundOn}
                title={soundOn ? 'Spike sound is on' : 'Spike sound is off'}
                onClick={toggleSound}
                className={clsx(footerButton, 'px-2')}
              >
                <SoundIcon aria-hidden="true" className="size-4" />
              </button>
            )}

            <button type="button" aria-haspopup="dialog" onClick={openFocus} className={footerButton}>
              Focus on the network
              <ArrowsPointingOutIcon
                aria-hidden="true"
                className="size-4 motion-safe:transition-transform motion-safe:group-hover:scale-110"
              />
            </button>

            <button type="button" onClick={backToTop} className={footerButton}>
              Back to top
              <ArrowUpIcon
                aria-hidden="true"
                className="size-4 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5"
              />
            </button>
          </div>
        </div>
      </div>

      <NetworkFocus open={focused} onClose={closeFocus} onClosed={() => setDocked(true)}>
        {neuron}
      </NetworkFocus>
    </footer>
  );
}
