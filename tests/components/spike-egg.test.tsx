import { afterEach, describe, expect, rstest, test } from '@rstest/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import SpikeEgg from '../../src/components/spike-egg';
import { CASCADE_MS, KONAMI_CODE, TOAST_MS } from '../../src/lib/easter-egg';

function type(text: string, target: EventTarget = document.body) {
  for (const key of text) fireEvent.keyDown(target, { key });
}

function press(keys: readonly string[], target: EventTarget = document.body) {
  for (const key of keys) fireEvent.keyDown(target, { key });
}

afterEach(() => {
  rstest.useRealTimers();
});

describe('SpikeEgg', () => {
  test('renders an empty status region until the secret is typed', () => {
    render(<SpikeEgg />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    expect(status).toHaveClass('print:hidden');

    type('spike');
    expect(status).toHaveTextContent('Action potential!');
    expect(status).toHaveTextContent('You fired a spike.');
  });

  test('pops in only under motion-safe', () => {
    render(<SpikeEgg />);
    type('spike');
    const toast = screen.getByText('Action potential!').closest('div');
    expect(toast).toHaveClass('motion-safe:animate-toast-in');
    expect(toast).not.toHaveClass('animate-toast-in');
  });

  test('keys typed into a field do not count', () => {
    render(
      <>
        <input aria-label="Name" />
        <SpikeEgg />
      </>,
    );
    type('spike', screen.getByRole('textbox', { name: 'Name' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('keys pressed with Ctrl, Alt or Meta do not count', () => {
    render(<SpikeEgg />);
    fireEvent.keyDown(document.body, { key: 's', ctrlKey: true });
    type('pike');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('a second spike calls it a burst', () => {
    render(<SpikeEgg />);
    type('spike');
    type('spike');
    expect(screen.getByRole('status')).toHaveTextContent("Spike #2: that's a burst!");
  });

  test('Escape and the Dismiss button close it', () => {
    render(<SpikeEgg />);
    type('spike');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();

    type('spike');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('closes by itself after a while', () => {
    rstest.useFakeTimers();
    render(<SpikeEgg />);
    type('spike');
    act(() => {
      rstest.advanceTimersByTime(TOAST_MS - 1);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Action potential!');
    act(() => {
      rstest.advanceTimersByTime(1);
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('the Konami code sets off a cascade, drawn only under motion-safe', () => {
    const { container } = render(<SpikeEgg />);
    press(KONAMI_CODE);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Cascade!');

    const cascade = container.querySelector('[data-part="cascade"]') as HTMLElement;
    expect(cascade).not.toBeNull();
    expect(cascade).toHaveAttribute('aria-hidden', 'true');
    expect(cascade).toHaveClass('hidden', 'motion-safe:flex', 'pointer-events-none', 'print:hidden', 'forced-colors:hidden');
    expect(status).not.toContainElement(cascade);
  });

  test('the cascade leaves the page by itself, before the toast does', () => {
    rstest.useFakeTimers();
    const { container } = render(<SpikeEgg />);
    press(KONAMI_CODE);
    act(() => {
      rstest.advanceTimersByTime(CASCADE_MS);
    });
    expect(container.querySelector('[data-part="cascade"]')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('Cascade!');
  });

  test('the Konami code pressed in a field does not count', () => {
    render(
      <>
        <input aria-label="Name" />
        <SpikeEgg />
      </>,
    );
    press(KONAMI_CODE, screen.getByRole('textbox', { name: 'Name' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('secrets typed inside a dialog do not count', () => {
    render(
      <>
        <div role="dialog" aria-label="Open dialog">
          <button type="button">Inside</button>
        </div>
        <SpikeEgg />
      </>,
    );
    const inside = screen.getByRole('button', { name: 'Inside' });
    type('spike', inside);
    press(KONAMI_CODE, inside);
    type('d20', inside);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('typing d20 rolls a die and says what came up', () => {
    render(<SpikeEgg random={() => 0.99} />);
    type('d20');
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Natural 20! Critical success.');
    const die = status.querySelector('svg');
    expect(die).toHaveAttribute('aria-hidden', 'true');
    expect(die).toHaveTextContent('20');
  });

  test('each secret keeps its own count', () => {
    render(<SpikeEgg />);
    type('spike');
    press(KONAMI_CODE);
    type('spike');
    expect(screen.getByRole('status')).toHaveTextContent("Spike #2: that's a burst!");
    press(KONAMI_CODE);
    expect(screen.getByRole('status')).toHaveTextContent('Cascade #2!');
  });

  test('every animation of every secret is motion-safe', () => {
    const { container } = render(<SpikeEgg random={() => 0.5} />);
    for (const fire of [() => type('spike'), () => press(KONAMI_CODE), () => type('d20')]) {
      fire();
      for (const element of container.querySelectorAll('[class*="animate-"]')) {
        const animations = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
        for (const name of animations) expect(name.startsWith('motion-safe:')).toBe(true);
      }
    }
  });
});
