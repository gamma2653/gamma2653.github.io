import { afterEach, beforeEach, expect, test, describe } from '@rstest/core';
import { act, render, waitFor } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { SITE, pageTitle } from '../../src/lib/site';
import { NOT_FOUND_PAGE } from '../../src/lib/not-found';

function renderRoute(path: string) {
  const history = createMemoryHistory({ initialEntries: [path] });
  const router = createRouter({ routeTree, history });
  // @ts-expect-error - test router vs registered router type mismatch
  render(<RouterProvider router={router} />);
  return history;
}

const cases: Array<[string, string]> = [
  ['/', SITE.title],
  ['/about', pageTitle('About')],
  ['/software', pageTitle('Software Projects')],
  ['/robotics', pageTitle('Robotics')],
  ['/academics', pageTitle('Academics & Research')],
  ['/contact', pageTitle('Contact')],
  // The not-found page renders under the root route and keeps the site title.
  ['/no-such-page', SITE.title],
];

describe('Route document titles', () => {
  // The built index.html ships a static <title> (see rsbuild.config.ts), so
  // the route title has to win over one that is already in <head>.
  let staticTitle: HTMLTitleElement;

  beforeEach(() => {
    staticTitle = document.createElement('title');
    staticTitle.textContent = SITE.title;
    document.head.appendChild(staticTitle);
  });

  afterEach(() => {
    staticTitle.remove();
  });

  for (const [path, title] of cases) {
    test(`${path} sets the title to "${title}"`, async () => {
      renderRoute(path);
      await waitFor(() => expect(document.title).toBe(title));
    });
  }

  test('an unknown route sets the not-found title', async () => {
    renderRoute('/no-such-page');
    await waitFor(() => expect(document.title).toBe(pageTitle(NOT_FOUND_PAGE)));
  });

  test('moving from a page to an unknown route does not keep the page title', async () => {
    const history = renderRoute('/about');
    await waitFor(() => expect(document.title).toBe(pageTitle('About')));
    act(() => history.push('/no-such-page'));
    await waitFor(() => expect(document.title).toBe(pageTitle(NOT_FOUND_PAGE)));
  });

  test('moving from an unknown route to a page gives the page its title', async () => {
    const history = renderRoute('/no-such-page');
    await waitFor(() => expect(document.title).toBe(pageTitle(NOT_FOUND_PAGE)));
    act(() => history.push('/about'));
    await waitFor(() => expect(document.title).toBe(pageTitle('About')));
  });
});
