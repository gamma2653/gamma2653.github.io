import { describe, expect, test } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import CircuitPuzzle from '../../src/components/circuit-puzzle';
import { GATE_RULES, LEVELS, solutions } from '../../src/lib/logic-circuit';

function renderPuzzle() {
  const view = render(<CircuitPuzzle />);
  const drawing = view.container.querySelector('[data-part="circuit"]') as SVGSVGElement;
  return {
    ...view,
    drawing,
    status: screen.getByRole('status'),
    toggle: (id: string) => screen.getByRole('switch', { name: `Switch ${id}` }),
    button: (name: string) => screen.getByRole('button', { name }),
  };
}

/** Flips what solves the level at `index`, which must be the one on show. */
function solveLevel(index: number) {
  const level = LEVELS[index];
  solutions(level)[0].forEach((on, position) => {
    if (on) fireEvent.click(screen.getByRole('switch', { name: `Switch ${level.inputs[position].id}` }));
  });
}

function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(' ').filter(Boolean),
  );
}

describe('CircuitPuzzle', () => {
  test('is a named section, not printed, that opens on level 1 with every switch off', () => {
    const { drawing, status } = renderPuzzle();
    expect(screen.getByRole('region', { name: 'Light the lamp' })).toHaveClass('print:hidden');
    expect(screen.getByRole('heading', { level: 3, name: 'Level 1: Both hands' })).toBeInTheDocument();
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(LEVELS[0].inputs.length);
    for (const each of switches) expect(each).toHaveAttribute('aria-checked', 'false');
    expect(drawing).toHaveAttribute('aria-hidden', 'true');
    expect(drawing).toHaveAttribute('data-lit', 'false');
    expect(status).toBeEmptyDOMElement();
    expect(screen.queryByRole('button', { name: 'Next level' })).not.toBeInTheDocument();
  });

  test('flips a switch, says so and draws only the traces that changed', () => {
    const { toggle, status, drawing } = renderPuzzle();
    expect(drawing.querySelectorAll('[data-part="signal"]')).toHaveLength(0);
    fireEvent.click(toggle('A'));
    expect(toggle('A')).toHaveAttribute('aria-checked', 'true');
    expect(toggle('A')).toHaveTextContent('1');
    expect(status).toHaveTextContent('Switch A is on. The lamp stays dark.');
    expect(drawing.querySelectorAll('[data-part="signal"]')).toHaveLength(1);
  });

  test('announces each flip as a new node', () => {
    const { toggle, status } = renderPuzzle();
    fireEvent.click(toggle('A'));
    const first = status.firstElementChild;
    fireEvent.click(toggle('A'));
    fireEvent.click(toggle('A'));
    expect(status).toHaveTextContent('Switch A is on. The lamp stays dark.');
    expect(status.childElementCount).toBe(1);
    expect(status.firstElementChild).not.toBe(first);
  });

  test('lights the lamp, marks the level and offers the next one, with focus on its first switch', () => {
    const { toggle, status, drawing, button } = renderPuzzle();
    solveLevel(0);
    expect(drawing).toHaveAttribute('data-lit', 'true');
    expect(drawing.querySelector('[data-part="lamp-ring"]')).toBeInTheDocument();
    expect(status).toHaveTextContent('The lamp is lit! Solved in 2 flips, the fewest it takes.');
    expect(button('Level 1, solved')).toHaveAttribute('aria-current', 'true');

    fireEvent.click(button('Next level'));
    expect(screen.getByRole('heading', { level: 3, name: 'Level 2: Say no' })).toBeInTheDocument();
    expect(toggle('A')).toHaveFocus();
    expect(toggle('A')).toHaveAttribute('aria-checked', 'false');
    expect(status).toHaveTextContent('Level 2, Say no. Every switch is off.');
    expect(button('Level 2')).toHaveAttribute('aria-current', 'true');
    expect(button('Level 1, solved')).not.toHaveAttribute('aria-current');
  });

  test('starts a level over and keeps it solved', () => {
    const { toggle, drawing, button } = renderPuzzle();
    solveLevel(0);
    fireEvent.click(button('Start over'));
    expect(drawing).toHaveAttribute('data-lit', 'false');
    expect(toggle('A')).toHaveAttribute('aria-checked', 'false');
    expect(toggle('B')).toHaveAttribute('aria-checked', 'false');
    expect(button('Level 1, solved')).toBeInTheDocument();
    expect(button('Next level')).toBeInTheDocument();
  });

  test('fades the check mark and Next level in only when the level is first solved', () => {
    const { container, toggle, button } = renderPuzzle();
    const arrive = 'motion-safe:animate-signal-in';
    const check = () => container.querySelector('[data-part="level-solved"]');
    solveLevel(0);
    expect(button('Next level')).toHaveClass(arrive);
    expect(check()).toHaveClass(arrive);

    // Dark and lit again: both were there already.
    fireEvent.click(toggle('B'));
    fireEvent.click(toggle('B'));
    expect(button('Next level')).not.toHaveClass(arrive);
    expect(check()).not.toHaveClass(arrive);

    // Coming back to a solved level offers the next one at once.
    fireEvent.click(button('Level 2'));
    fireEvent.click(button('Level 1, solved'));
    expect(button('Next level')).not.toHaveClass(arrive);
  });

  test('lets the rays go out with the lamp', () => {
    const { drawing, toggle } = renderPuzzle();
    const raysOut = () => drawing.querySelector('[data-part="lamp-rays-out"]');
    solveLevel(0);
    expect(raysOut()).toBeNull();
    fireEvent.click(toggle('B'));
    expect(drawing).toHaveAttribute('data-lit', 'false');
    // Invisible at rest, so nothing is left under reduced motion.
    expect(raysOut()).toHaveClass('opacity-0', 'motion-safe:animate-signal-in');
    fireEvent.click(toggle('A'));
    expect(raysOut()).toBeNull();
  });

  test('can be played to the end and again', () => {
    const { status, button, toggle } = renderPuzzle();
    LEVELS.forEach((level, index) => {
      expect(
        screen.getByRole('heading', { level: 3, name: `Level ${index + 1}: ${level.name}` }),
      ).toBeInTheDocument();
      solveLevel(index);
      if (index < LEVELS.length - 1) fireEvent.click(button('Next level'));
    });
    expect(status).toHaveTextContent('That is all 6 levels.');
    expect(screen.queryByRole('button', { name: 'Next level' })).not.toBeInTheDocument();

    fireEvent.click(button('Play again from level 1'));
    expect(screen.getByRole('heading', { level: 3, name: 'Level 1: Both hands' })).toBeInTheDocument();
    expect(toggle('A')).toHaveFocus();
    expect(screen.queryByRole('button', { name: /solved/ })).not.toBeInTheDocument();
  });

  test('opens any level, explains its gates and puts the circuit in words', () => {
    const { button, toggle } = renderPuzzle();
    fireEvent.click(button('Level 4'));
    const rules = within(screen.getByRole('list', { name: 'What the gates do' })).getAllByRole('listitem');
    expect(rules.map((rule) => rule.textContent)).toEqual([
      `OR is ${GATE_RULES.OR}`,
      `NAND is ${GATE_RULES.NAND}`,
      `AND is ${GATE_RULES.AND}`,
    ]);
    expect(screen.getByText('Gate 1 (OR) reads switch A and switch B. It is off.')).toBeInTheDocument();
    fireEvent.click(toggle('A'));
    expect(screen.getByText('Gate 1 (OR) reads switch A and switch B. It is on.')).toBeInTheDocument();
    expect(screen.getByText('The lamp follows gate 4. It is dark.')).toBeInTheDocument();
  });

  test('moves only under motion-safe', () => {
    const { container } = renderPuzzle();
    solveLevel(0);
    const moving = classTokens(container).filter((token) => /transition|duration-|ease-|delay-|animate-/.test(token));
    expect(moving).toContain('motion-safe:animate-trace-draw');
    expect(moving).toContain('motion-safe:animate-signal-in');
    expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
  });
});
