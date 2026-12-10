import { expect, test, describe } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import PageHeader from '../../src/components/page-header';
import { HERO_ENTER, HERO_STAGGER_MS } from '../../src/lib/page-hero';

/** Every class token on the element and everything inside it (SVG included). */
function classTokens(root: Element): string[] {
  return [root, ...Array.from(root.querySelectorAll('*'))].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(/ +/).filter(Boolean),
  );
}

describe('PageHeader', () => {
  test('renders the title as an h1 in the display font', () => {
    render(<PageHeader title="About Me" />);
    const heading = screen.getByRole('heading', { level: 1, name: 'About Me' });
    expect(heading).toHaveClass('font-display');
  });

  test('is left-aligned and constrained to prose width', () => {
    render(<PageHeader title="About Me" />);
    const header = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement;
    expect(header.tagName).toBe('HEADER');
    expect(header).toHaveClass('max-w-prose');
    expect(header).not.toHaveClass('text-center');
  });

  test('renders no lead block without children', () => {
    render(<PageHeader title="About Me" />);
    const header = screen.getByRole('heading', { level: 1 }).parentElement as HTMLElement;
    expect(header.children).toHaveLength(1);
  });

  test('renders children as the lead block', () => {
    render(<PageHeader title="About Me"><p>Lead text</p></PageHeader>);
    expect(screen.getByText('Lead text').parentElement).toHaveClass('mt-3', 'space-y-2');
  });

  test('renders a kicker above the heading', () => {
    render(<PageHeader title="Software" kicker="Things I build" />);
    const kicker = screen.getByText('Things I build');
    expect(kicker.tagName).toBe('P');
    const heading = screen.getByRole('heading', { level: 1, name: 'Software' });
    expect(kicker.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(heading).toHaveClass('mt-2');
  });

  test('without a motif, draws nothing and animates nothing', () => {
    const { container } = render(
      <PageHeader title="About Me" kicker="Kicker"><p>Lead text</p></PageHeader>,
    );
    expect(container.querySelector('svg')).toBeNull();
    expect(classTokens(container).filter((token) => token.includes('animate-'))).toEqual([]);
  });

  describe('with a motif', () => {
    function renderHero() {
      render(
        <PageHeader title="Software" kicker="Things I build" motif="circuit">
          <p>Lead text</p>
        </PageHeader>,
      );
      const heading = screen.getByRole('heading', { level: 1, name: 'Software' });
      return { heading, header: heading.closest('header') as HTMLElement };
    }

    test('draws the motif beside the text, decorative and only from sm', () => {
      const { heading, header } = renderHero();
      expect(header).toHaveAttribute('data-motif', 'circuit');
      expect(heading.parentElement).toHaveClass('max-w-prose');
      const art = header.querySelector('svg') as SVGSVGElement;
      expect(art).toHaveAttribute('aria-hidden', 'true');
      expect(art).toHaveAttribute('data-motif', 'circuit');
      expect(art).toHaveClass('hero-motif', 'hidden', 'sm:block');
    });

    test('kicker, heading and lead rise in one beat apart', () => {
      const { heading } = renderHero();
      const parts = [screen.getByText('Things I build'), heading, screen.getByText('Lead text').parentElement as HTMLElement];
      parts.forEach((part, index) => {
        expect(part).toHaveClass(HERO_ENTER);
        expect(part.style.animationDelay).toBe(`${index * HERO_STAGGER_MS}ms`);
      });
    });

    test('moves only under motion-safe', () => {
      const { header } = renderHero();
      const moving = classTokens(header).filter((token) => /transition|duration-|animate-/.test(token));
      expect(moving.length).toBeGreaterThan(0);
      expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
    });
  });
});
