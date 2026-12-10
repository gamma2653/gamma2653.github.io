/**
 * The home page backdrop: a small field of leaky integrate-and-fire neurons,
 * a nod to the spiking networks of SpikeServe. Neurons idle below threshold,
 * fire now and then, and send spikes along their connections; a spike that
 * arrives pushes its neighbour toward firing, so small cascades run across
 * the field. The pointer excites the neurons near it and nudges them aside.
 * The same field, made quiet, is the network of the footer's focused view
 * (src/components/network-focus.tsx).
 *
 * Everything here is pure: all randomness comes from `field.random`, so a
 * field is the same for the same seed (the reduced-motion still frame never
 * changes) and the dynamics can be tested. Drawing lives in
 * src/components/neural-backdrop.tsx.
 *
 * Units: CSS pixels and milliseconds.
 */

export type Point = { x: number; y: number };

export type Neuron = {
  /** Home position. */
  x: number;
  y: number;
  /** Current displacement from home (the pointer pushes neurons aside). */
  dx: number;
  dy: number;
  /** Membrane potential; the neuron fires when it reaches THRESHOLD. */
  v: number;
  /** Milliseconds left before it integrates again. */
  refractory: number;
  /** 1 just after firing, fading to 0 over GLOW_MS. */
  glow: number;
  /** The latest wave this neuron fired in (quiet fields only; see `Field.waves`). */
  wave: number;
};

/** An undirected connection; a spike travels along it away from the neuron that fired. */
export type Synapse = { a: number; b: number; length: number; weight: number };

/** `wave` is the wave the spike belongs to in a quiet field, and 0 otherwise. */
export type Spike = { synapse: number; from: number; travelled: number; wave: number };

export type Field = {
  width: number;
  height: number;
  neurons: Neuron[];
  synapses: Synapse[];
  /** Indices of the synapses touching each neuron. */
  links: number[][];
  spikes: Spike[];
  random: () => number;
  /**
   * A quiet field makes no activity of its own: no random kicks, and no
   * neuron fires unless a tap or a volley fires it or a spike from one of
   * those reaches it. Each tap or volley starts a wave, and a neuron fires
   * at most once per wave, so a wave spreads out through the field and ends
   * instead of echoing round its loops.
   */
  quiet: boolean;
  /** How many waves a quiet field has carried; the latest wave's number. */
  waves: number;
};

/** Most neurons a field ever holds, whatever its size. */
export const MAX_NODES = 72;
/** One neuron per square of this side. */
export const NODE_SPACING = 72;
/** How far a neuron may sit from the centre of its grid cell, as a fraction of the cell. */
export const JITTER = 0.35;
/** Each neuron connects to this many of its nearest neighbours. */
export const NEIGHBOURS = 3;
export const WEIGHT_MIN = 0.3;
export const WEIGHT_MAX = 0.55;

export const THRESHOLD = 1;
export const LEAK_MS = 400;
/** Constant drive that settles a quiet neuron at half of threshold. */
export const RESTING_DRIVE = 0.5 / LEAK_MS;
/** Random kicks per neuron per millisecond (about one every 3 s). */
export const NOISE_RATE = 0.0003;
export const KICK_MIN = 0.15;
export const KICK_MAX = 0.6;
export const REFRACTORY_MS = 700;
export const GLOW_MS = 650;
/** Pixels a spike travels per millisecond. */
export const SPIKE_SPEED = 0.12;
export const MAX_SPIKES = 160;

export const POINTER_RADIUS = 140;
/** Drive right under the pointer: enough to lift a neuron past threshold. */
export const POINTER_GAIN = 0.8 / LEAK_MS;
/** Most a neuron is pushed aside by the pointer, in pixels. */
export const POINTER_PUSH = 8;
/** Time constant of a neuron easing toward where the pointer pushes it. */
export const EASE_MS = 160;
/** A tap fires the nearest neuron within this distance. */
export const STIMULUS_REACH = 120;
/** Most potential one call to `excite` adds. */
export const MAX_EXCITE = 0.3;
/** Most neurons one volley from the footer fires. */
export const MAX_VOLLEY = 4;
/** Potential a volley adds to every neuron it does not fire, so the burst spreads. */
export const VOLLEY_LIFT = 0.2;
/** Longest step taken at once, so a stalled tab never jumps. */
export const MAX_STEP_MS = 64;
/** A spike in a quiet field delivers this many times its weight, so a wave carries well beyond its first neurons. */
export const QUIET_GAIN = 1.6;
/** Pixels a spike travels per millisecond in a quiet field: a wave crosses in a few seconds. */
export const QUIET_SPIKE_SPEED = 0.3;

/** Where the opening spike and the still frame's burst start, as fractions of the field. */
export const ANCHOR = { x: 0.55, y: 0.7 };
export const STILL_SETTLE_MS = 3000;
/** How far along its connections the still frame shows the burst. */
export const STILL_SPIKE_PROGRESS = 0.45;

/** Mulberry32: a small, fast, seeded generator of numbers in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How many neurons a field of this size holds. */
export function nodeCountFor(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return 0;
  return Math.min(MAX_NODES, Math.floor((width * height) / (NODE_SPACING * NODE_SPACING)));
}

/**
 * Scatters neurons over a jittered grid (one per cell, in random cells) and
 * connects each to its nearest neighbours.
 */
export function createField(width: number, height: number, seed: number, quiet = false): Field {
  const random = createRandom(seed);
  const count = nodeCountFor(width, height);
  const neurons: Neuron[] = [];

  if (count > 0) {
    const columns = Math.max(1, Math.round(Math.sqrt((count * width) / height)));
    const rows = Math.max(1, Math.ceil(count / columns));
    const cellWidth = width / columns;
    const cellHeight = height / rows;
    const cells = Array.from({ length: columns * rows }, (_, index) => index);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (const cell of cells.slice(0, count)) {
      const column = cell % columns;
      const row = Math.floor(cell / columns);
      neurons.push({
        x: (column + 0.5 + (random() - 0.5) * 2 * JITTER) * cellWidth,
        y: (row + 0.5 + (random() - 0.5) * 2 * JITTER) * cellHeight,
        dx: 0,
        dy: 0,
        v: random() * 0.5,
        refractory: 0,
        glow: 0,
        wave: 0,
      });
    }
  }

  const synapses: Synapse[] = [];
  const links: number[][] = neurons.map(() => []);
  const seen = new Set<number>();
  neurons.forEach((neuron, i) => {
    const nearest = neurons
      .map((other, j) => ({ j, distance: Math.hypot(other.x - neuron.x, other.y - neuron.y) }))
      .filter(({ j }) => j !== i)
      .sort((p, q) => p.distance - q.distance)
      .slice(0, NEIGHBOURS);
    for (const { j, distance } of nearest) {
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = a * neurons.length + b;
      if (seen.has(key)) continue;
      seen.add(key);
      links[a].push(synapses.length);
      links[b].push(synapses.length);
      synapses.push({ a, b, length: distance, weight: WEIGHT_MIN + random() * (WEIGHT_MAX - WEIGHT_MIN) });
    }
  });

  return { width, height, neurons, synapses, links, spikes: [], random, quiet, waves: 0 };
}

/** Index of the neuron whose home is nearest to `point` within `reach`, or -1. */
export function nearestNeuron(field: Field, point: Point, reach = Infinity): number {
  let best = -1;
  let bestDistance = reach;
  field.neurons.forEach((neuron, index) => {
    const distance = Math.hypot(neuron.x - point.x, neuron.y - point.y);
    if (distance <= bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** The neuron the opening spike and the still frame's burst start from, or -1 in an empty field. */
export function anchorOf(field: Field): number {
  return nearestNeuron(field, { x: field.width * ANCHOR.x, y: field.height * ANCHOR.y });
}

/** Fires a neuron: it resets, glows and sends a spike along each of its connections. `wave` is the wave it fires in (quiet fields). */
export function fire(field: Field, index: number, wave = 0): void {
  const neuron = field.neurons[index];
  if (!neuron) return;
  neuron.v = 0;
  neuron.refractory = REFRACTORY_MS;
  neuron.glow = 1;
  neuron.wave = wave;
  for (const synapse of field.links[index]) {
    if (field.spikes.length >= MAX_SPIKES) break;
    field.spikes.push({ synapse, from: index, travelled: 0, wave });
  }
}

/** The number of a new wave in a quiet field; 0 in any other. */
function nextWave(field: Field): number {
  if (!field.quiet) return 0;
  field.waves += 1;
  return field.waves;
}

/** A tap or click: fires the nearest neuron within reach. Returns its index, or -1. */
export function stimulate(field: Field, point: Point): number {
  const index = nearestNeuron(field, point, STIMULUS_REACH);
  if (index < 0 || field.neurons[index].refractory > 0) return -1;
  fire(field, index, nextWave(field));
  return index;
}

/** Scrolling: lifts every neuron that can integrate by `amount` (at most MAX_EXCITE). */
export function excite(field: Field, amount: number): void {
  if (!(amount > 0)) return;
  const lift = Math.min(MAX_EXCITE, amount);
  for (const neuron of field.neurons) {
    if (neuron.refractory <= 0) neuron.v += lift;
  }
}

/** How many neurons a volley of this strength (0 to 1) fires: one, up to MAX_VOLLEY. */
export function volleySize(strength: number): number {
  const share = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 0;
  return 1 + Math.round(share * (MAX_VOLLEY - 1));
}

/**
 * A volley arriving from below the field (the footer's neuron sends one per
 * spike): fires up to `count` of the lowest neurons that can fire, chosen at
 * random among the lowest few so volleys differ, and lifts the rest a little.
 * Returns the indices fired.
 */
export function volley(field: Field, count: number): number[] {
  const wanted = Math.min(MAX_VOLLEY, Math.floor(count));
  if (!(wanted > 0)) return [];
  const lowest = field.neurons
    .map((neuron, index) => ({ index, y: neuron.y, ready: neuron.refractory <= 0 }))
    .filter(({ ready }) => ready)
    .sort((p, q) => q.y - p.y)
    .slice(0, wanted * 3)
    .map(({ index }) => index);
  const fired: number[] = [];
  while (fired.length < wanted && lowest.length > 0) {
    const [index] = lowest.splice(Math.floor(field.random() * lowest.length), 1);
    fired.push(index);
  }
  excite(field, VOLLEY_LIFT);
  const wave = nextWave(field);
  for (const index of fired) fire(field, index, wave);
  return fired;
}

/**
 * Advances the field by `dtMs` (capped at MAX_STEP_MS). Spikes travel and
 * deliver their weight; neurons leak, take their drive, random kicks and the
 * pointer's input, and fire at threshold. `pointer` is in field coordinates,
 * or null when there is none. A quiet field takes no random kicks and fires
 * only as its waves pass (see `Field.quiet`).
 */
export function step(field: Field, dtMs: number, pointer: Point | null = null): void {
  const dt = Math.min(dtMs, MAX_STEP_MS);
  if (!(dt > 0)) return;
  const { neurons, synapses, random, quiet } = field;

  const speed = quiet ? QUIET_SPIKE_SPEED : SPIKE_SPEED;
  const travelling: Spike[] = [];
  const arrivals: { index: number; wave: number }[] = [];
  for (const spike of field.spikes) {
    const synapse = synapses[spike.synapse];
    spike.travelled += speed * dt;
    if (spike.travelled < synapse.length) {
      travelling.push(spike);
      continue;
    }
    const index = synapse.a === spike.from ? synapse.b : synapse.a;
    const target = neurons[index];
    if (target.refractory > 0) continue;
    if (!quiet) {
      target.v += synapse.weight;
      continue;
    }
    // A quiet field: the neuron fires in the wave of the spike that brings it to threshold, once per wave.
    if (target.wave >= spike.wave) continue;
    target.v += synapse.weight * QUIET_GAIN;
    if (target.v >= THRESHOLD) arrivals.push({ index, wave: spike.wave });
  }
  field.spikes = travelling;
  for (const { index, wave } of arrivals) {
    if (neurons[index].wave < wave) fire(field, index, wave);
  }

  const ease = 1 - Math.exp(-dt / EASE_MS);
  const firing: number[] = [];
  neurons.forEach((neuron, index) => {
    let input = 0;
    let pushX = 0;
    let pushY = 0;
    if (pointer) {
      const offsetX = neuron.x - pointer.x;
      const offsetY = neuron.y - pointer.y;
      const distance = Math.hypot(offsetX, offsetY);
      if (distance < POINTER_RADIUS) {
        const near = 1 - distance / POINTER_RADIUS;
        input = POINTER_GAIN * near;
        if (distance > 0) {
          pushX = (offsetX / distance) * POINTER_PUSH * near;
          pushY = (offsetY / distance) * POINTER_PUSH * near;
        }
      }
    }
    neuron.dx += (pushX - neuron.dx) * ease;
    neuron.dy += (pushY - neuron.dy) * ease;
    neuron.glow = Math.max(0, neuron.glow - dt / GLOW_MS);

    if (neuron.refractory > 0) {
      neuron.refractory = Math.max(0, neuron.refractory - dt);
      return;
    }
    neuron.v += (RESTING_DRIVE + input - neuron.v / LEAK_MS) * dt;
    if (!quiet && random() < NOISE_RATE * dt) neuron.v += KICK_MIN + random() * (KICK_MAX - KICK_MIN);
    if (!quiet && neuron.v >= THRESHOLD) firing.push(index);
  });
  for (const index of firing) fire(field, index);
}

/** Where a spike is drawn: between the two neurons, as they are displaced now. */
export function spikePosition(field: Field, spike: Spike): Point {
  const synapse = field.synapses[spike.synapse];
  const from = field.neurons[spike.from];
  const to = field.neurons[synapse.a === spike.from ? synapse.b : synapse.a];
  const t = synapse.length > 0 ? Math.min(1, spike.travelled / synapse.length) : 1;
  const fromX = from.x + from.dx;
  const fromY = from.y + from.dy;
  return {
    x: fromX + (to.x + to.dx - fromX) * t,
    y: fromY + (to.y + to.dy - fromY) * t,
  };
}

/**
 * Composes the reduced-motion frame: a few seconds of quiet activity, then
 * the anchor neuron caught mid-burst with its spikes part-way along each
 * connection. Deterministic for a given seed and size.
 */
export function stillFrame(field: Field): void {
  for (let elapsed = 0; elapsed < STILL_SETTLE_MS; elapsed += 16) step(field, 16);
  const anchor = anchorOf(field);
  if (anchor < 0) return;
  fire(field, anchor);
  for (const spike of field.spikes) {
    if (spike.from === anchor && spike.travelled === 0) {
      spike.travelled = field.synapses[spike.synapse].length * STILL_SPIKE_PROGRESS;
    }
  }
}
