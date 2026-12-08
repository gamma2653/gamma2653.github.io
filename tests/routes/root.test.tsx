import { expect, test, describe } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

describe('Root layout', () => {
  test('does not render the router devtools', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    expect(screen.queryByLabelText(/TanStack Router Devtools/i)).toBeNull();
  });

  test('starts with a skip link to the main content, before the navigation', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    const main = screen.getByRole('main');
    expect(link.getAttribute('href')).toBe(`#${main.id}`);
    expect(link.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('does not render a stale /favicon.png icon link', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    expect(
      document.querySelector('link[rel="icon"][href="/favicon.png"]'),
    ).toBeNull();
  });
});
