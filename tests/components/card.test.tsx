import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { createPortal } from 'react-dom';
import Card from '../../src/components/card';

const tiltX = (element: HTMLElement) => element.style.getPropertyValue('--card-tilt-x');

describe('Card', () => {
  test('renders children on a div surface by default', () => {
    render(<Card reveal={false}>Body</Card>);
    const card = screen.getByText('Body');
    expect(card.tagName).toBe('DIV');
    expect(card).toHaveClass('rounded-xl', 'border', 'bg-white', 'dark:bg-gray-800', 'shadow-sm');
  });

  test('renders the requested element', () => {
    render(<Card as="article" reveal={false}>Body</Card>);
    expect(screen.getByText('Body').tagName).toBe('ARTICLE');
  });

  test('has no hover lift unless interactive', () => {
    render(<Card reveal={false}>Body</Card>);
    const card = screen.getByText('Body');
    expect(card).not.toHaveClass('hover:shadow-lg');
    expect(card).not.toHaveClass('motion-safe:hover:-translate-y-1');
  });

  test('adds motion-safe hover lift when interactive', () => {
    render(<Card interactive reveal={false}>Body</Card>);
    const card = screen.getByText('Body');
    expect(card).toHaveClass(
      'motion-safe:transition',
      'motion-safe:hover:-translate-y-1',
      'hover:shadow-lg',
      'hover:border-accent-400',
    );
    expect(card).not.toHaveClass('hover:-translate-y-1');
  });

  test('settles back when pressed and lifts for keyboard focus inside, motion-safe', () => {
    render(<Card interactive reveal={false}>Body</Card>);
    const card = screen.getByText('Body');
    expect(card).toHaveClass(
      'motion-safe:active:translate-y-0',
      'active:shadow-md',
      'has-focus-visible:border-accent-400',
      'motion-safe:has-focus-visible:-translate-y-1',
      'hover:shadow-accent-900/10',
    );
    expect(card).not.toHaveClass('active:translate-y-0');
    expect(card).not.toHaveClass('has-focus-visible:-translate-y-1');
  });

  test('has no spotlight unless asked', () => {
    const { container } = render(<Card interactive reveal={false}>Body</Card>);
    expect(container.querySelector('[data-part="card-spotlight"]')).toBeNull();
    expect(screen.getByText('Body')).not.toHaveClass('card-tilt');
  });

  test('spotlight adds a decorative light layer behind the content and a tilt host', () => {
    render(<Card spotlight reveal={false}>Body</Card>);
    const surface = screen.getByText('Body');
    const light = surface.querySelector(':scope > [data-part="card-spotlight"]') as HTMLElement;
    expect(light).not.toBeNull();
    expect(light).toHaveAttribute('aria-hidden', 'true');
    expect(light).toHaveClass('card-spotlight');
    expect(light).toBeEmptyDOMElement();
    expect(surface.firstElementChild).toBe(light);
    expect(surface).toHaveClass('card-tilt', 'relative', 'isolate', 'motion-safe:transition');
    expect(surface).not.toHaveClass('transition');
  });

  test('with reveal, the light sits on the surface, not on the wrapper', () => {
    render(<Card as="article" spotlight>Body</Card>);
    const surface = screen.getByText('Body');
    const wrapper = surface.parentElement as HTMLElement;
    expect(wrapper.tagName).toBe('ARTICLE');
    expect(wrapper).not.toHaveClass('card-tilt');
    expect(surface).toHaveClass('card-tilt');
    expect(surface.querySelector(':scope > [data-part="card-spotlight"]')).not.toBeNull();
  });

  test('spotlight settles when the pointer leaves or focus moves out', () => {
    render(
      <Card spotlight reveal={false}>
        <span>Body</span>
        <a href="#inside">Inside</a>
      </Card>,
    );
    const surface = screen.getByText('Body').parentElement as HTMLElement;

    surface.style.setProperty('--card-tilt-x', '2deg');
    fireEvent.pointerLeave(surface);
    expect(tiltX(surface)).toBe('');

    surface.style.setProperty('--card-tilt-x', '2deg');
    fireEvent.blur(screen.getByRole('link', { name: 'Inside' }));
    expect(tiltX(surface)).toBe('');
  });

  test('spotlight ignores events that bubble up from a portal, like an open image dialog', () => {
    const elsewhere = document.createElement('div');
    document.body.append(elsewhere);
    try {
      render(
        <Card spotlight reveal={false}>
          <span>Body</span>
          {createPortal(<button type="button">In a dialog</button>, elsewhere)}
        </Card>,
      );
      const surface = screen.getByText('Body').parentElement as HTMLElement;
      surface.style.setProperty('--card-tilt-x', '2deg');
      const button = screen.getByRole('button', { name: 'In a dialog' });
      fireEvent.pointerMove(button);
      fireEvent.focus(button);
      fireEvent.blur(button);
      expect(tiltX(surface)).toBe('2deg');
    } finally {
      elsewhere.remove();
    }
  });

  test('merges className onto the surface', () => {
    render(<Card reveal={false} className="custom-card">Body</Card>);
    expect(screen.getByText('Body')).toHaveClass('custom-card', 'rounded-xl');
  });

  test('wraps the surface in a Reveal that takes the `as` tag by default', () => {
    render(<Card as="li" interactive className="custom-card">Body</Card>);
    const surface = screen.getByText('Body');
    expect(surface).toHaveClass('custom-card', 'rounded-xl', 'hover:shadow-lg');
    const wrapper = surface.parentElement as HTMLElement;
    expect(wrapper.tagName).toBe('LI');
    // jsdom has no IntersectionObserver, so the content is revealed at once.
    expect(wrapper).toHaveAttribute('data-revealed', 'true');
    expect(surface).toBeVisible();
  });
});
