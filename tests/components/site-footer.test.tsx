import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import SiteFooter from '../../src/components/site-footer';
import { MAIN_CONTENT_ID } from '../../src/lib/main-content';
import { OPEN_SHORTCUTS_EVENT } from '../../src/lib/shortcuts';

const originalScrollTo = window.scrollTo;
let scrolled = 0;

beforeEach(() => {
  scrolled = 0;
  window.scrollTo = (() => {
    scrolled += 1;
  }) as typeof window.scrollTo;
});

afterEach(() => {
  window.scrollTo = originalScrollTo;
});

function renderFooter() {
  const view = render(<SiteFooter />);
  const footer = within(screen.getByRole('contentinfo'));
  return { ...view, footer, fire: () => fireEvent.click(footer.getByRole('button', { name: 'Fire a neuron' })) };
}

describe('SiteFooter', () => {
  test('keeps the copyright with the current year and is hidden when printing', () => {
    renderFooter();
    const footer = screen.getByRole('contentinfo');
    expect(footer).toHaveTextContent(`${new Date().getFullYear()} Christopher De Jesus. All rights reserved.`);
    expect(footer).toHaveClass('print:hidden');
  });

  test('counts the spikes fired in a live status line', () => {
    const { footer, fire } = renderFooter();
    const status = footer.getByRole('status');
    expect(status).toHaveTextContent('Resting at -70 mV.');
    fire();
    expect(status).toHaveTextContent('1 spike fired.');
    fire();
    fire();
    expect(status).toHaveTextContent('3 spikes fired.');
  });

  test('the spike only travels under motion-safe, and the terminal lights either way', () => {
    const { container, fire } = renderFooter();
    const axon = container.querySelector('[data-part="axon"]')!;
    expect(axon).toHaveAttribute('aria-hidden', 'true');
    expect(axon.querySelector('[data-part="spike"]')).toBeNull();
    expect(axon.querySelector('[data-part="terminal"]')).toHaveAttribute('data-lit', 'false');

    fire();
    const spike = axon.querySelector('[data-part="spike"]')!;
    expect(spike).toHaveClass('hidden', 'motion-safe:block', 'motion-safe:animate-spike-travel');
    expect(spike).not.toHaveClass('animate-spike-travel');
    const terminal = axon.querySelector('[data-part="terminal"]')!;
    expect(terminal).toHaveAttribute('data-lit', 'true');
    expect(terminal).toHaveClass('motion-safe:animate-terminal-flash');
  });

  test('every animation in the footer is motion-safe', () => {
    const { container, fire } = renderFooter();
    fire();
    for (const element of container.querySelectorAll('[class*="animate-"]')) {
      const animations = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
      for (const name of animations) expect(name.startsWith('motion-safe:')).toBe(true);
    }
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
