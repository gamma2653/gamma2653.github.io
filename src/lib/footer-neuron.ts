/**
 * The footer's neuron: one leaky integrate-and-fire cell the visitor drives
 * by hand (drawn by src/components/site-footer.tsx). A press adds charge, the
 * charge leaks away, and the cell fires only when presses arrive fast enough
 * to reach threshold. After a spike it is refractory for a moment, and every
 * spike strengthens its axon a little ("fire together, wire together"); the
 * strength fades when it is left alone.
 *
 * Everything here is pure. Time is a timestamp in milliseconds passed in by
 * the caller and decay is computed exactly from the time elapsed, so a state
 * can be advanced in one step however long the pause was.
 *
 * Potential `v` is 0 at rest and 1 at threshold; `membraneMv` turns it into
 * millivolts for display.
 */

export const REST_MV = -70;
export const THRESHOLD_MV = -55;

export const THRESHOLD = 1;
/** Charge one press adds: three quick presses fire a resting cell. */
export const KICK = 0.45;
/** Time constant of the leak. With KICK, about two presses a second or more keep it firing. */
export const LEAK_MS = 900;
/** Where the potential lands after a spike: below rest (-75 mV), then it recovers. */
export const RESET = -1 / 3;
/** Presses are ignored for this long after a spike. */
export const REFRACTORY_MS = 350;

/** Share of the remaining headroom one spike adds to the axon's strength. */
export const WIRING_GAIN = 0.15;
/** Time constant of an unused axon weakening. */
export const WIRING_FADE_MS = 20000;

/** Below this distance from rest the cell counts as resting. */
export const SETTLED = 0.01;
/** Below this strength the axon counts as back to its starting width. */
export const UNWIRED = 0.01;

export type NeuronState = {
  /** Potential: 0 at rest, THRESHOLD at threshold, RESET just after a spike. */
  v: number;
  /** Milliseconds of refractory period left. */
  refractory: number;
  /** How strong the axon has become, from 0 to 1. */
  strength: number;
  spikes: number;
  /** The timestamp this state describes. */
  at: number;
};

/** What a press did. */
export type Outcome = 'charged' | 'fired' | 'refractory';

export type Phase = 'resting' | 'charged' | 'refractory';

export function restingNeuron(at = 0): NeuronState {
  return { v: 0, refractory: 0, strength: 0, spikes: 0, at };
}

/** The state at `now`: the potential has leaked toward rest and the axon has weakened. */
export function advance(state: NeuronState, now: number): NeuronState {
  const dt = now - state.at;
  if (!(dt > 0)) return state;
  return {
    v: state.v * Math.exp(-dt / LEAK_MS),
    refractory: Math.max(0, state.refractory - dt),
    strength: state.strength * Math.exp(-dt / WIRING_FADE_MS),
    spikes: state.spikes,
    at: now,
  };
}

/**
 * One press at `now`. A refractory cell ignores it; otherwise it adds KICK,
 * and at threshold the cell fires: it resets below rest, turns refractory,
 * counts the spike and strengthens its axon.
 */
export function stimulate(state: NeuronState, now: number): { state: NeuronState; outcome: Outcome } {
  const current = advance(state, now);
  if (current.refractory > 0) return { state: current, outcome: 'refractory' };
  const v = current.v + KICK;
  if (v < THRESHOLD) return { state: { ...current, v }, outcome: 'charged' };
  return {
    state: {
      ...current,
      v: RESET,
      refractory: REFRACTORY_MS,
      strength: current.strength + WIRING_GAIN * (1 - current.strength),
      spikes: current.spikes + 1,
    },
    outcome: 'fired',
  };
}

export function phaseOf(state: NeuronState): Phase {
  if (state.refractory > 0) return 'refractory';
  return Math.abs(state.v) < SETTLED ? 'resting' : 'charged';
}

/** True when nothing about the cell will change until the next press. */
export function isQuiet(state: NeuronState): boolean {
  return phaseOf(state) === 'resting' && state.strength < UNWIRED;
}

/** The potential in whole millivolts. */
export function membraneMv(v: number): number {
  return Math.round(REST_MV + v * (THRESHOLD_MV - REST_MV));
}

export const AXON_MIN_PX = 1;
export const AXON_MAX_PX = 4;
export const TRAVEL_SLOW_MS = 600;
export const TRAVEL_FAST_MS = 240;

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

/** Thickness of the axon in pixels, to the nearest half: a stronger axon is thicker. */
export function axonWidth(strength: number): number {
  return Math.round((AXON_MIN_PX + (AXON_MAX_PX - AXON_MIN_PX) * clamp01(strength)) * 2) / 2;
}

/** How long a spike takes to run down the axon: a stronger axon conducts faster. */
export function travelMs(strength: number): number {
  return Math.round(TRAVEL_SLOW_MS + (TRAVEL_FAST_MS - TRAVEL_SLOW_MS) * clamp01(strength));
}

/** What the footer neuron says before it has fired. */
export const RESTING_NOTE = `Resting at ${REST_MV} mV.`;
export const REFRACTORY_NOTE = 'Refractory. Give it a moment.';

/** The footer's live line for how many spikes the visitor has fired. */
export function spikeNote(count: number): string {
  if (!Number.isFinite(count) || count < 1) return RESTING_NOTE;
  const spikes = Math.floor(count);
  if (spikes === 1) return '1 spike fired.';
  if (spikes % 100 === 0) return `${spikes} spikes. You may be part neuron.`;
  if (spikes % 10 === 0) return `${spikes} spikes. Fire together, wire together.`;
  return `${spikes} spikes fired.`;
}

/** The live line after a press: how charged the cell is, that it is recovering, or its spike count. */
export function pressNote(outcome: Outcome, state: NeuronState): string {
  if (outcome === 'refractory') return REFRACTORY_NOTE;
  if (outcome === 'fired') return spikeNote(state.spikes);
  return `${membraneMv(state.v)} mV. Threshold is ${THRESHOLD_MV} mV.`;
}

/** The rhythm is read from this many of the latest presses. */
export const RHYTHM_PRESSES = 5;
/** A gap this long ends the rhythm. */
export const RHYTHM_GAP_MS = 2000;

/** The fastest rhythm reported: no hand presses faster, though a script can. */
export const MAX_RATE_HZ = 99.9;

export type Band = 'delta' | 'theta' | 'alpha' | 'beta' | 'gamma';

/** Adds a press to the times the rhythm is read from, keeping only the run it belongs to. */
export function recordPress(times: readonly number[], now: number): number[] {
  const last = times[times.length - 1];
  const run = last !== undefined && now - last < RHYTHM_GAP_MS && now >= last ? times : [];
  return [...run, now].slice(-RHYTHM_PRESSES);
}

/**
 * How fast the visitor is pressing at `now`, in presses per second, from the
 * mean gap between the recorded presses (at most MAX_RATE_HZ). Null without
 * two presses, or once the last one is RHYTHM_GAP_MS old.
 */
export function pressRate(times: readonly number[], now: number): number | null {
  if (times.length < 2) return null;
  const first = times[0];
  const last = times[times.length - 1];
  if (!(last > first) || now - last >= RHYTHM_GAP_MS) return null;
  return Math.min(MAX_RATE_HZ, (1000 * (times.length - 1)) / (last - first));
}

/** The band of brain rhythms a frequency falls in. */
export function bandOf(hz: number): Band {
  if (hz < 4) return 'delta';
  if (hz < 8) return 'theta';
  if (hz < 13) return 'alpha';
  if (hz < 30) return 'beta';
  return 'gamma';
}

/** "6.2 Hz, a theta rhythm." */
export function rhythmNote(hz: number): string {
  const band = bandOf(hz);
  return `${hz.toFixed(1)} Hz, ${band === 'alpha' ? 'an' : 'a'} ${band} rhythm.`;
}

/** What the line under the status says while the cell waits. */
export const HINT_NOTE = 'Press twice a second or faster to fire it.';
/** The same line once a spike has reached the network behind the home hero. */
export const DELIVERED_NOTE = 'Your spikes reach the network at the top of the page.';
/** The same line in the focused view (src/components/network-focus.tsx). */
export const FOCUS_NOTE = 'Each spike enters the network from below.';

/** What the focused view says under its title. */
export const FOCUS_INTRO = 'Quiet until you fire it. Stimulate the neuron, or click a neuron in the network.';
/** The same line where motion is reduced: the network is drawn but nothing runs through it. */
export const FOCUS_STILL_INTRO = 'Motion is reduced on this device, so the network is shown at rest.';

/**
 * Sent on `window` for every spike, so a network on the page can take it
 * (the home hero's `NeuralBackdrop` does). A listener that shows the spike
 * calls `preventDefault()`, which is how the footer learns it arrived.
 */
export const FOOTER_SPIKE_EVENT = 'footer-neuron:spike';

export type FooterSpikeDetail = { strength: number };

/** Announces a spike. True when something on the page took it. */
export function sendSpike(strength: number): boolean {
  if (typeof window === 'undefined' || typeof CustomEvent !== 'function') return false;
  const event = new CustomEvent<FooterSpikeDetail>(FOOTER_SPIKE_EVENT, { detail: { strength }, cancelable: true });
  return !window.dispatchEvent(event);
}

/** Milliseconds of the past the membrane trace shows. */
export const TRACE_WINDOW_MS = 2500;
export const TRACE_WIDTH = 72;
export const TRACE_HEIGHT = 24;
/** Where a spike's peak is drawn, in units of `v` (threshold is 1). */
export const TRACE_PEAK = 2.2;
const TRACE_FLOOR = -0.5;
const TRACE_MARGIN = 1.5;

export type TraceSample = { at: number; v: number };

/** The height in the trace's viewBox at which potential `v` is drawn. */
export function traceY(v: number): number {
  const level = (Math.min(TRACE_PEAK, Math.max(TRACE_FLOOR, v)) - TRACE_FLOOR) / (TRACE_PEAK - TRACE_FLOOR);
  const y = TRACE_HEIGHT - TRACE_MARGIN - level * (TRACE_HEIGHT - 2 * TRACE_MARGIN);
  return Math.round(y * 100) / 100;
}

/** Drops the samples that have scrolled out of the window, keeping one before it so the line reaches the edge. */
export function trimTrace(samples: readonly TraceSample[], now: number): TraceSample[] {
  const start = now - TRACE_WINDOW_MS;
  let first = 0;
  while (first < samples.length - 1 && samples[first + 1].at <= start) first += 1;
  return samples.slice(first);
}

/** The trace as an SVG path: newest sample at the right edge, TRACE_WINDOW_MS ago at the left. */
export function tracePath(samples: readonly TraceSample[], now: number): string {
  return samples
    .map(({ at, v }, index) => {
      const x = Math.max(0, TRACE_WIDTH * (1 - (now - at) / TRACE_WINDOW_MS));
      return `${index === 0 ? 'M' : 'L'}${Math.round(x * 100) / 100} ${traceY(v)}`;
    })
    .join('');
}

/** The trace of a cell that has been resting for the whole window. */
export const FLAT_TRACE = `M0 ${traceY(0)}L${TRACE_WIDTH} ${traceY(0)}`;
