import { afterEach, beforeEach, describe, expect, test } from '@rstest/core';
import {
  ServiceError,
  checkService,
  durationMs,
  loadIndex,
  loadRecorded,
  meanHeadingError,
  problems,
  runLive,
  sameDescription,
  unitCount,
} from '../../src/lib/spikeserve';
import { ENGINE, INDEX, PING, RING_RESULT, SERVICE, fakeFetch } from './fixtures';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('recorded runs', () => {
  beforeEach(() => {
    globalThis.fetch = fakeFetch().fake;
  });

  test('loads the index and a recorded file by its name in the index', async () => {
    const index = await loadIndex();
    expect(index.presets.map((entry) => entry.preset)).toEqual(['ring', 'ping']);
    const recorded = await loadRecorded(index.presets[1]);
    expect(recorded.preset).toBe('ping');
    expect(recorded.result.layers.E.spike_count).toBe(3956);
  });

  test('refuses a file name that is not a bare name', async () => {
    const entry = { ...INDEX.presets[0], file: '../secrets.json' };
    await expect(loadRecorded(entry)).rejects.toThrow('Unexpected file name');
    await expect(loadRecorded({ ...entry, file: 'https://elsewhere.example/x.json' })).rejects.toThrow();
  });

  test('fails when a recorded file is missing', async () => {
    await expect(loadRecorded({ ...INDEX.presets[0], file: 'gone.json' })).rejects.toThrow('404');
  });
});

describe('the live service', () => {
  test('is not looked for when no address is configured', async () => {
    const { fake, calls } = fakeFetch({});
    globalThis.fetch = fake;
    expect(await checkService('')).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test('reports its engine when it answers and null when it does not', async () => {
    globalThis.fetch = fakeFetch({}).fake;
    expect(await checkService(SERVICE)).toEqual(ENGINE);
    globalThis.fetch = fakeFetch().fake;
    expect(await checkService(SERVICE)).toBeNull();
    const { fake, json } = fakeFetch({ health: () => json({ status: 'starting' }) });
    globalThis.fetch = fake;
    expect(await checkService(SERVICE)).toBeNull();
  });

  test('is sent the description as JSON and returns its result', async () => {
    const { fake, calls } = fakeFetch({});
    globalThis.fetch = fake;
    const answer = await runLive(PING, undefined, SERVICE);
    expect(answer.result.name).toBe('live');
    expect(calls).toEqual([{ url: `${SERVICE}/run`, method: 'POST', body: PING }]);
  });

  test('turns an invalid description into the places it is wrong', async () => {
    const { fake, json } = fakeFetch({
      run: () => json({ error: 'invalid_description', errors_total: 1, detail: [{ type: 'x', loc: ['layers', 0, 'size'], msg: 'too big' }] }, 422),
    });
    globalThis.fetch = fake;
    const error = await runLive(PING, undefined, SERVICE).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ServiceError);
    expect((error as ServiceError).status).toBe(422);
    expect((error as ServiceError).detail).toEqual([{ type: 'x', loc: ['layers', 0, 'size'], msg: 'too big' }]);
  });

  test.each([
    [429, 'Too many runs'],
    [503, 'busy'],
    [504, 'took too long'],
    [403, 'does not accept'],
  ])('explains a %i refusal in plain words', async (status, words) => {
    const { fake, json } = fakeFetch({ run: () => json({ error: 'refused', message: 'server words' }, status) });
    globalThis.fetch = fake;
    const error = (await runLive(PING, undefined, SERVICE).catch((caught: unknown) => caught)) as ServiceError;
    expect(error.status).toBe(status);
    expect(error.message).toContain(words);
  });

  test('says so when it cannot be reached, and survives a plain-text 500', async () => {
    globalThis.fetch = fakeFetch().fake;
    const unreachable = (await runLive(PING, undefined, SERVICE).catch((caught: unknown) => caught)) as ServiceError;
    expect(unreachable.status).toBe(0);
    globalThis.fetch = fakeFetch({ run: () => new Response('Internal Server Error', { status: 500 }) }).fake;
    const failed = (await runLive(PING, undefined, SERVICE).catch((caught: unknown) => caught)) as ServiceError;
    expect(failed.status).toBe(500);
    expect(failed.message).toContain('500');
  });
});

describe('descriptions', () => {
  test('are the same network only when nothing differs', () => {
    expect(sameDescription(PING, structuredClone(PING))).toBe(true);
    expect(sameDescription(PING, { ...PING, simulation: { ...PING.simulation, seed: 2 } })).toBe(false);
  });

  test('count their cells and their simulated time', () => {
    expect(unitCount(PING)).toBe(100);
    expect(durationMs({ ...PING, simulation: { steps: 2000, step_ms: 0.25 } })).toBe(500);
  });

  test('have no problems when well formed', () => {
    expect(problems(PING)).toEqual([]);
  });

  test('are told about bad names, shared names and layers that do not exist', () => {
    expect(problems({ layers: [] })).toEqual(['A network needs at least one layer.']);
    const broken = structuredClone(PING);
    broken.layers[1].id = 'E';
    broken.layers.push({ id: '9lives', kind: 'lif', size: 1 });
    broken.inputs?.push({ kind: 'constant', target: 'Nowhere', amplitude: 1 });
    const found = problems(broken);
    expect(found.some((line) => line.includes('"9lives"'))).toBe(true);
    expect(found).toContain('Two layers share a name.');
    expect(found).toContain('A connection names layer "I", which does not exist.');
    expect(found).toContain('An input names layer "Nowhere", which does not exist.');
  });
});

describe('heading error', () => {
  test('is the mean distance the short way round, over the windows that have a bump', () => {
    expect(meanHeadingError(RING_RESULT, 'HD')).toBeCloseTo(20, 6);
  });

  test('is null without a world or for a layer that is not a ring', () => {
    expect(meanHeadingError({ ...RING_RESULT, world: undefined }, 'HD')).toBeNull();
    expect(meanHeadingError(RING_RESULT, 'missing')).toBeNull();
  });
});
