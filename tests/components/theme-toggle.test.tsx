import { afterEach, beforeEach, describe, expect, rstest, test } from '@rstest/core';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ThemeToggle from '../../src/components/theme-toggle';
import { THEME_STORAGE_KEY } from '../../src/lib/theme';
import { THEME_SWITCH_ATTRIBUTE } from '../../src/lib/motion';
import { installMemoryStorage } from '../lib/memory-storage';

const originalMatchMedia = window.matchMedia;

/**
 * A stand-in for document.startViewTransition that runs the update in a
 * microtask. Each transition finishes when `finish(index)` is called, or all
 * of them with `finish()`.
 */
function installViewTransitions() {
  const gates: Array<() => void> = [];
  const start = rstest.fn((update: () => void) => {
    const ready = Promise.resolve().then(update);
    const gate = new Promise<void>((resolve) => {
      gates.push(resolve);
    });
    return { ready, finished: ready.then(() => gate) };
  });
  Object.defineProperty(document, 'startViewTransition', { configurable: true, writable: true, value: start });
  const animate = rstest.fn();
  Object.defineProperty(document.documentElement, 'animate', { configurable: true, writable: true, value: animate });
  const finish = (index?: number) => {
    if (index === undefined) gates.forEach((resolve) => resolve());
    else gates[index]();
  };
  return { start, animate, finish };
}

/** Lets pending promise callbacks run. */
function settle() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function stubReducedMotion() {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion: reduce'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

beforeEach(() => {
  installMemoryStorage();
});

afterEach(() => {
  window.localStorage.removeItem(THEME_STORAGE_KEY);
  document.documentElement.classList.remove('dark');
  document.documentElement.style.colorScheme = '';
  document.documentElement.removeAttribute(THEME_SWITCH_ATTRIBUTE);
  delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  delete (document.documentElement as unknown as { animate?: unknown }).animate;
  window.matchMedia = originalMatchMedia;
});

describe('ThemeToggle', () => {
  test('renders a button offering the other theme', () => {
    render(<ThemeToggle />);
    const button = screen.getByRole('button', { name: 'Switch to dark theme' });
    expect(button).toHaveAttribute('type', 'button');
  });

  test('clicking toggles the dark class, the label and the stored choice', async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Switch to light theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument();
  });

  test('starts from the theme already applied to the document', () => {
    document.documentElement.classList.add('dark');
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();
  });

  test('shows a moon in light mode, with the rays hidden and moving only under motion-safe', () => {
    render(<ThemeToggle />);
    const icon = screen.getByRole('button').querySelector('svg') as SVGSVGElement;
    expect(icon).toHaveAttribute('data-icon', 'moon');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    const rays = icon.querySelector('g[stroke]');
    expect(rays?.querySelectorAll('line')).toHaveLength(8);
    expect(rays).toHaveClass('opacity-0', 'motion-safe:transition');
    expect(rays).not.toHaveClass('transition');
  });

  test('shows a sun in dark mode', () => {
    document.documentElement.classList.add('dark');
    render(<ThemeToggle />);
    const icon = screen.getByRole('button').querySelector('svg') as SVGSVGElement;
    expect(icon).toHaveAttribute('data-icon', 'sun');
    expect(icon.querySelector('g[stroke]')).toHaveClass('opacity-100');
    // The crescent cutter is masked by an id the disc refers to.
    const mask = icon.querySelector('mask') as SVGMaskElement;
    expect(icon.querySelector(`g[mask="url(#${mask.id})"]`)).not.toBeNull();
  });

  test('with View Transitions, reveals the new theme as a circle from the button', async () => {
    const transitions = installViewTransitions();
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(transitions.start).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(true));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument();

    await waitFor(() => expect(transitions.animate).toHaveBeenCalledTimes(1));
    const [keyframes, options] = transitions.animate.mock.calls[0] as [
      { clipPath: string[] },
      { pseudoElement: string },
    ];
    expect(options.pseudoElement).toBe('::view-transition-new(root)');
    expect(keyframes.clipPath[0]).toMatch(/^circle\(0px at /);

    // The nav joins the reveal until the transition finishes.
    expect(document.documentElement).toHaveAttribute(THEME_SWITCH_ATTRIBUTE);
    transitions.finish();
    await waitFor(() => expect(document.documentElement).not.toHaveAttribute(THEME_SWITCH_ATTRIBUTE));
  });

  test('a quick second click keeps the nav in the reveal until the last transition ends', async () => {
    const transitions = installViewTransitions();
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(screen.getByRole('button'));
    await user.click(screen.getByRole('button'));
    expect(transitions.start).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false));

    // The browser skips the first transition, so it settles while the second still runs.
    transitions.finish(0);
    await settle();
    expect(document.documentElement).toHaveAttribute(THEME_SWITCH_ATTRIBUTE);

    transitions.finish(1);
    await waitFor(() => expect(document.documentElement).not.toHaveAttribute(THEME_SWITCH_ATTRIBUTE));
  });

  test('under reduced motion, switches at once without a View Transition', async () => {
    const transitions = installViewTransitions();
    stubReducedMotion();
    const user = userEvent.setup();
    render(<ThemeToggle />);

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(transitions.start).not.toHaveBeenCalled();
    expect(document.documentElement).not.toHaveAttribute(THEME_SWITCH_ATTRIBUTE);
  });
});
