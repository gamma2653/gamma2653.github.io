import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SiteFooter from '../../src/components/site-footer';
import {
  AXON_MIN_PX,
  DELIVERED_NOTE,
  FLAT_TRACE,
  FOCUS_INTRO,
  FOCUS_NOTE,
  FOCUS_STILL_INTRO,
  FOOTER_SPIKE_EVENT,
  HINT_NOTE,
  REFRACTORY_MS,
  REFRACTORY_NOTE,
  RHYTHM_GAP_MS,
  TRAVEL_SLOW_MS,
  WIRING_FADE_MS,
} from '../../src/lib/footer-neuron';
import { MAIN_CONTENT_ID } from '../../src/lib/main-content';
import { stubAudio, type AudioStub } from '../test-audio';
import { OPEN_SHORTCUTS_EVENT } from '../../src/lib/shortcuts';

const originalScrollTo = window.scrollTo;
const originalMatchMedia = window.matchMedia;
let scrolled = 0;
let time = 0;
let audio: AudioStub | null = null;

beforeEach(() => {
  scrolled = 0;
  time = 1000;
  window.scrollTo = (() => {
    scrolled += 1;
  }) as typeof window.scrollTo;
});

afterEach(() => {
  window.scrollTo = originalScrollTo;
  window.matchMedia = originalMatchMedia;
  audio?.restore();
  audio = null;
});

function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query.includes('reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

/** The footer on a clock the test moves by hand. */
function renderFooter() {
  const view = render(<SiteFooter now={() => time} />);
  const footer = within(screen.getByRole('contentinfo'));
  const button = footer.getByRole('button', { name: 'Stimulate the neuron' });
  const press = (times = 1) => {
    for (let pressed = 0; pressed < times; pressed++) fireEvent.click(button);
  };
  const part = (name: string) => view.container.querySelector(`[data-part="${name}"]`)!;
  return { ...view, footer, button, press, part, status: footer.getByRole('status') };
}

/** Moves the clock on; the footer notices on its next look. */
function wait(ms: number) {
  act(() => {
    time += ms;
  });
}

describe('SiteFooter', () => {
  test('keeps the copyright with the current year and is hidden when printing', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`${new Date().getFullYear()} Christopher De Jesus. All rights reserved.`);
    expect(footer).toHaveClass('print:hidden');
  });

  test('rests until it is pressed, and says how to fire it', () => {
    const { status, button, part } = renderFooter();
    expect(status).toHaveTextContent('Resting at -70 mV.');
    expect(button).toHaveAttribute('data-state', 'resting');
    expect(part('rhythm')).toHaveTextContent(HINT_NOTE);
  });

  test('one press charges the neuron without firing it, and the charge leaks away', async () => {
    const { status, button, press, part } = renderFooter();
    press();
    expect(status).toHaveTextContent('-63 mV. Threshold is -55 mV.');
    expect(button).toHaveAttribute('data-state', 'charged');
    expect(part('terminal')).toHaveAttribute('data-lit', 'false');
    wait(10000);
    await waitFor(() => expect(status).toHaveTextContent('Resting at -70 mV.'));
    expect(button).toHaveAttribute('data-state', 'resting');
  });

  test('quick presses fire it, and the spikes are counted in the live status line', () => {
    const { status, press } = renderFooter();
    press(2);
    expect(status).toHaveTextContent('-56 mV. Threshold is -55 mV.');
    press();
    expect(status).toHaveTextContent('1 spike fired.');
    wait(REFRACTORY_MS);
    press(3);
    expect(status).toHaveTextContent('2 spikes fired.');
  });

  test('slow presses never fire it', () => {
    const { status, press } = renderFooter();
    for (let pressed = 0; pressed < 20; pressed++) {
      press();
      wait(1000);
    }
    expect(status).not.toHaveTextContent('spike');
  });

  test('is refractory just after a spike: presses are ignored until it has recovered', async () => {
    const { status, button, press } = renderFooter();
    press(3);
    expect(button).toHaveAttribute('data-state', 'refractory');
    press();
    expect(status).toHaveTextContent(REFRACTORY_NOTE);
    wait(REFRACTORY_MS);
    await waitFor(() => expect(status).toHaveTextContent('1 spike fired.'));
    expect(button).toHaveAttribute('data-state', 'charged');
    press();
    expect(status).toHaveTextContent('mV. Threshold is -55 mV.');
  });

  test('the spike only travels under motion-safe, and the terminal lights either way', () => {
    const { part, press } = renderFooter();
    const axon = part('axon');
    expect(axon).toHaveAttribute('aria-hidden', 'true');
    expect(axon.querySelector('[data-part="spike"]')).toBeNull();
    expect(part('terminal')).toHaveAttribute('data-lit', 'false');

    press(3);
    const spike = part('spike');
    expect(spike).toHaveClass('hidden', 'motion-safe:block', 'motion-safe:animate-spike-travel');
    expect(spike).not.toHaveClass('animate-spike-travel');
    expect(part('terminal')).toHaveAttribute('data-lit', 'true');
    expect(part('terminal')).toHaveClass('motion-safe:animate-terminal-flash');
  });

  test('the axon thickens and conducts faster with use, and thins again when left alone', async () => {
    const { part, press } = renderFooter();
    const fibre = () => parseFloat((part('fibre') as HTMLElement).style.height);
    const travel = () => parseFloat((part('spike') as HTMLElement).style.animationDuration);
    expect(fibre()).toBe(AXON_MIN_PX);

    press(3);
    const once = fibre();
    expect(once).toBeGreaterThan(AXON_MIN_PX);
    expect(travel()).toBeLessThan(TRAVEL_SLOW_MS);
    const first = travel();
    for (let fired = 0; fired < 6; fired++) {
      wait(REFRACTORY_MS);
      press(3);
    }
    expect(fibre()).toBeGreaterThan(once);
    expect(travel()).toBeLessThan(first);
    expect(Number(part('axon').getAttribute('data-strength'))).toBeGreaterThan(0.5);

    wait(20 * WIRING_FADE_MS);
    await waitFor(() => expect(fibre()).toBe(AXON_MIN_PX));
    expect(part('axon')).toHaveAttribute('data-strength', '0');
    expect(part('terminal')).toHaveAttribute('data-lit', 'true');
  });

  test('names the rhythm of the presses, and goes back to the hint when they stop', async () => {
    const { part, press } = renderFooter();
    press();
    expect(part('rhythm')).toHaveTextContent(HINT_NOTE);
    for (let pressed = 0; pressed < 4; pressed++) {
      wait(160);
      press();
    }
    expect(part('rhythm')).toHaveTextContent('6.3 Hz, a theta rhythm.');
    wait(RHYTHM_GAP_MS);
    await waitFor(() => expect(part('rhythm')).toHaveTextContent(HINT_NOTE));
  });

  test('offers every spike to the page, and says so once a network has taken one', async () => {
    const strengths: number[] = [];
    let take = false;
    const listener = (event: Event) => {
      strengths.push((event as CustomEvent<{ strength: number }>).detail.strength);
      if (take) event.preventDefault();
    };
    window.addEventListener(FOOTER_SPIKE_EVENT, listener);
    try {
      const { part, press } = renderFooter();
      press(2);
      expect(strengths).toHaveLength(0);
      press();
      expect(strengths).toHaveLength(1);
      wait(RHYTHM_GAP_MS);
      await waitFor(() => expect(part('rhythm')).toHaveTextContent(HINT_NOTE));

      take = true;
      press(3);
      expect(strengths).toHaveLength(2);
      expect(strengths[1]).toBeGreaterThan(0);
      wait(RHYTHM_GAP_MS);
      await waitFor(() => expect(part('rhythm')).toHaveTextContent(DELIVERED_NOTE));
    } finally {
      window.removeEventListener(FOOTER_SPIKE_EVENT, listener);
    }
  });

  test('draws the membrane on a trace that is decorative and only shown with motion', async () => {
    setReducedMotion(false);
    const { part, press } = renderFooter();
    const trace = part('trace');
    expect(trace).toHaveAttribute('aria-hidden', 'true');
    expect(trace).toHaveClass('hidden', 'motion-safe:block');
    const line = trace.querySelector('path')!;
    expect(line).toHaveAttribute('d', FLAT_TRACE);
    press();
    expect(line.getAttribute('d')).not.toBe(FLAT_TRACE);
    wait(60000);
    await waitFor(() => expect(line).toHaveAttribute('d', FLAT_TRACE));
  });

  test('under reduced motion the trace is left flat', () => {
    setReducedMotion(true);
    const { part, press, status } = renderFooter();
    press(3);
    expect(status).toHaveTextContent('1 spike fired.');
    expect(part('trace').querySelector('path')).toHaveAttribute('d', FLAT_TRACE);
  });

  test('every animation and transition in the footer is motion-safe', () => {
    const { container, press } = renderFooter();
    press(3);
    for (const element of container.querySelectorAll('[class*="animate-"], [class*="transition"]')) {
      const moving = (element.getAttribute('class') ?? '')
        .split(' ')
        .filter((name) => name.includes('animate-') || name.includes('transition'));
      for (const name of moving) expect(name.startsWith('motion-safe:')).toBe(true);
    }
  });

  test('has no sound button where the browser cannot make sound', () => {
    const { footer } = renderFooter();
    expect(footer.queryByRole('button', { name: 'Spike sound' })).toBeNull();
  });

  test('is silent until Spike sound is turned on, then clicks once per spike', () => {
    audio = stubAudio();
    const { footer, press } = renderFooter();
    const toggle = footer.getByRole('button', { name: 'Spike sound' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    press(3);
    expect(audio.contexts).toHaveLength(0);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(audio.started).toBe(1);
    wait(REFRACTORY_MS);
    press(2);
    expect(audio.started).toBe(1);
    press();
    expect(audio.started).toBe(2);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(audio.closed).toBe(1);
    wait(REFRACTORY_MS);
    press(3);
    expect(audio.started).toBe(2);
  });

  test('releases the sound when it leaves the page', () => {
    audio = stubAudio();
    const { footer, unmount } = renderFooter();
    fireEvent.click(footer.getByRole('button', { name: 'Spike sound' }));
    unmount();
    expect(audio.closed).toBe(1);
  });

  test('stays off when the browser refuses to make sound', () => {
    audio = stubAudio({ refuse: true });
    const { footer } = renderFooter();
    const toggle = footer.getByRole('button', { name: 'Spike sound' });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
  });

  describe('Focus on the network', () => {
    const focusButton = () => screen.getByRole('button', { name: 'Focus on the network' });

    test('sweeps the page away for a view with the network and the neuron, and brings it back', async () => {
      const { footer, press, part } = renderFooter();
      press(3);
      expect(screen.queryByRole('dialog')).toBeNull();

      fireEvent.click(focusButton());
      const view = within(await screen.findByRole('dialog', { name: 'The network' }));
      expect(view.getByText(FOCUS_INTRO)).toBeInTheDocument();
      expect(document.querySelector('[data-part="network-focus"] canvas')).not.toBeNull();

      // The neuron is in the view now, not in the footer, and it is the same neuron.
      expect(footer.queryByRole('button', { name: 'Stimulate the neuron' })).toBeNull();
      const stimulate = view.getByRole('button', { name: 'Stimulate the neuron' });
      await waitFor(() => expect(stimulate).toHaveFocus());
      expect(view.getByRole('status')).toHaveTextContent('1 spike fired.');
      expect(document.querySelector('[data-part="rhythm"]')).toHaveTextContent(FOCUS_NOTE);
      wait(REFRACTORY_MS);
      for (let pressed = 0; pressed < 3; pressed++) fireEvent.click(stimulate);
      expect(view.getByRole('status')).toHaveTextContent('2 spikes fired.');

      fireEvent.click(view.getByRole('button', { name: 'Show the page' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(footer.getByRole('button', { name: 'Stimulate the neuron' })).toBeInTheDocument());
      expect(footer.getByRole('status')).toHaveTextContent('2 spikes fired.');
      expect(focusButton()).toHaveFocus();
      wait(RHYTHM_GAP_MS);
      await waitFor(() => expect(part('rhythm')).toHaveTextContent(HINT_NOTE));
    });

    test('Escape closes the view', async () => {
      renderFooter();
      fireEvent.click(focusButton());
      const dialog = await screen.findByRole('dialog', { name: 'The network' });
      fireEvent.keyDown(dialog, { key: 'Escape' });
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    test('a close asked for while the view sweeps in still closes it', async () => {
      const { footer } = renderFooter();
      // Opened and closed in one task: the close comes before the sweep in can have ended.
      // Not inside one outer act(): React would hold back the open until it ended, so the
      // view (and its "Show the page") would not be rendered yet for the second click.
      fireEvent.click(focusButton());
      fireEvent.click(screen.getByRole('button', { name: 'Show the page' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      await waitFor(() => expect(footer.getByRole('button', { name: 'Stimulate the neuron' })).toBeInTheDocument());
      expect(focusButton()).toHaveFocus();
    });

    test('a spike taken in the view is not said to reach the top of the page', async () => {
      const take = (event: Event) => event.preventDefault();
      window.addEventListener(FOOTER_SPIKE_EVENT, take);
      try {
        const { footer, part } = renderFooter();
        fireEvent.click(focusButton());
        const view = within(await screen.findByRole('dialog'));
        for (let pressed = 0; pressed < 3; pressed++) fireEvent.click(view.getByRole('button', { name: /Stimulate/ }));
        fireEvent.click(view.getByRole('button', { name: 'Show the page' }));
        await waitFor(() => expect(footer.getByRole('status')).toHaveTextContent('1 spike fired.'));
        wait(RHYTHM_GAP_MS);
        await waitFor(() => expect(part('rhythm')).toHaveTextContent(HINT_NOTE));
      } finally {
        window.removeEventListener(FOOTER_SPIKE_EVENT, take);
      }
    });

    test('says the network is at rest where motion is reduced', async () => {
      setReducedMotion(true);
      renderFooter();
      fireEvent.click(focusButton());
      const view = within(await screen.findByRole('dialog'));
      expect(view.getByText(FOCUS_STILL_INTRO)).toBeInTheDocument();
    });

    test('the sweep is motion-safe', async () => {
      renderFooter();
      fireEvent.click(focusButton());
      await screen.findByRole('dialog');
      const panel = document.querySelector('[data-part="network-focus"]')!;
      const moving = panel.className.split(' ').filter((name) => name.includes('transition') || name.includes('duration'));
      expect(moving.length).toBeGreaterThan(0);
      for (const name of moving) expect(name.startsWith('motion-safe:')).toBe(true);
    });
  });

  test('a hint opens the keyboard shortcuts', () => {
    let opened = 0;
    const onOpen = () => {
      opened += 1;
    };
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    const { footer } = renderFooter();
    const hint = footer.getByRole('button', { name: 'Press ? for keyboard shortcuts' });
    expect(hint).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(hint);
    window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    expect(opened).toBe(1);
  });

  test('Back to top scrolls up and moves focus to the main content', () => {
    render(
      <>
        <main id={MAIN_CONTENT_ID} tabIndex={-1}>
          content
        </main>
        <SiteFooter />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Back to top' }));
    expect(scrolled).toBe(1);
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
