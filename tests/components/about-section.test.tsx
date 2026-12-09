import { expect, test, describe, afterEach } from '@rstest/core';
import { act, render, screen, within } from '@testing-library/react';
import AboutSection from '../../src/components/about-section';

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

const globals = globalThis as { IntersectionObserver?: unknown };
const originalObserver = globals.IntersectionObserver;

function stubIntersectionObserver() {
  const state = {
    callback: undefined as ObserverCallback | undefined,
    observed: [] as Element[],
  };
  class FakeIntersectionObserver {
    constructor(callback: ObserverCallback) {
      state.callback = callback;
    }
    observe(el: Element) {
      state.observed.push(el);
    }
    unobserve() {}
    disconnect() {}
  }
  globals.IntersectionObserver = FakeIntersectionObserver;
  return state;
}

function parts(region: HTMLElement) {
  return {
    fill: region.querySelector('[data-part="spine"] > span') as HTMLElement,
    halo: region.querySelector('[data-part="node"] > span') as HTMLElement,
    block: within(region).getByRole('heading', { level: 2 }).parentElement as HTMLElement,
  };
}

describe('AboutSection', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  test('is a region named by its heading, with the number kept out of the name', () => {
    globals.IntersectionObserver = undefined;
    render(
      <AboutSection id="why" index={0} title="Why it matters">
        <p>Body</p>
      </AboutSection>,
    );
    const region = screen.getByRole('region', { name: 'Why it matters' });
    expect(region).toHaveAttribute('id', 'why');
    expect(region).toHaveTextContent('Body');

    const heading = within(region).getByRole('heading', { level: 2, name: 'Why it matters' });
    expect(heading).toHaveAttribute('id', 'why-heading');
    // Focusable from script, so the jump buttons can move focus to it, but not a tab stop.
    expect(heading).toHaveAttribute('tabindex', '-1');
    // The base layer's :focus-visible outline shows where a keyboard jump landed.
    expect(heading).not.toHaveClass('focus:outline-none');
    expect(within(region).getByText('01')).toHaveAttribute('aria-hidden', 'true');
  });

  test('renders the action beside the heading', () => {
    globals.IntersectionObserver = undefined;
    render(
      <AboutSection id="resume" index={1} title="Resume" action={<button type="button">Print</button>}>
        x
      </AboutSection>,
    );
    const heading = screen.getByRole('heading', { name: 'Resume' });
    const row = heading.parentElement!.parentElement as HTMLElement;
    expect(within(row).getByRole('button', { name: 'Print' })).toBeInTheDocument();
  });

  test('is hidden in print unless printable, and its decoration never prints', () => {
    globals.IntersectionObserver = undefined;
    const { rerender } = render(<AboutSection id="a" index={2} title="A">x</AboutSection>);
    expect(screen.getByRole('region', { name: 'A' })).toHaveClass('print:hidden');

    rerender(<AboutSection id="a" index={2} title="A" printable>x</AboutSection>);
    const region = screen.getByRole('region', { name: 'A' });
    expect(region).not.toHaveClass('print:hidden');
    expect(region).toHaveClass('print:p-0');
    const decorations = region.querySelectorAll(':scope > [aria-hidden="true"]');
    expect(decorations).toHaveLength(2);
    for (const decoration of decorations) {
      expect(decoration).toHaveClass('print:hidden');
    }
    const row = screen.getByRole('heading', { name: 'A' }).parentElement!.parentElement as HTMLElement;
    expect(row).toHaveClass('print:hidden');
  });

  test('shows its final state at once without IntersectionObserver', () => {
    globals.IntersectionObserver = undefined;
    render(<AboutSection id="a" index={0} title="A">x</AboutSection>);
    const region = screen.getByRole('region', { name: 'A' });
    const { fill, block } = parts(region);
    expect(region).toHaveAttribute('data-active', 'true');
    expect(fill).toHaveClass('scale-y-100');
    expect(block).toHaveClass('opacity-100');
    expect(block).not.toHaveClass('motion-safe:opacity-0');
  });

  test('fires its node, fills its spine and brings its heading in on first intersection', () => {
    const observer = stubIntersectionObserver();
    render(<AboutSection id="a" index={0} title="A">x</AboutSection>);
    const region = screen.getByRole('region', { name: 'A' });
    const { fill, halo, block } = parts(region);

    expect(observer.observed).toEqual([region]);
    expect(region).toHaveAttribute('data-active', 'false');
    expect(fill).toHaveClass('motion-safe:scale-y-0');
    expect(fill).not.toHaveClass('scale-y-0');
    expect(block).toHaveClass('motion-safe:opacity-0', 'motion-safe:-translate-x-3');
    expect(halo).not.toHaveClass('motion-safe:animate-ping');

    act(() => observer.callback?.([{ isIntersecting: true }]));
    expect(region).toHaveAttribute('data-active', 'true');
    expect(fill).toHaveClass('scale-y-100');
    expect(block).toHaveClass('opacity-100', 'translate-x-0');
    expect(halo).toHaveClass('motion-safe:animate-ping', 'motion-safe:opacity-60');
    // The halo pings once and is invisible without motion.
    expect(halo).toHaveClass('opacity-0');
    expect(halo.style.animationIterationCount).toBe('1');
  });

  test('the last section\'s spine fades out', () => {
    globals.IntersectionObserver = undefined;
    render(<AboutSection id="a" index={4} title="A" last>x</AboutSection>);
    const { fill } = parts(screen.getByRole('region', { name: 'A' }));
    expect(fill).toHaveClass('bg-linear-to-b', 'to-transparent');
  });
});
