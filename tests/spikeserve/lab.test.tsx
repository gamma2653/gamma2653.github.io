import { afterEach, describe, expect, test } from '@rstest/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Lab from '../../src/components/spikeserve/lab';
import type { Description } from '../../src/lib/spikeserve';
import { ENGINE, PING, SERVICE, fakeFetch, resultOf } from './fixtures';

// jsdom has no canvas and says so loudly on every draw; the page copes with none.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const results = () => within(screen.getByRole('region', { name: 'What it did' }));
const openPing = async () => expect(await screen.findByRole('button', { name: PING.name, pressed: true })).toBeInTheDocument();
const changeSeed = (value: string) => fireEvent.change(screen.getByLabelText('Seed'), { target: { value } });

describe('SpikeServe page without a live service', () => {
  test('opens on the gamma network and shows its recorded run', async () => {
    const { fake, calls } = fakeFetch();
    globalThis.fetch = fake;
    render(<Lab serviceUrl="" />);
    await openPing();
    expect(screen.getByRole('heading', { level: 1, name: 'SpikeServe: build a spiking network' })).toBeInTheDocument();
    expect(results().getByText('Recorded run')).toBeInTheDocument();
    expect(results().getByText(/SpikeServe 0\.1\.0 on Sapicore 0\.4\.1 \(502b2c4\)/)).toBeInTheDocument();
    const row = within(results().getByRole('row', { name: /^E / }));
    expect(row.getByText('3956')).toBeInTheDocument();
    expect(row.getByText('50.00')).toBeInTheDocument();
    expect(results().getByRole('img', { name: /Spikes of layer E over 1000 ms: 3956 spikes from 80 cells/ })).toBeInTheDocument();
    // Nothing was asked of a service that is not there.
    expect(calls.map((call) => call.url)).toEqual(['spikeserve/index.json', 'spikeserve/ping.json']);
  });

  test('says that it shows recorded runs and that a changed network cannot be run', async () => {
    globalThis.fetch = fakeFetch().fake;
    render(<Lab serviceUrl="" />);
    await openPing();
    expect(screen.getByText(/shows recorded runs of the ready-made networks/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Run' })).not.toBeInTheDocument();
    changeSeed('7');
    expect(screen.getByText('A changed network needs the live service to run.')).toBeInTheDocument();
    expect(screen.getByText('These results are for the network as it was before your changes.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Undo my changes' }));
    expect(screen.queryByText('A changed network needs the live service to run.')).not.toBeInTheDocument();
    expect(screen.queryByText(/before your changes/)).not.toBeInTheDocument();
  });

  test('another ready-made network brings its own description, recorded run and plots', async () => {
    globalThis.fetch = fakeFetch().fake;
    render(<Lab serviceUrl="" />);
    await openPing();
    fireEvent.click(screen.getByRole('button', { name: 'Ring on a robot' }));
    expect(await screen.findByRole('button', { name: 'Ring on a robot', pressed: true })).toBeInTheDocument();
    expect(screen.getByText('A ring of head-direction cells on a turning robot.')).toBeInTheDocument();
    expect(results().getByRole('img', { name: /ring HD sits over time.*true heading/ })).toBeInTheDocument();
    expect(results().getByText(/Mean distance between the two: 20\.0 degrees/)).toBeInTheDocument();
    expect(results().getByRole('img', { name: /Learned weights from P to M1: 3 synapses, largest 1\.50/ })).toBeInTheDocument();
  });

  test('the JSON view edits the same description and says when it is not JSON', async () => {
    globalThis.fetch = fakeFetch().fake;
    render(<Lab serviceUrl="" />);
    await openPing();
    fireEvent.click(screen.getByRole('button', { name: 'JSON' }));
    const text = screen.getByLabelText('The whole description, as the service receives it') as HTMLTextAreaElement;
    expect(JSON.parse(text.value)).toEqual(PING);
    fireEvent.change(text, { target: { value: '{ "layers": ' } });
    expect(screen.getByRole('alert')).toHaveTextContent('This is not valid JSON yet.');
    fireEvent.change(text, { target: { value: '{ "name": "x" }' } });
    expect(screen.getByRole('alert')).toHaveTextContent('A description is an object with a "layers" list.');
    fireEvent.change(text, { target: { value: JSON.stringify({ ...PING, layers: [PING.layers[0]], connections: [] }) } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Form' }));
    expect(screen.getByText('1 layer, 80 cells in all.')).toBeInTheDocument();
  });

  test('a plot can be turned off and on per layer', async () => {
    globalThis.fetch = fakeFetch().fake;
    render(<Lab serviceUrl="" />);
    await openPing();
    fireEvent.click(results().getByRole('checkbox', { name: 'Plot layer I' }));
    expect(results().queryByRole('img', { name: /Spikes of layer I/ })).not.toBeInTheDocument();
    expect(results().getByRole('img', { name: /Spikes of layer E/ })).toBeInTheDocument();
    fireEvent.click(results().getByRole('checkbox', { name: 'Plot layer I' }));
    expect(results().getByRole('img', { name: /Spikes of layer I/ })).toBeInTheDocument();
  });

  test('says so when the recorded runs cannot be loaded', async () => {
    globalThis.fetch = (async () => new Response('', { status: 404 })) as typeof fetch;
    render(<Lab serviceUrl="" />);
    expect(await screen.findByRole('alert')).toHaveTextContent('The recorded runs could not be loaded.');
  });
});

describe('SpikeServe page with a live service', () => {
  test('runs the network as changed and shows the answer as a run just now', async () => {
    const { fake, calls } = fakeFetch({});
    globalThis.fetch = fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    expect(await screen.findByText(/The live service is answering/)).toBeInTheDocument();
    changeSeed('7');
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(await results().findByText('Run just now')).toBeInTheDocument();
    expect(within(results().getByRole('row', { name: /^E / })).getByText('40.00')).toBeInTheDocument();
    expect(screen.queryByText(/before your changes/)).not.toBeInTheDocument();
    const sent = calls.find((call) => call.method === 'POST');
    expect(sent?.url).toBe(`${SERVICE}/run`);
    expect((sent?.body as Description).simulation).toEqual({ steps: 1000, step_ms: 1, seed: 7 });
  });

  test('shows where the service says a description is wrong', async () => {
    const { fake, json } = fakeFetch({
      run: () => json({ error: 'invalid_description', errors_total: 1, detail: [{ type: 'x', loc: ['layers', 0, 'size'], msg: 'Input should be less than or equal to 500' }] }, 422),
    });
    globalThis.fetch = fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    fireEvent.click(await screen.findByRole('button', { name: 'Run' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('The service refused this description.');
    expect(alert).toHaveTextContent('layers > 0 > size: Input should be less than or equal to 500');
    expect(results().getByText('Recorded run')).toBeInTheDocument();
  });

  test('checks the obvious itself before asking the service', async () => {
    const { fake, calls } = fakeFetch({});
    globalThis.fetch = fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    await screen.findByRole('button', { name: 'Run' });
    fireEvent.change(within(screen.getByRole('region', { name: 'Layers' })).getAllByLabelText('Name')[1], { target: { value: 'E' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Two layers share a name.');
    expect(calls.some((call) => call.method === 'POST')).toBe(false);
  });

  test('a run can be cancelled while it is going', async () => {
    let release: (response: Response) => void = () => {};
    const { fake, json } = fakeFetch({ run: () => new Promise<Response>((resolve) => (release = resolve)) });
    globalThis.fetch = fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    fireEvent.click(await screen.findByRole('button', { name: 'Run' }));
    expect(await screen.findByText(/Running\. A long run can take a minute or two\./)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    release(json({ engine: ENGINE, result: resultOf('late', 40) }));
    expect(await screen.findByRole('button', { name: 'Run' })).toBeInTheDocument();
    expect(results().getByText('Recorded run')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('falls back to recorded runs when the service stops answering', async () => {
    const { fake } = fakeFetch({ run: () => Promise.reject(new TypeError('Failed to fetch')) });
    globalThis.fetch = fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    fireEvent.click(await screen.findByRole('button', { name: 'Run' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The live service could not be reached.');
    await waitFor(() => expect(screen.getByText(/The live service is not answering right now/)).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Run' })).not.toBeInTheDocument();
  });

  test('shows recorded runs when the service does not answer at all', async () => {
    globalThis.fetch = fakeFetch().fake;
    render(<Lab serviceUrl={SERVICE} />);
    await openPing();
    expect(await screen.findByText(/The live service is not answering right now/)).toBeInTheDocument();
    expect(results().getByText('Recorded run')).toBeInTheDocument();
  });
});
