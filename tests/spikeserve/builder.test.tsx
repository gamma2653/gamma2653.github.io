import { describe, expect, test } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import Builder from '../../src/components/spikeserve/builder';
import type { Description } from '../../src/lib/spikeserve';
import { PING, RING } from './fixtures';

/** Renders the form over real state and returns a way to read the description it holds. */
function renderBuilder(initial: Description) {
  let latest = initial;
  function Harness() {
    const [description, setDescription] = useState(initial);
    latest = description;
    return <Builder description={description} onChange={setDescription} />;
  }
  render(<Harness />);
  return () => latest;
}

const rows = (name: string) => within(screen.getByRole('region', { name })).getAllByRole('listitem');
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } });

describe('Builder', () => {
  test('lists every layer, connection and input with a one-line summary', () => {
    renderBuilder(PING);
    expect(rows('Layers').map((row) => row.querySelector('summary')?.textContent)).toEqual(['E: 80 lif cells', 'I: 20 lif cells']);
    expect(rows('Connections').map((row) => row.querySelector('summary')?.textContent)).toEqual([
      'E to I: all, weight 3',
      'I to E: all, weight -8',
    ]);
    expect(rows('Input currents').map((row) => row.querySelector('summary')?.textContent)).toEqual([
      'constant into E, from 0 ms',
      'noise into E, from 0 ms',
    ]);
    expect(screen.getByText('2 layers, 100 cells in all.')).toBeInTheDocument();
  });

  test('renaming a layer keeps its connections and inputs', () => {
    const read = renderBuilder(PING);
    type(within(rows('Layers')[0]).getByLabelText('Name'), 'Pyr');
    expect(read().layers[0].id).toBe('Pyr');
    expect(read().connections?.map((c) => [c.source, c.target])).toEqual([['Pyr', 'I'], ['I', 'Pyr']]);
    expect(read().inputs?.map((i) => i.target)).toEqual(['Pyr', 'Pyr']);
  });

  test('removing a layer removes what was attached to it', () => {
    const read = renderBuilder(PING);
    fireEvent.click(screen.getByRole('button', { name: 'Remove layer I' }));
    expect(read().layers.map((layer) => layer.id)).toEqual(['E']);
    expect(read().connections).toEqual([]);
    expect(read().inputs).toHaveLength(2);
  });

  test('adds a layer with a name that is not taken, a connection and an input', () => {
    const read = renderBuilder(PING);
    fireEvent.click(screen.getByRole('button', { name: 'Add a layer' }));
    expect(read().layers[2]).toEqual({ id: 'L3', kind: 'lif', size: 20, params: {}, topology: 'none' });
    fireEvent.click(screen.getByRole('button', { name: 'Add a connection' }));
    expect(read().connections?.[2]).toMatchObject({ source: 'E', target: 'I', weight: 1, pattern: { kind: 'all' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add an input' }));
    expect(read().inputs?.[2]).toEqual({ start: 0, stop: 0, kind: 'constant', target: 'E', amplitude: 50, spread: 0 });
  });

  test('a number is passed on only once it is one, and a required field left empty goes back', () => {
    const read = renderBuilder(PING);
    const weight = within(rows('Connections')[1]).getByLabelText('Weight') as HTMLInputElement;
    type(weight, '-');
    expect(read().connections?.[1].weight).toBe(-8);
    type(weight, '-12.5');
    expect(read().connections?.[1].weight).toBe(-12.5);
    type(weight, '');
    expect(read().connections?.[1].weight).toBe(-12.5);
    fireEvent.blur(weight);
    expect(weight.value).toBe('-12.5');
  });

  test('an optional parameter left empty is left out, and a reversal left empty is none', () => {
    const read = renderBuilder(PING);
    const layer = within(rows('Layers')[0]);
    type(layer.getByLabelText('tau_mem'), '');
    expect(read().layers[0].params).toEqual({ leak_gl: 2, tau_ref: 2 });
    type(layer.getByLabelText('volt_thresh'), '-50');
    expect(read().layers[0].params).toEqual({ leak_gl: 2, tau_ref: 2, volt_thresh: -50 });
    const reversal = within(rows('Connections')[1]).getByLabelText('Reversal (mV)');
    type(reversal, '-80');
    expect(read().connections?.[1].reversal).toBe(-80);
    type(reversal, '');
    expect(read().connections?.[1].reversal).toBeNull();
  });

  test('changing a layer kind keeps only the parameters the new kind has', () => {
    const read = renderBuilder(PING);
    const layer = within(rows('Layers')[0]);
    fireEvent.change(layer.getByLabelText('Kind'), { target: { value: 'izhikevich' } });
    expect(read().layers[0]).toMatchObject({ kind: 'izhikevich', params: {} });
    expect(layer.getByLabelText('a')).toBeInTheDocument();
    expect(layer.queryByLabelText('tau_mem')).not.toBeInTheDocument();
  });

  test('a pattern shows the settings it has', () => {
    const read = renderBuilder(PING);
    const connection = within(rows('Connections')[0]);
    expect(connection.queryByLabelText('Probability')).not.toBeInTheDocument();
    fireEvent.change(connection.getByLabelText('Pattern'), { target: { value: 'random' } });
    expect(read().connections?.[0].pattern).toEqual({ kind: 'random', probability: 0.1 });
    type(connection.getByLabelText('Probability'), '0.3');
    expect(read().connections?.[0].pattern).toEqual({ kind: 'random', probability: 0.3 });
    fireEvent.change(connection.getByLabelText('Pattern'), { target: { value: 'ring' } });
    expect(connection.getByLabelText('Width (sigma, cells)')).toBeInTheDocument();
    expect(connection.getByLabelText('Shift (cells)')).toBeInTheDocument();
  });

  test('a branch can be chosen only for a connection into a dendritic layer', () => {
    const read = renderBuilder(PING);
    const connection = within(rows('Connections')[0]);
    expect(connection.queryByLabelText('Lands on')).not.toBeInTheDocument();
    fireEvent.change(within(rows('Layers')[1]).getByLabelText('Kind'), { target: { value: 'product' } });
    fireEvent.change(connection.getByLabelText('Lands on'), { target: { value: 'b' } });
    expect(read().connections?.[0].branch).toBe('b');
  });

  test('changing an input kind gives it that kind\'s settings', () => {
    const read = renderBuilder(PING);
    const input = within(rows('Input currents')[0]);
    fireEvent.change(input.getByLabelText('Kind'), { target: { value: 'bump' } });
    expect(read().inputs?.[0]).toEqual({ start: 0, stop: 0, kind: 'bump', target: 'E', amplitude: 30, center: 0, sigma: 3 });
  });

  test('run settings change the simulated time', () => {
    const read = renderBuilder(PING);
    fireEvent.change(screen.getByLabelText('Step (ms)'), { target: { value: '0.25' } });
    type(screen.getByLabelText('Steps'), '2000');
    expect(read().simulation).toEqual({ steps: 2000, step_ms: 0.25, seed: 1 });
    expect(screen.getByText('500 ms')).toBeInTheDocument();
  });

  test('what the form does not edit is shown, said to be JSON, and left untouched', () => {
    const read = renderBuilder(RING);
    expect(screen.getByText(/simulated robot that turns in a walled room/)).toBeInTheDocument();
    expect(screen.getByText(/reads what the simulated robot does/)).toBeInTheDocument();
    type(within(rows('Layers')[0]).getByLabelText('Cells'), '36');
    expect(read().world).toEqual(RING.world);
    expect(read().inputs).toEqual(RING.inputs);
  });
});
