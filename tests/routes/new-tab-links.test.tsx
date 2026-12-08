import { expect, test, describe } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { NEW_TAB_HINT_ID } from '../../src/lib/external-link';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

const pages: [path: string, heading: string][] = [
  ['/about', 'About Me'],
  ['/contact', 'Get in Touch'],
  ['/robotics', 'Robotics'],
];

describe('links that open in a new tab', () => {
  for (const [path, heading] of pages) {
    test(`on ${path} are described by the new-tab hint`, async () => {
      renderRoute(path);
      await screen.findByRole('heading', { level: 1, name: heading });

      expect(document.getElementById(NEW_TAB_HINT_ID)).not.toBeNull();

      const links = screen.getByRole('main').querySelectorAll('a[target="_blank"]');
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) {
        expect(link).toHaveAttribute('aria-describedby', NEW_TAB_HINT_ID);
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    });
  }
});
