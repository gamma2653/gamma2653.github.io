// Talks to SpikeServe: the recorded runs that ship with the site (public/spikeserve/,
// written by `python -m spikeserve record`) and, when one is configured and answering,
// the live service that runs a description a visitor wrote.

export type LayerKind = 'lif' | 'izhikevich' | 'coincidence' | 'product';
export type ParamValue = number | { min: number; max: number };

export type Layer = {
  id: string;
  kind: LayerKind;
  size: number;
  params?: Record<string, ParamValue>;
  topology?: 'none' | 'ring';
};

export type Pattern =
  | { kind: 'all' }
  | { kind: 'one'; shift?: number }
  | { kind: 'random'; probability: number }
  | { kind: 'ring'; sigma: number; shift?: number };

export type Connection = {
  source: string;
  target: string;
  pattern?: Pattern;
  weight: number;
  delay_ms?: number;
  tau_decay?: number;
  reversal?: number | null;
  branch?: 'a' | 'b' | null;
  /** A learning rule. The form does not edit it; the JSON view does. */
  plasticity?: unknown;
};

/** `kind` decides the other fields (see FORM_INPUT_FIELDS); world-driven kinds are edited as JSON. */
export type NetworkInput = {
  kind: string;
  target: string;
  start?: number;
  stop?: number;
  [field: string]: unknown;
};

export type Simulation = { steps?: number; step_ms?: number; seed?: number };

export type Description = {
  name?: string;
  description?: string;
  layers: Layer[];
  connections?: Connection[];
  inputs?: NetworkInput[];
  simulation?: Simulation;
  /** A simulated rotating robot. The form does not edit it; the JSON view does. */
  world?: unknown;
};

export type LayerResult = {
  size: number;
  kind: string;
  spike_count: number;
  mean_rate_hz: number;
  /** [time in ms, unit] pairs, in time order. */
  spikes: [number, number][];
  spikes_truncated: boolean;
  /** Spikes in the whole layer in each millisecond. */
  population: number[];
  rhythm: { peak_hz: number | null; regularity: number | null; synchrony: number | null };
  /** Ring layers only: where the activity sits, in units, once per window. */
  bump?: { window_ms: number; position: (number | null)[] };
};

export type RunResult = {
  name: string;
  steps: number;
  step_ms: number;
  duration_ms: number;
  seed: number;
  layers: Record<string, LayerResult>;
  world?: { window_ms: number; heading_deg: (number | null)[]; depth_m: (number | null)[]; depth_level: number[] };
  plastic?: { connection: number; source: string; target: string; weights: number[][] }[];
};

export type Engine = { spikeserve: string; sapicore: { version: string | null; commit: string | null } };

export type Recorded = { engine: Engine; preset: string; description: Description; result: RunResult };
export type PresetEntry = { preset: string; name: string; description: string; file: string; bytes: number };
export type RecordedIndex = { engine: Engine; presets: PresetEntry[] };
export type LiveRun = { engine: Engine; result: RunResult };

/** Parameters each layer kind accepts, as the service's schema lists them. */
const LIF_PARAMS = ['volt_thresh', 'volt_rest', 'leak_gl', 'tau_mem', 'tau_ref'];
export const LAYER_PARAMS: Record<LayerKind, string[]> = {
  lif: LIF_PARAMS,
  coincidence: [...LIF_PARAMS, 'branch_thresh'],
  product: [...LIF_PARAMS, 'gain'],
  izhikevich: ['a', 'b', 'c', 'd'],
};
export const LAYER_KINDS = Object.keys(LAYER_PARAMS) as LayerKind[];
export const DENDRITIC_KINDS: LayerKind[] = ['coincidence', 'product'];

/** The numeric fields of the input kinds the form edits. Other kinds need a `world`. */
export const FORM_INPUT_FIELDS: Record<string, string[]> = {
  constant: ['amplitude', 'spread'],
  noise: ['std'],
  bump: ['amplitude', 'center', 'sigma'],
};

/** A millisecond must be a whole number of steps. */
export const STEP_SIZES_MS = [1, 0.5, 0.25, 0.2, 0.125, 0.1];

/**
 * Where the live service is, set when the site is built (PUBLIC_SPIKESERVE_URL).
 * Empty means there is none, and the page shows recorded runs only.
 */
export const SERVICE_URL: string = (import.meta.env.PUBLIC_SPIKESERVE_URL ?? '').replace(/\/+$/, '');

/** Relative to the document: the site is served from the root and routes live in the fragment. */
const RECORDED_DIR = 'spikeserve';

const HEALTH_TIMEOUT_MS = 4000;

/** A refusal from the service, or a failure to reach it. `status` 0 means it was not reached. */
export class ServiceError extends Error {
  status: number;
  code: string;
  /** For an invalid description: where it is wrong and how. */
  detail: { loc: (string | number)[]; msg: string }[];

  constructor(status: number, code: string, message: string, detail: ServiceError['detail'] = []) {
    super(message);
    this.name = 'ServiceError';
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

export function loadIndex(signal?: AbortSignal): Promise<RecordedIndex> {
  return getJson<RecordedIndex>(`${RECORDED_DIR}/index.json`, signal);
}

export function loadRecorded(entry: PresetEntry, signal?: AbortSignal): Promise<Recorded> {
  // The file name comes from our own index, but it is still only ever a bare name.
  if (!/^[A-Za-z0-9_]+\.json$/.test(entry.file)) return Promise.reject(new Error('Unexpected file name in the index'));
  return getJson<Recorded>(`${RECORDED_DIR}/${entry.file}`, signal);
}

/** The engine a reachable service runs, or null when there is no service or it does not answer. */
export async function checkService(serviceUrl: string = SERVICE_URL): Promise<Engine | null> {
  if (!serviceUrl) return null;
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), HEALTH_TIMEOUT_MS);
  try {
    const health = await getJson<{ status: string; engine: Engine }>(`${serviceUrl}/health`, timeout.signal);
    return health.status === 'ok' ? health.engine : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const REFUSALS: Record<number, string> = {
  403: 'The service does not accept requests from this page.',
  408: 'The description took too long to arrive.',
  413: 'The description is too large.',
  429: 'Too many runs in the last minute. Wait a little and try again.',
  503: 'The service is busy with other runs. Try again in half a minute.',
  504: 'The run took too long and was stopped. Try fewer steps or a smaller network.',
};

/** Run a description on the live service. Throws `ServiceError` when it refuses or cannot be reached. */
export async function runLive(description: Description, signal?: AbortSignal, serviceUrl: string = SERVICE_URL): Promise<LiveRun> {
  let response: Response;
  try {
    response = await fetch(`${serviceUrl}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(description),
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new ServiceError(0, 'unreachable', 'The live service could not be reached.');
  }
  if (response.ok) return (await response.json()) as LiveRun;

  let body: { error?: string; message?: string; detail?: ServiceError['detail'] } = {};
  try {
    body = await response.json();
  } catch {
    // A plain-text 500: nothing more to say than the status.
  }
  if (response.status === 422) {
    throw new ServiceError(422, 'invalid_description', 'The service refused this description.', body.detail ?? []);
  }
  const message = REFUSALS[response.status] ?? body.message ?? `The service answered ${response.status}.`;
  throw new ServiceError(response.status, body.error ?? 'error', message);
}

/** Two descriptions are the same network when they serialise alike; key order is kept by the form. */
export function sameDescription(a: Description, b: Description): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function unitCount(description: Description): number {
  return description.layers.reduce((sum, layer) => sum + (Number(layer.size) || 0), 0);
}

export function durationMs(description: Description): number {
  const { steps = 1000, step_ms = 1 } = description.simulation ?? {};
  return steps * step_ms;
}

/**
 * The cheap checks, made here so a visitor is told at once and not by a refusal.
 * The service checks everything again, and much more: this is not the gate.
 */
export function problems(description: Description): string[] {
  const found: string[] = [];
  if (!Array.isArray(description.layers) || description.layers.length === 0) return ['A network needs at least one layer.'];
  const ids = description.layers.map((layer) => layer.id);
  for (const id of ids) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,23}$/.test(id ?? '')) {
      found.push(`Layer name "${id ?? ''}" must start with a letter and use only letters, digits and underscores (24 at most).`);
    }
  }
  if (new Set(ids).size !== ids.length) found.push('Two layers share a name.');
  for (const connection of description.connections ?? []) {
    for (const end of [connection.source, connection.target]) {
      if (!ids.includes(end)) found.push(`A connection names layer "${end}", which does not exist.`);
    }
  }
  for (const input of description.inputs ?? []) {
    if (!ids.includes(input.target)) found.push(`An input names layer "${input.target}", which does not exist.`);
  }
  return [...new Set(found)];
}

/** Mean distance, the short way round, between a ring's bump and the true heading, in degrees. */
export function meanHeadingError(result: RunResult, layerId: string): number | null {
  const layer = result.layers[layerId];
  if (!layer?.bump || !result.world) return null;
  const errors: number[] = [];
  layer.bump.position.forEach((position, index) => {
    const truth = result.world?.heading_deg[index];
    if (position == null || truth == null) return;
    const difference = ((((position * 360) / layer.size - truth + 180) % 360) + 360) % 360 - 180;
    errors.push(Math.abs(difference));
  });
  return errors.length > 0 ? errors.reduce((sum, value) => sum + value, 0) / errors.length : null;
}
