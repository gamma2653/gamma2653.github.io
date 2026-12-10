import { expect, test, describe, afterEach } from '@rstest/core';
import { act, render, screen, within } from '@testing-library/react';
import AboutHeader from '../../src/components/about-header';
import { HERO_ENTER, HERO_STAGGER_MS } from '../../src/lib/page-hero';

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

function renderHeader() {
  render(
    <AboutHeader places={['The Bronx', 'Ithaca', 'New York']}>
      <p>Introduction</p>
    </AboutHeader>,
  );
  const header = screen.getByRole('heading', { level: 1, name: 'About Me' }).closest('header') as HTMLElement;
  const [underline, emblem] = Array.from(header.querySelectorAll('svg'));
  const connectors = within(screen.getByRole('list', { name: 'Where I have been' }))
    .getAllByRole('listitem')
    .map((place) => place.querySelector('[aria-hidden="true"]'))
    .filter((connector): connector is HTMLElement => connector !== null);
  const strokes = [underline, emblem].flatMap((svg) => Array.from(svg.querySelectorAll('path')));
  const terminals = Array.from(emblem.querySelectorAll('circle[r="4"]'));
  return { header, underline, emblem, connectors, strokes, terminals };
}

/** Every class token on the element and everything inside it (SVG included). */
function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean),
  );
}

describe('AboutHeader', () => {
  afterEach(() => {
    globals.IntersectionObserver = originalObserver;
  });

  test('its drawings are decorative, and the emblem only shows from sm', () => {
    globals.IntersectionObserver = undefined;
    const { header, underline, emblem, connectors } = renderHeader();
    expect(header).toHaveClass('print:hidden');
    expect(header).toContainElement(screen.getByText('Introduction'));
    expect(underline).toHaveAttribute('aria-hidden', 'true');
    expect(emblem).toHaveAttribute('aria-hidden', 'true');
    expect(emblem).toHaveClass('hidden', 'sm:block');
    // One connector between each pair of places, none before the first.
    expect(connectors).toHaveLength(2);
  });

  test('is drawn at once without IntersectionObserver', () => {
    globals.IntersectionObserver = undefined;
    const { strokes, connectors, terminals } = renderHeader();
    for (const stroke of strokes) {
      expect(stroke).toHaveClass('[stroke-dashoffset:0]');
    }
    for (const connector of connectors) {
      expect(connector).toHaveClass('scale-x-100');
    }
    for (const terminal of terminals) {
      expect(terminal).toHaveClass('opacity-100');
    }
  });

  test('draws in on first intersection, hidden until then only under motion-safe', () => {
    const observer = stubIntersectionObserver();
    const { header, strokes, connectors, terminals } = renderHeader();
    expect(observer.observed).toEqual([header]);

    // The underline and the emblem's ten neurites; the nine terminals.
    expect(strokes).toHaveLength(11);
    expect(terminals).toHaveLength(9);
    for (const stroke of strokes) {
      expect(stroke).toHaveClass('motion-safe:[stroke-dashoffset:1]');
      expect(stroke).not.toHaveClass('[stroke-dashoffset:1]');
    }
    for (const connector of connectors) {
      expect(connector).toHaveClass('motion-safe:scale-x-0');
      expect(connector).not.toHaveClass('scale-x-0');
    }
    for (const terminal of terminals) {
      expect(terminal).toHaveClass('motion-safe:opacity-0');
      expect(terminal).not.toHaveClass('opacity-0');
    }

    act(() => observer.callback?.([{ isIntersecting: true }]));
    for (const stroke of strokes) {
      expect(stroke).toHaveClass('[stroke-dashoffset:0]');
      expect(stroke).not.toHaveClass('motion-safe:[stroke-dashoffset:1]');
    }
    for (const connector of connectors) {
      expect(connector).toHaveClass('scale-x-100');
    }
    for (const terminal of terminals) {
      expect(terminal).toHaveClass('opacity-100');
    }
  });

  test('rises in part by part with the shared header entrance', () => {
    globals.IntersectionObserver = undefined;
    const { header } = renderHeader();
    const entering = Array.from(header.querySelectorAll<HTMLElement>('[class*="animate-hero-in"]'));
    expect(entering.map((element) => element.tagName)).toEqual(['OL', 'H1', 'DIV', 'NAV']);
    entering.forEach((element, index) => {
      expect(element).toHaveClass(HERO_ENTER);
      expect(element.style.animationDelay).toBe(`${index * HERO_STAGGER_MS}ms`);
    });
  });

  test('moves only under motion-safe', () => {
    globals.IntersectionObserver = undefined;
    const { header } = renderHeader();
    const moving = classTokens(header).filter(
      (token) =>
        /transition|duration-|ease-|delay-|animate-/.test(token) || /hover:.*(scale|translate|rotate)/.test(token),
    );
    expect(moving.length).toBeGreaterThan(0);
    expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
  });
});
