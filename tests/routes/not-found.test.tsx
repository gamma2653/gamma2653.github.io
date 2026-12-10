import { expect, test, describe } from '@rstest/core';
import { render, screen, within } from '@testing-library/react';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { SITE_PAGES } from '../../src/lib/not-found';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

/** Renders a path that does not exist and returns queries scoped to <main>. */
async function renderNotFound(path: string) {
  renderRoute(path);
  await screen.findByRole('heading', { level: 1, name: 'Signal lost' });
  const mainElement = screen.getByRole('main');
  return { mainElement, main: within(mainElement) };
}

describe('Not-found page', () => {
  test('an unknown path renders inside the site layout, with the path it was given', async () => {
    const { main } = await renderNotFound('/no-such-page');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(main.getByText('/no-such-page').tagName).toBe('CODE');
    expect(main.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  test('suggests the closest page for a near miss', async () => {
    const { main } = await renderNotFound('/abuot');
    const suggestion = main.getByText(/Did you mean/);
    expect(within(suggestion).getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
  });

  test('suggests nothing when no page is close', async () => {
    const { main } = await renderNotFound('/xyzzy-plugh');
    expect(main.queryByText(/Did you mean/)).toBeNull();
  });

  test('links to every page of the site', async () => {
    const { main } = await renderNotFound('/no-such-page');
    const reroute = within(main.getByRole('navigation', { name: 'Reroute the signal' }));
    for (const { path, label } of SITE_PAGES) {
      expect(reroute.getByRole('link', { name: label })).toHaveAttribute('href', path);
    }
  });

  test('its drawing is decorative and moves only under motion-safe', async () => {
    const { mainElement } = await renderNotFound('/no-such-page');
    const svg = mainElement.querySelector('svg')!;
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    const animated = [...svg.querySelectorAll('[class*="animate-"]')];
    expect(animated.length).toBeGreaterThan(0);
    for (const element of animated) {
      const names = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
      for (const name of names) expect(name.startsWith('motion-safe:')).toBe(true);
    }
  });

  test('a known route still renders its own page', async () => {
    renderRoute('/contact');
    expect(await screen.findByRole('heading', { level: 1, name: 'Get in Touch' })).toBeInTheDocument();
    expect(screen.queryByText('Signal lost')).toBeNull();
  });
});
