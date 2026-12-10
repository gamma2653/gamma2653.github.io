import { describe, expect, test } from '@rstest/core';
import {
  AXON_MAX_PX,
  AXON_MIN_PX,
  FLAT_TRACE,
  FOOTER_SPIKE_EVENT,
  KICK,
  LEAK_MS,
  MAX_RATE_HZ,
  REFRACTORY_MS,
  REFRACTORY_NOTE,
  RESET,
  RESTING_NOTE,
  RHYTHM_GAP_MS,
  RHYTHM_PRESSES,
  THRESHOLD,
  TRACE_HEIGHT,
  TRACE_PEAK,
  TRACE_WIDTH,
  TRACE_WINDOW_MS,
  TRAVEL_FAST_MS,
  TRAVEL_SLOW_MS,
  WIRING_FADE_MS,
  WIRING_GAIN,
  advance,
  axonWidth,
  bandOf,
  isQuiet,
  membraneMv,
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
  type NeuronState,
} from '../../src/lib/footer-neuron';

/** Presses at the given times, in order. Returns the last state and every outcome. */
function press(times: number[], from: NeuronState = restingNeuron()) {
  let state = from;
  const outcomes = times.map((at) => {
    const result = stimulate(state, at);
    state = result.state;
    return result.outcome;
  });
  return { state, outcomes };
}

/** Presses every `gap` ms for `duration` ms. */
function steady(gap: number, duration: number) {
  const times: number[] = [];
  for (let at = 0; at <= duration; at += gap) times.push(at);
  return press(times);
}

describe('the membrane', () => {
  test('one press charges it below threshold, and the charge leaks away', () => {
    const { state, outcomes } = press([0]);
    expect(outcomes).toEqual(['charged']);
    expect(state.v).toBeCloseTo(KICK);
    expect(state.spikes).toBe(0);
    expect(advance(state, LEAK_MS).v).toBeCloseTo(KICK / Math.E);
    expect(phaseOf(advance(state, 10 * LEAK_MS))).toBe('resting');
  });

  test('three quick presses fire it: it resets below rest, turns refractory and counts the spike', () => {
    const { state, outcomes } = press([0, 100, 200]);
    expect(outcomes).toEqual(['charged', 'charged', 'fired']);
    expect(state.v).toBe(RESET);
    expect(state.refractory).toBe(REFRACTORY_MS);
    expect(state.spikes).toBe(1);
    expect(phaseOf(state)).toBe('refractory');
  });

  test('slow presses never fire it, however many', () => {
    const slow = steady(1000, 60000);
    expect(slow.outcomes).not.toContain('fired');
    expect(slow.state.v).toBeLessThan(THRESHOLD);
  });

  test('two presses a second keep it firing', () => {
    expect(steady(500, 20000).state.spikes).toBeGreaterThan(3);
  });

  test('a refractory neuron ignores presses, then takes them again', () => {
    const fired = press([0, 0, 0]).state;
    const during = stimulate(fired, REFRACTORY_MS - 1);
    expect(during.outcome).toBe('refractory');
    expect(during.state.spikes).toBe(1);
    expect(during.state.v).toBeLessThan(0);
    const after = stimulate(fired, REFRACTORY_MS);
    expect(after.outcome).toBe('charged');
    expect(after.state.v).toBeCloseTo(RESET * Math.exp(-REFRACTORY_MS / LEAK_MS) + KICK);
  });

  test('recovers from below rest back to rest', () => {
    const fired = press([0, 0, 0]).state;
    expect(phaseOf(advance(fired, REFRACTORY_MS))).toBe('charged');
    const rested = advance(fired, 10 * LEAK_MS);
    expect(phaseOf(rested)).toBe('resting');
    expect(rested.refractory).toBe(0);
  });

  test('time never runs backwards', () => {
    const state = press([1000]).state;
    expect(advance(state, 500)).toBe(state);
    expect(advance(state, Number.NaN)).toBe(state);
  });

  test('is shown in millivolts: -70 at rest, -55 at threshold, -75 after a spike', () => {
    expect(membraneMv(0)).toBe(-70);
    expect(membraneMv(THRESHOLD)).toBe(-55);
    expect(membraneMv(RESET)).toBe(-75);
    expect(membraneMv(KICK)).toBe(-63);
  });
});

describe('the axon', () => {
  test('every spike adds a share of what is left, so it never passes 1', () => {
    const once = press([0, 0, 0]).state;
    expect(once.strength).toBeCloseTo(WIRING_GAIN);
    const often = steady(100, 60000).state;
    expect(often.spikes).toBeGreaterThan(50);
    expect(often.strength).toBeGreaterThan(0.75);
    expect(often.strength).toBeLessThanOrEqual(1);
  });

  test('weakens when it is left alone, until the neuron is quiet again', () => {
    const fired = press([0, 0, 0]).state;
    expect(isQuiet(fired)).toBe(false);
    expect(advance(fired, WIRING_FADE_MS).strength).toBeCloseTo(WIRING_GAIN / Math.E);
    expect(isQuiet(advance(fired, 10 * LEAK_MS))).toBe(false);
    expect(isQuiet(advance(fired, 10 * WIRING_FADE_MS))).toBe(true);
    expect(isQuiet(restingNeuron())).toBe(true);
  });

  test('is thicker and conducts faster the stronger it is', () => {
    expect(axonWidth(0)).toBe(AXON_MIN_PX);
    expect(axonWidth(1)).toBe(AXON_MAX_PX);
    expect(axonWidth(0.5)).toBe(2.5);
    expect(axonWidth(4)).toBe(AXON_MAX_PX);
    expect(axonWidth(Number.NaN)).toBe(AXON_MIN_PX);
    expect(travelMs(0)).toBe(TRAVEL_SLOW_MS);
    expect(travelMs(1)).toBe(TRAVEL_FAST_MS);
    expect(travelMs(0.5)).toBeLessThan(TRAVEL_SLOW_MS);
    expect(travelMs(0.5)).toBeGreaterThan(TRAVEL_FAST_MS);
    expect(travelMs(-2)).toBe(TRAVEL_SLOW_MS);
  });
});

describe('spikeNote', () => {
  test('rests before the first spike', () => {
    expect(RESTING_NOTE).toBe('Resting at -70 mV.');
    expect(spikeNote(0)).toBe(RESTING_NOTE);
    expect(spikeNote(-3)).toBe(RESTING_NOTE);
    expect(spikeNote(Number.NaN)).toBe(RESTING_NOTE);
  });

  test('counts spikes, in the singular for one', () => {
    expect(spikeNote(1)).toBe('1 spike fired.');
    expect(spikeNote(2)).toBe('2 spikes fired.');
    expect(spikeNote(11)).toBe('11 spikes fired.');
  });

  test('has a line every 10 spikes and another every 100', () => {
    expect(spikeNote(10)).toBe('10 spikes. Fire together, wire together.');
    expect(spikeNote(30)).toBe('30 spikes. Fire together, wire together.');
    expect(spikeNote(100)).toBe('100 spikes. You may be part neuron.');
    expect(spikeNote(200)).toBe('200 spikes. You may be part neuron.');
  });
});

describe('pressNote', () => {
  test('says how charged it is, that it is recovering, or how many spikes it has fired', () => {
    const charged = stimulate(restingNeuron(), 0);
    expect(pressNote(charged.outcome, charged.state)).toBe('-63 mV. Threshold is -55 mV.');
    const fired = press([0, 0, 0]).state;
    expect(pressNote('fired', fired)).toBe('1 spike fired.');
    expect(pressNote('refractory', fired)).toBe(REFRACTORY_NOTE);
  });
});

describe('the rhythm', () => {
  test('is read from the latest presses of one run', () => {
    let times: number[] = [];
    for (let at = 0; at < 10 * 200; at += 200) times = recordPress(times, at);
    expect(times).toHaveLength(RHYTHM_PRESSES);
    expect(times[times.length - 1]).toBe(1800);
    expect(pressRate(times, 1800)).toBeCloseTo(5);
  });

  test('starts over after a long gap, or when the clock goes back', () => {
    expect(recordPress([0, 200], 200 + RHYTHM_GAP_MS)).toEqual([200 + RHYTHM_GAP_MS]);
    expect(recordPress([0, 200], 100)).toEqual([100]);
  });

  test('has no rate for one press, presses at the same instant, or once the run is old', () => {
    expect(pressRate([], 0)).toBeNull();
    expect(pressRate([100], 100)).toBeNull();
    expect(pressRate([100, 100], 100)).toBeNull();
    expect(pressRate([0, 250], 250 + RHYTHM_GAP_MS - 1)).toBeCloseTo(4);
    expect(pressRate([0, 250], 250 + RHYTHM_GAP_MS)).toBeNull();
  });

  test('is never reported faster than MAX_RATE_HZ', () => {
    expect(pressRate([0, 0.001, 0.002], 1)).toBe(MAX_RATE_HZ);
  });

  test('falls in the band of brain rhythms with that frequency', () => {
    expect(bandOf(1.5)).toBe('delta');
    expect(bandOf(4)).toBe('theta');
    expect(bandOf(7.9)).toBe('theta');
    expect(bandOf(10)).toBe('alpha');
    expect(bandOf(13)).toBe('beta');
    expect(bandOf(29.9)).toBe('beta');
    expect(bandOf(40)).toBe('gamma');
  });

  test('is described with its frequency and band', () => {
    expect(rhythmNote(6.24)).toBe('6.2 Hz, a theta rhythm.');
    expect(rhythmNote(10)).toBe('10.0 Hz, an alpha rhythm.');
    expect(rhythmNote(2)).toBe('2.0 Hz, a delta rhythm.');
  });
});

describe('sendSpike', () => {
  test('tells the page about the spike, and says whether anything took it', () => {
    const seen: number[] = [];
    const watch = (event: Event) => seen.push((event as CustomEvent<{ strength: number }>).detail.strength);
    const take = (event: Event) => event.preventDefault();
    window.addEventListener(FOOTER_SPIKE_EVENT, watch);
    try {
      expect(sendSpike(0.25)).toBe(false);
      window.addEventListener(FOOTER_SPIKE_EVENT, take);
      expect(sendSpike(0.5)).toBe(true);
      expect(seen).toEqual([0.25, 0.5]);
    } finally {
      window.removeEventListener(FOOTER_SPIKE_EVENT, watch);
      window.removeEventListener(FOOTER_SPIKE_EVENT, take);
    }
  });
});

describe('the trace', () => {
  test('draws rest low, threshold above it and a spike at the top, inside the box', () => {
    expect(traceY(0)).toBeGreaterThan(traceY(THRESHOLD));
    expect(traceY(THRESHOLD)).toBeGreaterThan(traceY(TRACE_PEAK));
    expect(traceY(RESET)).toBeGreaterThan(traceY(0));
    expect(traceY(TRACE_PEAK)).toBeGreaterThanOrEqual(0);
    expect(traceY(99)).toBe(traceY(TRACE_PEAK));
    expect(traceY(-99)).toBeLessThanOrEqual(TRACE_HEIGHT);
  });

  test('runs from the oldest sample on the left to now on the right', () => {
    const now = 5000;
    const path = tracePath(
      [
        { at: now - TRACE_WINDOW_MS, v: 0 },
        { at: now - TRACE_WINDOW_MS / 2, v: THRESHOLD },
        { at: now, v: 0 },
      ],
      now,
    );
    expect(path).toBe(`M0 ${traceY(0)}L${TRACE_WIDTH / 2} ${traceY(THRESHOLD)}L${TRACE_WIDTH} ${traceY(0)}`);
    expect(tracePath([], now)).toBe('');
    expect(FLAT_TRACE).toBe(`M0 ${traceY(0)}L${TRACE_WIDTH} ${traceY(0)}`);
  });

  test('a sample older than the window is drawn at the left edge', () => {
    expect(tracePath([{ at: 0, v: 0 }], 10 * TRACE_WINDOW_MS)).toBe(`M0 ${traceY(0)}`);
  });

  test('forgets what has scrolled out, keeping one sample to reach the edge', () => {
    const now = 10000;
    const start = now - TRACE_WINDOW_MS;
    const samples = [start - 300, start - 200, start - 100, start + 50, now].map((at) => ({ at, v: 0 }));
    expect(trimTrace(samples, now).map(({ at }) => at)).toEqual([start - 100, start + 50, now]);
    expect(trimTrace([], now)).toEqual([]);
    expect(trimTrace([{ at: 0, v: 0 }], now)).toHaveLength(1);
  });
});
