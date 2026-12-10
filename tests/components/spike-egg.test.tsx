import { afterEach, describe, expect, rstest, test } from '@rstest/core';
import { act, fireEvent, render, screen } from '@testing-library/react';
import SpikeEgg from '../../src/components/spike-egg';
import { TOAST_MS } from '../../src/lib/easter-egg';

function type(text: string, target: EventTarget = document.body) {
  for (const key of text) fireEvent.keyDown(target, { key });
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
});
