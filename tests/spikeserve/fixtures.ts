import type { Description, Recorded, RecordedIndex, RunResult } from '../../src/lib/spikeserve';

export const ENGINE = { spikeserve: '0.1.0', sapicore: { version: '0.4.1', commit: '502b2c4' } };

/** Shaped like the recorded `ping` preset, cut down to a few spikes. */
export const PING: Description = {
  name: 'Pyramidal-interneuron gamma',
  description: 'Excitatory cells drive inhibitory cells, which silence them.',
  layers: [
    { id: 'E', kind: 'lif', size: 80, params: { tau_mem: 10, leak_gl: 2, tau_ref: 2 }, topology: 'none' },
    { id: 'I', kind: 'lif', size: 20, params: { tau_mem: 5, leak_gl: 2, tau_ref: 1 }, topology: 'none' },
  ],
  connections: [
    { source: 'E', target: 'I', pattern: { kind: 'all' }, weight: 3, delay_ms: 1, tau_decay: 2, reversal: null, branch: null, plasticity: null },
    { source: 'I', target: 'E', pattern: { kind: 'all' }, weight: -8, delay_ms: 1, tau_decay: 5, reversal: null, branch: null, plasticity: null },
  ],
  inputs: [
    { start: 0, stop: 0, kind: 'constant', target: 'E', amplitude: 80, spread: 10 },
    { start: 0, stop: 0, kind: 'noise', target: 'E', std: 8 },
  ],
  simulation: { steps: 1000, step_ms: 1, seed: 1 },
  world: null,
};

function layer(size: number, spikeCount: number, hz: number) {
  return {
    size,
    kind: 'lif',
    spike_count: spikeCount,
    mean_rate_hz: 49.45,
    spikes: [[1, 0], [2, 3]] as [number, number][],
    spikes_truncated: false,
    population: [0, 1, 1, 0],
    rhythm: { peak_hz: hz, regularity: 0.926, synchrony: 0.633 },
  };
}

export function resultOf(name: string, hz = 50): RunResult {
  return { name, steps: 1000, step_ms: 1, duration_ms: 1000, seed: 1, layers: { E: layer(80, 3956, hz), I: layer(20, 980, hz) } };
}

/** A ring layer with a world to hold its bump against. */
export const RING: Description = {
  name: 'Ring on a robot',
  description: 'A ring of head-direction cells on a turning robot.',
  layers: [{ id: 'HD', kind: 'lif', size: 72, params: {}, topology: 'ring' }],
  connections: [],
  inputs: [{ start: 0, stop: 0, kind: 'heading', target: 'HD', amplitude: 30, sigma: 3 }],
  simulation: { steps: 60, step_ms: 1, seed: 3 },
  world: { turns: [{ deg_per_s: 90 }] },
};

export const RING_RESULT: RunResult = {
  name: RING.name as string,
  steps: 60,
  step_ms: 1,
  duration_ms: 60,
  seed: 3,
  layers: {
    HD: { ...layer(72, 40, 0), bump: { window_ms: 20, position: [2, 4, null] } },
  },
  // Bump at 10, 20 degrees and nowhere; truth at 20, 350 and 5: errors 10 and 30 (the short way round).
  world: { window_ms: 20, heading_deg: [20, 350, 5], depth_m: [2, 2, 2], depth_level: [2, 2, 2] },
  plastic: [{ connection: 0, source: 'P', target: 'M1', weights: [[0.5], [1.5], [0]] }],
};

export const INDEX: RecordedIndex = {
  engine: ENGINE,
  presets: [
    { preset: 'ring', name: RING.name as string, description: RING.description as string, file: 'ring.json', bytes: 100 },
    { preset: 'ping', name: PING.name as string, description: PING.description as string, file: 'ping.json', bytes: 100 },
  ],
};

export const RECORDED: Record<string, Recorded> = {
  'ping.json': { engine: ENGINE, preset: 'ping', description: PING, result: resultOf(PING.name as string) },
  'ring.json': { engine: ENGINE, preset: 'ring', description: RING, result: RING_RESULT },
};

export type Call = { url: string; method: string; body: unknown };

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } });

/**
 * A stand-in for `fetch` that serves the recorded files and, when `service`
 * is given, a live service at SERVICE. Returns the calls it saw.
 */
export const SERVICE = 'https://spikeserve.test';

export function fakeFetch(service?: { health?: () => Response; run?: (body: Description) => Response | Promise<Response> }) {
  const calls: Call[] = [];
  const fake = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, method: init?.method ?? 'GET', body });
    if (url === 'spikeserve/index.json') return json(INDEX);
    if (url.startsWith('spikeserve/')) {
      const file = RECORDED[url.slice('spikeserve/'.length)];
      return file ? json(file) : json({}, 404);
    }
    if (service && url === `${SERVICE}/health`) {
      return service.health ? service.health() : json({ status: 'ok', engine: ENGINE, runs: { in_flight: 0, waiting: 0 } });
    }
    if (service && url === `${SERVICE}/run`) {
      return service.run ? service.run(body as Description) : json({ engine: ENGINE, result: resultOf('live', 40) });
    }
    throw new TypeError('Failed to fetch');
  };
  return { fake: fake as typeof fetch, calls, json };
}
