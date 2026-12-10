import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import D20Roller from '../../src/components/d20-roller';

describe('D20Roller', () => {
  test('starts with nothing rolled and an empty live status', () => {
    render(<D20Roller />);
    expect(screen.getByRole('button', { name: 'Roll a d20' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  test('rolls from the random source and announces each result', () => {
    const values = [0.5, 0.95, 0];
    render(<D20Roller random={() => values.shift() ?? 0} />);
    const button = screen.getByRole('button', { name: 'Roll a d20' });
    const status = screen.getByRole('status');

    fireEvent.click(button);
    expect(status).toHaveTextContent('You rolled an 11.');
    fireEvent.click(button);
    expect(status).toHaveTextContent('Natural 20! Critical success.');
    fireEvent.click(button);
    expect(status).toHaveTextContent(/^Natural 1\./);
    // The die's face is decorative, so the name never changes.
    expect(button).toHaveAccessibleName('Roll a d20');
  });

  test('announces a result again when it repeats', () => {
    render(<D20Roller random={() => 0.32} />);
    const button = screen.getByRole('button', { name: 'Roll a d20' });
    const status = screen.getByRole('status');

    fireEvent.click(button);
    const first = status.firstElementChild;
    expect(first).toHaveTextContent('You rolled a 7.');

    // Same text, but a new node: a live region only speaks when its content changes.
    fireEvent.click(button);
    expect(status).toHaveTextContent('You rolled a 7.');
    expect(status.childElementCount).toBe(1);
    expect(status.firstElementChild).not.toBe(first);
  });

  test('shows the roll on the die and turns it a full turn per roll, under motion-safe only', () => {
    render(<D20Roller random={() => 0.32} />);
    const button = screen.getByRole('button', { name: 'Roll a d20' });
    const die = button.querySelector('svg') as SVGSVGElement;
    expect(die).toHaveAttribute('aria-hidden', 'true');
    expect(die).toHaveTextContent('20');
    expect(die.style.transform).toBe('rotate(0deg)');
    expect(die).toHaveClass('motion-safe:transition-transform');
    expect(die).not.toHaveClass('transition-transform');

    fireEvent.click(button);
    expect(die).toHaveTextContent('7');
    expect(die.style.transform).toBe('rotate(360deg)');
    fireEvent.click(button);
    expect(die.style.transform).toBe('rotate(720deg)');
  });
});
