import { describe, expect, test } from '@rstest/core';
import {
  ANCHOR,
  EASE_MS,
  GLOW_MS,
  MAX_EXCITE,
  MAX_NODES,
  MAX_SPIKES,
  MAX_STEP_MS,
  MAX_VOLLEY,
  NODE_SPACING,
  POINTER_PUSH,
  QUIET_GAIN,
  QUIET_SPIKE_SPEED,
  REFRACTORY_MS,
  SPIKE_SPEED,
  STILL_SPIKE_PROGRESS,
  VOLLEY_LIFT,
  anchorOf,
  createField,
  createRandom,
  excite,
  fire,
  nearestNeuron,
  nodeCountFor,
  spikePosition,
  stillFrame,
  step,
  stimulate,
  volley,
  volleySize,
  type Field,
} from '../../src/lib/neural-field';

/** Never below NOISE_RATE * dt: no random kicks, so the dynamics are exact. */
const quiet = () => 0.99;

/** Two neurons 100 px apart on one connection of weight 0.4. */
function twoNeurons(): Field {
  const neuron = (x: number) => ({ x, y: 0, dx: 0, dy: 0, v: 0, refractory: 0, glow: 0, wave: 0 });
  return {
    width: 100,
    height: 1,
    neurons: [neuron(0), neuron(100)],
    synapses: [{ a: 0, b: 1, length: 100, weight: 0.4 }],
    links: [[0], [0]],
    spikes: [],
    random: quiet,
    quiet: false,
    waves: 0,
  };
}

function run(field: Field, ms: number, pointer: { x: number; y: number } | null = null) {
  for (let elapsed = 0; elapsed < ms; elapsed += 16) step(field, 16, pointer);
}

describe('createRandom', () => {
  test('repeats for the same seed and stays in [0, 1)', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const values = Array.from({ length: 200 }, () => a());
    expect(values).toEqual(Array.from({ length: 200 }, () => b()));
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(createRandom(43)()).not.toBe(createRandom(42)());
  });
});

describe('nodeCountFor', () => {
  test('is one neuron per NODE_SPACING square', () => {
    expect(nodeCountFor(NODE_SPACING * 4, NODE_SPACING * 3)).toBe(12);
  });

  test('is capped at MAX_NODES however large the field', () => {
    expect(nodeCountFor(4000, 4000)).toBe(MAX_NODES);
  });

  test('is 0 for an empty or invalid size', () => {
    expect(nodeCountFor(0, 500)).toBe(0);
    expect(nodeCountFor(500, -1)).toBe(0);
    expect(nodeCountFor(Number.NaN, 500)).toBe(0);
  });
});

describe('createField', () => {
  test('places nodeCountFor neurons inside the field', () => {
    const field = createField(900, 520, 1);
    expect(field.neurons).toHaveLength(nodeCountFor(900, 520));
    for (const neuron of field.neurons) {
      expect(neuron.x).toBeGreaterThan(0);
      expect(neuron.x).toBeLessThan(900);
      expect(neuron.y).toBeGreaterThan(0);
      expect(neuron.y).toBeLessThan(520);
      expect(neuron.v).toBeLessThan(1);
    }
  });

  test('is the same for the same seed and different for another', () => {
    const a = createField(700, 400, 7);
    const b = createField(700, 400, 7);
    expect(a.neurons).toEqual(b.neurons);
    expect(a.synapses).toEqual(b.synapses);
    expect(createField(700, 400, 8).neurons).not.toEqual(a.neurons);
  });

  test('connects every neuron, once per pair, and indexes the links both ways', () => {
    const field = createField(800, 500, 3);
    const pairs = field.synapses.map(({ a, b }) => `${a}-${b}`);
    expect(new Set(pairs).size).toBe(pairs.length);
    field.synapses.forEach((synapse, index) => {
      expect(synapse.a).toBeLessThan(synapse.b);
      expect(synapse.length).toBeGreaterThan(0);
      expect(field.links[synapse.a]).toContain(index);
      expect(field.links[synapse.b]).toContain(index);
    });
    for (const links of field.links) expect(links.length).toBeGreaterThan(0);
  });

  test('an empty size gives an empty field', () => {
    const field = createField(0, 0, 1);
    expect(field.neurons).toEqual([]);
    expect(field.synapses).toEqual([]);
    expect(anchorOf(field)).toBe(-1);
  });
});

describe('nearestNeuron and anchorOf', () => {
  test('find the nearest neuron, within reach when one is given', () => {
    const field = twoNeurons();
    expect(nearestNeuron(field, { x: 70, y: 0 })).toBe(1);
    expect(nearestNeuron(field, { x: 300, y: 0 }, 50)).toBe(-1);
  });

  test('the anchor is the neuron nearest to ANCHOR', () => {
    const field = createField(800, 500, 5);
    expect(anchorOf(field)).toBe(nearestNeuron(field, { x: 800 * ANCHOR.x, y: 500 * ANCHOR.y }));
  });
});

describe('step', () => {
  test('a quiet neuron settles at half of threshold', () => {
    const field = twoNeurons();
    field.neurons[0].v = 0.9;
    run(field, 4000);
    expect(field.neurons[0].v).toBeCloseTo(0.5, 2);
    expect(field.neurons[0].glow).toBe(0);
  });

  test('firing resets the neuron, makes it glow and sends a spike along each connection', () => {
    const field = twoNeurons();
    field.neurons[0].v = 0.8;
    fire(field, 0);
    expect(field.neurons[0]).toMatchObject({ v: 0, refractory: REFRACTORY_MS, glow: 1 });
    expect(field.spikes).toEqual([{ synapse: 0, from: 0, travelled: 0, wave: 0 }]);
  });

  test('a refractory neuron integrates nothing, and its glow fades over GLOW_MS', () => {
    const field = twoNeurons();
    fire(field, 0);
    step(field, 50);
    expect(field.neurons[0].v).toBe(0);
    expect(field.neurons[0].refractory).toBe(REFRACTORY_MS - 50);
    expect(field.neurons[0].glow).toBeCloseTo(1 - 50 / GLOW_MS, 5);
    run(field, GLOW_MS);
    expect(field.neurons[0].glow).toBe(0);
  });

  test('spikes travel at SPIKE_SPEED and are drawn between the two neurons', () => {
    const field = twoNeurons();
    fire(field, 0);
    step(field, 50);
    expect(field.spikes[0].travelled).toBeCloseTo(SPIKE_SPEED * 50, 5);
    expect(spikePosition(field, field.spikes[0])).toEqual({ x: SPIKE_SPEED * 50, y: 0 });
  });

  test('a long pause is taken as one MAX_STEP_MS step, and a bad step as none', () => {
    const field = twoNeurons();
    fire(field, 0);
    step(field, 10_000);
    expect(field.spikes[0].travelled).toBeCloseTo(SPIKE_SPEED * MAX_STEP_MS, 5);
    step(field, -5);
    step(field, Number.NaN);
    expect(field.spikes[0].travelled).toBeCloseTo(SPIKE_SPEED * MAX_STEP_MS, 5);
  });

  test('an arriving spike adds its weight to the neuron at the other end', () => {
    const field = twoNeurons();
    const control = twoNeurons();
    fire(field, 0);
    while (field.spikes.length > 0) {
      step(field, 16);
      step(control, 16);
    }
    const lift = field.neurons[1].v - control.neurons[1].v;
    expect(lift).toBeGreaterThan(0.3);
    expect(lift).toBeLessThanOrEqual(0.4);
  });

  test('an arriving spike does nothing to a refractory neuron', () => {
    const field = twoNeurons();
    const control = twoNeurons();
    field.neurons[1].refractory = 5000;
    control.neurons[1].refractory = 5000;
    fire(field, 0);
    while (field.spikes.length > 0) {
      step(field, 16);
      step(control, 16);
    }
    expect(field.neurons[1].v).toBe(control.neurons[1].v);
  });

  test('the pointer drives the neuron under it past threshold, but not one far away', () => {
    const field = twoNeurons();
    field.neurons[0].v = 0.5;
    field.neurons[1].v = 0.5;
    run(field, 600, { x: 0, y: 0 });
    expect(field.neurons[0].refractory).toBeGreaterThan(0);
    expect(field.neurons[1].refractory).toBe(0);
    expect(field.neurons[1].v).toBeLessThan(1);
  });

  test('the pointer pushes a nearby neuron aside, and it returns home without one', () => {
    const field = twoNeurons();
    run(field, EASE_MS * 10, { x: -70, y: 0 });
    // Half-way into POINTER_RADIUS (140): pushed half of POINTER_PUSH, away from the pointer.
    expect(field.neurons[0].dx).toBeCloseTo(POINTER_PUSH / 2, 1);
    expect(field.neurons[0].dy).toBe(0);
    run(field, EASE_MS * 10);
    expect(field.neurons[0].dx).toBeCloseTo(0, 1);
  });

  test('never holds more than MAX_SPIKES spikes', () => {
    const field = twoNeurons();
    field.spikes = Array.from({ length: MAX_SPIKES }, () => ({ synapse: 0, from: 1, travelled: 0 }));
    fire(field, 0);
    expect(field.spikes).toHaveLength(MAX_SPIKES);
  });
});

describe('stimulate and excite', () => {
  test('a tap fires the nearest neuron within reach', () => {
    const field = twoNeurons();
    expect(stimulate(field, { x: 90, y: 10 })).toBe(1);
    expect(field.neurons[1].glow).toBe(1);
    expect(field.neurons[0].glow).toBe(0);
  });

  test('a tap far from every neuron, or on a refractory one, fires nothing', () => {
    const field = twoNeurons();
    expect(stimulate(field, { x: 50, y: 400 })).toBe(-1);
    field.neurons[0].refractory = 100;
    expect(stimulate(field, { x: 0, y: 0 })).toBe(-1);
    expect(field.spikes).toEqual([]);
  });

  test('excite lifts every neuron that can integrate, by at most MAX_EXCITE', () => {
    const field = twoNeurons();
    field.neurons[1].refractory = 100;
    excite(field, 0.1);
    expect(field.neurons[0].v).toBeCloseTo(0.1, 5);
    expect(field.neurons[1].v).toBe(0);
    excite(field, 5);
    expect(field.neurons[0].v).toBeCloseTo(0.1 + MAX_EXCITE, 5);
    excite(field, -1);
    expect(field.neurons[0].v).toBeCloseTo(0.1 + MAX_EXCITE, 5);
  });
});

describe('stillFrame', () => {
  test('catches the anchor mid-burst, with its spikes part-way along each connection', () => {
    const field = createField(800, 500, 2653);
    stillFrame(field);
    const anchor = anchorOf(field);
    expect(field.neurons[anchor].glow).toBe(1);
    const burst = field.spikes.filter((spike) => spike.from === anchor);
    expect(burst.length).toBe(field.links[anchor].length);
    for (const spike of burst) {
      const { length } = field.synapses[spike.synapse];
      expect(spike.travelled).toBeCloseTo(length * STILL_SPIKE_PROGRESS, 5);
    }
  });

  test('is the same frame every time for the same seed and size', () => {
    const a = createField(640, 420, 2653);
    const b = createField(640, 420, 2653);
    stillFrame(a);
    stillFrame(b);
    expect(a.neurons).toEqual(b.neurons);
    expect(a.spikes).toEqual(b.spikes);
  });

  test('leaves an empty field alone', () => {
    const field = createField(0, 0, 1);
    expect(() => stillFrame(field)).not.toThrow();
    expect(field.spikes).toEqual([]);
  });
});

describe('volley', () => {
  test('its size grows with the strength, from one neuron to MAX_VOLLEY', () => {
    expect(volleySize(0)).toBe(1);
    expect(volleySize(0.5)).toBe(1 + Math.round((MAX_VOLLEY - 1) / 2));
    expect(volleySize(1)).toBe(MAX_VOLLEY);
    expect(volleySize(7)).toBe(MAX_VOLLEY);
    expect(volleySize(-1)).toBe(1);
    expect(volleySize(Number.NaN)).toBe(1);
  });

  test('fires that many of the lowest neurons and lifts the rest', () => {
    const field = createField(600, 400, 7);
    field.neurons.forEach((neuron) => (neuron.v = 0.1));
    const fired = volley(field, 2);
    expect(fired).toHaveLength(2);
    expect(new Set(fired).size).toBe(2);
    const byHeight = field.neurons.map((neuron) => neuron.y).sort((p, q) => q - p);
    for (const index of fired) {
      expect(field.neurons[index].y).toBeGreaterThanOrEqual(byHeight[5]);
      expect(field.neurons[index].glow).toBe(1);
      expect(field.neurons[index].refractory).toBe(REFRACTORY_MS);
    }
    field.neurons.forEach((neuron, index) => {
      if (!fired.includes(index)) expect(neuron.v).toBeCloseTo(0.1 + VOLLEY_LIFT);
    });
    expect(field.spikes.length).toBe(fired.reduce((total, index) => total + field.links[index].length, 0));
  });

  test('never fires more than MAX_VOLLEY, a refractory neuron, or anything for no count', () => {
    const field = createField(600, 400, 7);
    expect(volley(field, 99)).toHaveLength(MAX_VOLLEY);
    const resting = createField(600, 400, 7);
    expect(volley(resting, 0)).toEqual([]);
    expect(volley(resting, Number.NaN)).toEqual([]);
    expect(resting.spikes).toHaveLength(0);
    const tired = twoNeurons();
    tired.neurons[0].refractory = 100;
    expect(volley(tired, 2)).toEqual([1]);
    expect(volley(createField(0, 0, 7), 2)).toEqual([]);
  });

  test('is the same volley for the same seed', () => {
    expect(volley(createField(600, 400, 7), 3)).toEqual(volley(createField(600, 400, 7), 3));
  });
});

describe('a quiet field', () => {
  /** Steps the field, counting how often each neuron fires. */
  function watch(field: Field, ms: number): number[] {
    const fired = field.neurons.map(() => 0);
    let glow = field.neurons.map((neuron) => neuron.glow);
    for (let elapsed = 0; elapsed < ms; elapsed += 16) {
      step(field, 16);
      field.neurons.forEach((neuron, index) => {
        if (neuron.glow > glow[index]) fired[index] += 1;
      });
      glow = field.neurons.map((neuron) => neuron.glow);
    }
    return fired;
  }
  const total = (counts: number[]) => counts.reduce((sum, count) => sum + count, 0);

  test('makes no activity of its own, where the same field left to itself does', () => {
    const still = createField(900, 600, 7, true);
    expect(total(watch(still, 30_000))).toBe(0);
    expect(still.spikes).toHaveLength(0);

    const lively = createField(900, 600, 7);
    expect(total(watch(lively, 30_000))).toBeGreaterThan(0);
  });

  test('carries a volley through the field as one wave that ends', () => {
    const field = createField(900, 600, 7, true);
    watch(field, 3000);
    const entered = volley(field, 2);
    expect(entered).toHaveLength(2);
    expect(field.waves).toBe(1);
    const fired = watch(field, 30_000);
    // It reaches well beyond the neurons the volley fired, and no neuron fires twice in one wave.
    expect(fired.filter((count) => count > 0).length).toBeGreaterThan(field.neurons.length / 3);
    expect(Math.max(...fired)).toBe(1);
    // Then it is over: nothing travelling, nothing glowing, and it stays that way.
    expect(field.spikes).toHaveLength(0);
    expect(total(watch(field, 5000))).toBe(0);
  });

  test('a later wave passes through neurons an earlier one fired', () => {
    const field = createField(900, 600, 7, true);
    watch(field, 3000);
    volley(field, 1);
    const first = total(watch(field, 30_000));
    volley(field, 1);
    expect(field.waves).toBe(2);
    expect(total(watch(field, 30_000))).toBeGreaterThan(0);
    expect(first).toBeGreaterThan(0);
  });

  test('a tap starts a wave too', () => {
    const field = createField(900, 600, 7, true);
    watch(field, 3000);
    const { x, y } = field.neurons[0];
    expect(stimulate(field, { x, y })).toBe(0);
    expect(field.neurons[0].wave).toBe(1);
    expect(total(watch(field, 30_000))).toBeGreaterThan(0);
  });

  test('a spike travels faster and delivers more than in a field with its own activity', () => {
    const field = { ...twoNeurons(), quiet: true };
    field.neurons[1].v = 0.5;
    fire(field, 0, 1);
    step(field, 50);
    expect(field.spikes[0].travelled).toBeCloseTo(QUIET_SPIKE_SPEED * 50);
    expect(QUIET_SPIKE_SPEED).toBeGreaterThan(SPIKE_SPEED);
    // 0.5 + 0.4 * QUIET_GAIN reaches threshold, so the neuron at the far end fires in wave 1.
    expect(0.5 + 0.4 * QUIET_GAIN).toBeGreaterThanOrEqual(1);
    run(field, 400);
    expect(field.neurons[1].wave).toBe(1);
  });

  test('outside a quiet field nothing is numbered', () => {
    const field = createField(900, 600, 7);
    volley(field, 2);
    expect(field.waves).toBe(0);
    expect(field.spikes.every((spike) => spike.wave === 0)).toBe(true);
  });
});
