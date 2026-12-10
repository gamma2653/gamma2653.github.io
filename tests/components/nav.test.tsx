import { expect, test, describe } from '@rstest/core';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import Navbar from '../../src/components/nav';

function renderNav(initialPath = '/') {
  const rootRoute = createRootRoute({
    component: () => <Navbar />,
  });
  const routes = [
    createRoute({ getParentRoute: () => rootRoute, path: '/' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/about' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/software' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/robotics' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/academics' }),
    createRoute({ getParentRoute: () => rootRoute, path: '/contact' }),
  ];
  const routeTree = rootRoute.addChildren(routes);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  });
  // @ts-expect-error - router type mismatch between test stub and registered router
  const view = render(<RouterProvider router={router} />);
  return { ...view, router };
}

const categoryLinks = [
  ['Software', '/software'],
  ['Robotics', '/robotics'],
  ['Academics', '/academics'],
] as const;

describe('Navbar', () => {
  test('renders a navigation landmark', async () => {
    renderNav();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
  });

  test('brand links home and carries the logo pair', async () => {
    renderNav();
    const brand = await screen.findByRole('link', { name: 'Christopher De Jesus' });
    expect(brand).toHaveAttribute('href', '/');
    const logos = brand.querySelectorAll('img');
    expect(logos).toHaveLength(2);
    for (const logo of logos) {
      expect(logo).toHaveAttribute('alt', '');
    }
  });

  test('brand name stays readable when it is visually hidden below sm', async () => {
    renderNav();
    const brand = await screen.findByRole('link', { name: 'Christopher De Jesus' });
    const name = within(brand).getByText('Christopher De Jesus');
    expect(name).toHaveClass('sr-only', 'sm:not-sr-only');
    expect(name).not.toHaveClass('hidden');
  });

  test('renders About and Contact links', async () => {
    renderNav();
    expect(await screen.findByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
  });

  test('has no Home link, banner image or built-with tagline', async () => {
    renderNav();
    await screen.findByRole('navigation');
    expect(screen.queryByRole('link', { name: 'Home' })).not.toBeInTheDocument();
    expect(screen.queryByAltText('Banner')).not.toBeInTheDocument();
    expect(screen.queryByAltText(/Banner/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Built with React/)).not.toBeInTheDocument();
  });

  test('Projects popover reveals category links only after it is opened', async () => {
    const user = userEvent.setup();
    renderNav();
    const trigger = await screen.findByRole('button', { name: 'Projects' });
    for (const [label] of categoryLinks) {
      expect(screen.queryByRole('link', { name: label })).not.toBeInTheDocument();
    }

    await user.click(trigger);

    for (const [label, href] of categoryLinks) {
      expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', href);
    }
  });

  test('desktop list is hidden below md', async () => {
    renderNav();
    const about = await screen.findByRole('link', { name: 'About' });
    const list = about.closest('ul');
    expect(list).toHaveClass('hidden');
    expect(list).toHaveClass('md:flex');
  });

  test('mobile menu button reveals the mobile links', async () => {
    const user = userEvent.setup();
    renderNav();
    const button = await screen.findByRole('button', { name: 'Open main menu' });
    expect(button).toHaveClass('md:hidden');
    expect(screen.getAllByRole('link', { name: 'About' })).toHaveLength(1);

    await user.click(button);

    const desktopList = screen.getAllByRole('link', { name: 'About' })[0].closest('ul')!;
    const mobileList = screen.getByRole('link', { name: 'Software' }).closest('ul')!;
    expect(mobileList).not.toBe(desktopList);
    const mobile = within(mobileList);
    expect(mobile.getByRole('link', { name: 'About' })).toHaveAttribute('href', '/about');
    for (const [label, href] of categoryLinks) {
      expect(mobile.getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
    expect(mobile.getByRole('link', { name: 'Contact' })).toHaveAttribute('href', '/contact');
  });

  test('mobile menu closes after choosing a link', async () => {
    const user = userEvent.setup();
    renderNav();
    await user.click(await screen.findByRole('button', { name: 'Open main menu' }));
    await user.click(screen.getByRole('link', { name: 'Robotics' }));

    expect(screen.queryByRole('link', { name: 'Robotics' })).not.toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Projects' })).toHaveAttribute(
      'data-status',
      'active',
    );
  });

  test('mobile menu closes when the page changes from outside it', async () => {
    const user = userEvent.setup();
    renderNav('/about');
    const button = await screen.findByRole('button', { name: 'Open main menu' });
    await user.click(button);
    expect(screen.getByRole('link', { name: 'Software' })).toBeInTheDocument();

    // The brand link sits in the bar, outside the menu.
    await user.click(screen.getByRole('link', { name: 'Christopher De Jesus' }));

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Software' })).not.toBeInTheDocument());
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('mobile menu closes when the route changes without a click', async () => {
    const user = userEvent.setup();
    const { router } = renderNav('/about');
    await user.click(await screen.findByRole('button', { name: 'Open main menu' }));
    expect(screen.getByRole('link', { name: 'Software' })).toBeInTheDocument();

    // As a `g` shortcut or the Back button would.
    await act(async () => {
      await router.navigate({ to: '/contact' });
    });

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Software' })).not.toBeInTheDocument());
  });

  test('Projects popover closes when the route changes from elsewhere', async () => {
    const user = userEvent.setup();
    const { router } = renderNav('/about');
    await user.click(await screen.findByRole('button', { name: 'Projects' }));
    expect(await screen.findByRole('link', { name: 'Software' })).toBeInTheDocument();

    await act(async () => {
      await router.navigate({ to: '/contact' });
    });

    await waitFor(() => expect(screen.queryByRole('link', { name: 'Software' })).not.toBeInTheDocument());
  });

  test('the menu button and theme toggle keep the site-wide focus ring', async () => {
    renderNav();
    for (const button of [
      await screen.findByRole('button', { name: 'Open main menu' }),
      screen.getByRole('button', { name: /Switch to (dark|light) theme/ }),
    ]) {
      // A focus-visible:outline-* utility would override the base accent-600 / accent-300 ring.
      expect(button.className).not.toMatch(/focus-visible:outline/);
    }
  });

  test('marks the current page with aria-current', async () => {
    renderNav('/about');
    expect(await screen.findByRole('link', { name: 'About' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: 'Contact' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Christopher De Jesus' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: 'Projects' })).not.toHaveAttribute('data-status');
  });

  test('Projects trigger is active on a category page', async () => {
    renderNav('/robotics');
    expect(await screen.findByRole('button', { name: 'Projects' })).toHaveAttribute(
      'data-status',
      'active',
    );
    expect(screen.getByRole('link', { name: 'About' })).not.toHaveAttribute('aria-current');
  });

  test('is its own view-transition group, so it stays still on route changes', async () => {
    renderNav();
    expect(await screen.findByRole('navigation', { name: 'Main' })).toHaveClass('vt-nav');
  });

  test('every bar link carries the active bar that slides to the current page', async () => {
    renderNav('/about');
    const about = await screen.findByRole('link', { name: 'About' });
    for (const item of [
      about,
      screen.getByRole('link', { name: 'Contact' }),
      screen.getByRole('button', { name: 'Projects' }),
    ]) {
      const bar = item.querySelector(':scope > [data-part="active-bar"]');
      expect(bar).toHaveAttribute('aria-hidden', 'true');
      expect(bar).toHaveClass('nav-active-bar', 'bg-accent-600', 'forced-colors:bg-[CanvasText]');
      expect(item).not.toHaveClass('data-[status=active]:border-accent-600');
    }
    // styles.css shows the bar, and names it for the view transition, only under data-status="active".
    expect(about).toHaveAttribute('data-status', 'active');
    expect(screen.getByRole('link', { name: 'Contact' })).not.toHaveAttribute('data-status', 'active');
  });

  test('shows the reading progress bar along its bottom edge', async () => {
    renderNav();
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    const progress = within(nav).getByTestId('scroll-progress');
    expect(progress).toHaveAttribute('aria-hidden', 'true');
    expect(progress).toHaveClass('absolute', 'inset-x-0', '-bottom-px');
  });

  test('bar links sweep an underline in on hover and focus, motion-safe', async () => {
    renderNav();
    for (const link of [
      await screen.findByRole('link', { name: 'About' }),
      screen.getByRole('link', { name: 'Contact' }),
      screen.getByRole('button', { name: 'Projects' }),
    ]) {
      expect(link).toHaveClass(
        'no-underline',
        'after:scale-x-0',
        'hover:after:scale-x-100',
        'focus-visible:after:scale-x-100',
        'motion-safe:after:transition-transform',
      );
      expect(link).not.toHaveClass('after:transition-transform');
    }
  });

  test('the Projects chevron only turns with a transition under motion-safe', async () => {
    renderNav();
    const chevron = (await screen.findByRole('button', { name: 'Projects' })).querySelector('svg');
    expect(chevron).toHaveClass('motion-safe:transition-transform', 'group-data-open:rotate-180');
    expect(chevron).not.toHaveClass('transition-transform');
  });

  test('the brand logo only moves on hover under motion-safe', async () => {
    renderNav();
    const brand = await screen.findByRole('link', { name: 'Christopher De Jesus' });
    expect(brand).toHaveClass('group', 'no-underline');
    for (const logo of brand.querySelectorAll('img')) {
      expect(logo).toHaveClass('motion-safe:group-hover:-rotate-12');
      expect(logo).not.toHaveClass('group-hover:-rotate-12');
    }
  });

  test('renders the theme toggle', async () => {
    renderNav();
    expect(
      await screen.findByRole('button', { name: /Switch to (dark|light) theme/ }),
    ).toBeInTheDocument();
  });
});
