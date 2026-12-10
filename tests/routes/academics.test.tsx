import { expect, test, describe } from '@rstest/core';
import { render, screen, within } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { projectsByCategory } from '../../src/data/projects';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

/** The page's <main>, so assertions cannot collide with nav text. */
async function renderMain(path: string) {
  renderRoute(path);
  return within(await screen.findByRole('main'));
}

const CATEGORY_PROJECTS = projectsByCategory('academics');

describe('Academics Route (/academics)', () => {
  test('renders Academic & Research Projects heading', async () => {
    const main = await renderMain('/academics');
    expect(
      main.getByRole('heading', { level: 1, name: 'Academic & Research Projects' }),
    ).toBeInTheDocument();
  });

  test('opens with a hero header: kicker and the decorative spike raster motif', async () => {
    const main = await renderMain('/academics');
    const header = main
      .getByRole('heading', { level: 1, name: 'Academic & Research Projects' })
      .closest('header') as HTMLElement;
    expect(header).toHaveAttribute('data-motif', 'raster');
    expect(within(header).getByText('Research & study')).toBeInTheDocument();
    expect(header.querySelector('svg[data-motif="raster"]')).toHaveAttribute('aria-hidden', 'true');
  });

  test('renders every academics project title as a heading', async () => {
    const main = await renderMain('/academics');
    expect(CATEGORY_PROJECTS.length).toBeGreaterThan(0);
    for (const project of CATEGORY_PROJECTS) {
      expect(main.getByRole('heading', { level: 3, name: project.title })).toBeInTheDocument();
    }
  });

  test('renders one article per academics project', async () => {
    const main = await renderMain('/academics');
    expect(main.getAllByRole('article')).toHaveLength(CATEGORY_PROJECTS.length);
  });

  test('lays the projects out on one timeline, in category order', async () => {
    const main = await renderMain('/academics');
    const entries = main.getAllByRole('article').map((article) => article.closest('li[data-reached]') as HTMLElement);
    expect(new Set(entries.map((entry) => entry.parentElement)).size).toBe(1);
    expect(entries[0].parentElement?.tagName).toBe('OL');
    expect(
      entries.map((entry) => within(entry).getByRole('heading', { level: 3 }).textContent),
    ).toEqual(CATEGORY_PROJECTS.map((project) => project.title));
  });

  test('links the B.A.B.Y. Lab card to the lab website', async () => {
    const main = await renderMain('/academics');
    expect(main.getByRole('link', { name: 'Lab website' })).toHaveAttribute(
      'href',
      'https://babylab.cornell.edu',
    );
  });

  test('does not link to the SpikeServe page, which is taken down for now', async () => {
    const main = await renderMain('/academics');
    expect(main.queryByRole('link', { name: /SpikeServe/ })).not.toBeInTheDocument();
  });

  test('renders footer', async () => {
    renderRoute('/academics');
    expect(await screen.findByText(/All rights reserved/)).toBeInTheDocument();
  });
});
