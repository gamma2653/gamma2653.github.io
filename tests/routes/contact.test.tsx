import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { LINKS } from '../../src/data/links';
import { HERO_ENTER, HERO_STAGGER_MS } from '../../src/lib/page-hero';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

describe('Contact Route (/contact)', () => {
  test('renders Get in Touch heading', async () => {
    renderRoute('/contact');
    expect(
      await screen.findByRole('heading', { name: /Get in Touch/ }),
    ).toBeInTheDocument();
  });

  test('does not embed an iframe', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    expect(document.querySelector('iframe')).toBeNull();
  });

  test('links to the contact form in a new tab', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const formLink = screen
      .getAllByRole('link')
      .find((el) => el.getAttribute('href') === LINKS.contactForm);
    expect(formLink).toBeDefined();
    expect(formLink).toHaveAttribute('target', '_blank');
    expect(formLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('renders LinkedIn link in page content', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    // Find the LinkedIn link in the contact page content (not nav)
    const links = screen.getAllByRole('link');
    const linkedinLink = links.find(
      (el) =>
        el.getAttribute('href') === 'https://www.linkedin.com/in/cdejesus26/' &&
        el.textContent?.includes('LinkedIn'),
    );
    expect(linkedinLink).toBeDefined();
  });

  test('lists three numbered channels, the contact form first', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const main = within(screen.getByRole('main'));
    const items = within(main.getByRole('list')).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByRole('link')).toHaveAttribute('href', LINKS.contactForm);
    expect(items[0]).toHaveTextContent('01Direct line');
    expect(within(items[1]).getByRole('link', { name: 'LinkedIn' })).toBeInTheDocument();
    expect(within(items[2]).getByRole('link', { name: 'GitHub' })).toBeInTheDocument();
  });

  test('the synapse drawing and card nodes are decorative and move only under motion-safe', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const main = screen.getByRole('main');
    expect(main.querySelector('header svg')).toHaveAttribute('aria-hidden', 'true');
    expect(main.querySelectorAll('[data-part="node"][aria-hidden="true"]')).toHaveLength(3);
    const animated = [...main.querySelectorAll('[class*="animate-"]')];
    expect(animated.length).toBeGreaterThan(0);
    for (const element of animated) {
      const names = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
      for (const name of names) expect(name.startsWith('motion-safe:')).toBe(true);
    }
  });

  test('the header rises in part by part with the shared entrance', async () => {
    renderRoute('/contact');
    const heading = await screen.findByRole('heading', { level: 1, name: /Get in Touch/ });
    expect(heading).toHaveClass(HERO_ENTER);
    const header = heading.closest('header') as HTMLElement;
    const entering = Array.from(header.querySelectorAll<HTMLElement | SVGElement>('[class*="animate-hero-in"]'));
    expect(entering.map((element) => element.tagName.toLowerCase())).toEqual(['p', 'h1', 'div', 'div']);
    // The last step carries the synapse with its button.
    expect(entering[3].querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(within(entering[3] as HTMLElement).getByRole('button', { name: 'Send a spike' })).toBeInTheDocument();
    expect(entering.map((element) => element.style.animationDelay)).toEqual(
      [0, 1, 2, 3].map((step) => `${step * HERO_STAGGER_MS}ms`),
    );
  });

  test('Send a spike sends one across the synapse and counts it in a status line', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const header = screen.getByRole('heading', { level: 1 }).closest('header') as HTMLElement;
    const button = within(header).getByRole('button', { name: 'Send a spike' });
    const status = within(header).getByRole('status');
    expect(status).toBeEmptyDOMElement();
    expect(header.querySelector('[data-part="synapse-spike"]')).toBeNull();

    fireEvent.click(button);
    expect(status).toHaveTextContent('1 spike crossed from you to me.');
    const spike = header.querySelector('[data-part="synapse-spike"]');
    // Invisible at rest, so under reduced motion (and after it has run) nothing is left on the axon.
    expect(spike).toHaveClass('opacity-0', 'motion-safe:animate-synapse-spike');
    const transmitters = header.querySelectorAll('[data-part="transmitter"]');
    expect(transmitters).toHaveLength(3);
    for (const dot of transmitters) expect(dot).toHaveClass('motion-safe:animate-transmit-once');

    fireEvent.click(button);
    expect(status).toHaveTextContent('2 spikes crossed from you to me.');
    // Every animation is still motion-safe after sending.
    for (const element of header.querySelectorAll('[class*="animate-"]')) {
      const names = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
      for (const name of names) expect(name.startsWith('motion-safe:')).toBe(true);
    }
  });

  test('separates the channels from the closing line with the shared divider', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const main = screen.getByRole('main');
    const dividers = main.querySelectorAll('[data-part="section-divider"]');
    expect(dividers).toHaveLength(1);
    expect(within(main).getByRole('list').nextElementSibling).toBe(dividers[0]);
    expect(dividers[0].nextElementSibling).toHaveTextContent(/Every channel ends at the same neuron/);
    expect(dividers[0]).toHaveAttribute('aria-hidden', 'true');
  });

  test('renders GitHub link in page content', async () => {
    renderRoute('/contact');
    await screen.findByRole('heading', { name: /Get in Touch/ });
    const links = screen.getAllByRole('link');
    const githubLink = links.find(
      (el) =>
        el.getAttribute('href') === 'https://github.com/gamma2653' &&
        el.textContent?.includes('GitHub'),
    );
    expect(githubLink).toBeDefined();
  });
});
