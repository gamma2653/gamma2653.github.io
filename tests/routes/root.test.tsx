import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { LINKS } from '../../src/data/links';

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

  test('external links are described as opening in a new tab', async () => {
    renderRoute('/');
    const links = await screen.findAllByRole('link', { name: 'GitHub' });
    const github = links.find((link) => link.getAttribute('href') === LINKS.github);
    expect(github).toBeDefined();
    expect(github).toHaveAccessibleDescription('Opens in a new tab');
  });

  test('g then a letter goes to that page', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    fireEvent.keyDown(document.body, { key: 'g' });
    fireEvent.keyDown(document.body, { key: 's' });
    expect(await screen.findByRole('heading', { level: 1, name: /Software/ })).toBeInTheDocument();
  });

  test('? opens the keyboard shortcuts on any page', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    fireEvent.keyDown(document.body, { key: '?' });
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  test('does not render a stale /favicon.png icon link', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    expect(
      document.querySelector('link[rel="icon"][href="/favicon.png"]'),
    ).toBeNull();
  });
});
