import { afterEach, describe, expect, test } from '@rstest/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import Lab from '../../src/components/spikeserve/lab';
import { PING, RING, fakeFetch } from './fixtures';

// jsdom has no canvas; the page copes with none.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe('choosing a ready-made network on the SpikeServe page', () => {
  test('a network that finishes loading late does not replace the one chosen after it', async () => {
    const { fake } = fakeFetch();
    let releaseRing: () => void = () => {};
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input) === 'spikeserve/ring.json') await new Promise<void>((resolve) => (releaseRing = resolve));
      return fake(input, init);
    }) as typeof fetch;

    render(<Lab serviceUrl="" />);
    expect(await screen.findByRole('button', { name: PING.name, pressed: true })).toBeInTheDocument();

    // A change, so that the gamma network loading again shows on screen (the undo button goes away).
    fireEvent.change(screen.getByLabelText('Seed'), { target: { value: '7' } });
    expect(screen.getByRole('button', { name: 'Undo my changes' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: RING.name as string }));
    fireEvent.click(screen.getByRole('button', { name: PING.name as string }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo my changes' })).not.toBeInTheDocument());

    // The ring file arrives last; it was not the visitor's latest choice.
    releaseRing();
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.getByRole('button', { name: PING.name as string, pressed: true })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: RING.name as string, pressed: false })).toBeInTheDocument();
    expect(screen.queryByText(RING.description as string)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
