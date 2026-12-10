import { describe, expect, test } from '@rstest/core';
import { render, screen, within } from '@testing-library/react';
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

const HEADING = 'No spike reached this page';

describe('Not-found page', () => {
  test('an unknown address renders it inside the site layout', async () => {
    renderRoute('/no-such-page');
    expect(await screen.findByRole('heading', { level: 1, name: HEADING })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByText('Error 404')).toBeInTheDocument();
  });

  test('names the address that was asked for', async () => {
    renderRoute('/software/nope');
    await screen.findByRole('heading', { level: 1, name: HEADING });
    expect(within(screen.getByRole('main')).getByText('/software/nope').tagName).toBe('CODE');
  });

  test('the trace is a described image that draws itself only under motion-safe', async () => {
    renderRoute('/no-such-page');
    const trace = await screen.findByRole('img', { name: /below the firing threshold/ });
    const path = trace.querySelector('path');
    expect(path).toHaveAttribute('pathLength', '1');
    expect(path).toHaveClass('motion-safe:animate-trace-draw');
    expect(path).not.toHaveClass('animate-trace-draw');
  });

  test('offers a link to every page, none marked current', async () => {
    renderRoute('/no-such-page');
    await screen.findByRole('heading', { level: 1, name: HEADING });
    const pages = within(screen.getByRole('list', { name: 'Pages' }));
    const expected = [
      ['Home', '/'],
      ['About', '/about'],
      ['Software', '/software'],
      ['Robotics', '/robotics'],
      ['Academics', '/academics'],
      ['Contact', '/contact'],
    ];
    const links = pages.getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual(expected);
    for (const link of links) {
      expect(link).not.toHaveAttribute('aria-current');
    }
  });
});
