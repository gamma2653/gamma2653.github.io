import { expect, test, describe } from '@rstest/core';
import { render } from '@testing-library/react';
import ProjectArt from '../../src/components/project-art';
import type { ProjectCategory } from '../../src/data/projects';
import { MAX_SHAPES, projectArt } from '../../src/lib/project-art';

const CATEGORIES: ProjectCategory[] = ['software', 'robotics', 'academics'];
const SHAPES = 'path, circle, rect';

function classTokens(root: Element): string[] {
  return [root, ...root.querySelectorAll('*')].flatMap((element) =>
    (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean),
  );
}

describe('ProjectArt', () => {
  test('renders a decorative svg tagged with its family', () => {
    const { getByTestId } = render(<ProjectArt seed="sample" category="academics" testId="art" />);
    const art = getByTestId('art');
    expect(art).toHaveAttribute('aria-hidden', 'true');
    expect(art).toHaveAttribute('data-family', 'raster');
    expect(art).toHaveClass('aspect-video');
    expect(art.querySelector('svg')).toHaveAttribute('viewBox', '0 0 160 90');
  });

  test('draws the same art for the same seed and different art for different seeds', () => {
    const first = render(<ProjectArt seed="alpha" category="software" />).container.innerHTML;
    const again = render(<ProjectArt seed="alpha" category="software" />).container.innerHTML;
    const other = render(<ProjectArt seed="beta" category="software" />).container.innerHTML;
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  test('draws one element per generated shape, within the cap', () => {
    for (const category of CATEGORIES) {
      const { container, unmount } = render(<ProjectArt seed="sample" category={category} />);
      const count = container.querySelectorAll(SHAPES).length;
      expect(count).toBe(projectArt('sample', category).shapes.length);
      expect(count).toBeLessThanOrEqual(MAX_SHAPES);
      unmount();
    }
  });

  test('the glyph is a small svg without the faint background lines', () => {
    const { getByTestId } = render(
      <ProjectArt seed="sample" category="robotics" variant="glyph" testId="glyph" className="mr-2" />,
    );
    const glyph = getByTestId('glyph');
    expect(glyph.tagName.toLowerCase()).toBe('svg');
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
    expect(glyph).toHaveAttribute('data-family', 'circuit');
    expect(glyph).toHaveClass('h-5', 'w-9', 'mr-2');
    const expected = projectArt('sample', 'robotics').shapes.filter((shape) => !shape.texture);
    expect(glyph.querySelectorAll(SHAPES)).toHaveLength(expected.length);
    expect(expected.length).toBeLessThan(projectArt('sample', 'robotics').shapes.length);
  });

  test('no glyph draws a faint stroke', () => {
    for (const category of CATEGORIES) {
      for (const seed of ['alpha', 'beta', 'blockhider', 'storyboard-workshop']) {
        const { getByTestId, unmount } = render(
          <ProjectArt seed={seed} category={category} variant="glyph" testId="glyph" />,
        );
        const faint = [...getByTestId('glyph').querySelectorAll(SHAPES)].filter(
          (shape) => shape.getAttribute('stroke-opacity') === '0.3' || shape.getAttribute('fill-opacity') === '0.3',
        );
        expect(faint).toEqual([]);
        unmount();
      }
    }
  });

  test('the robotics glyph is the arm and the live trace, with no stray pads', () => {
    for (const seed of ['alpha', 'beta', 'blockhider', 'storyboard-workshop']) {
      const { getByTestId, unmount } = render(
        <ProjectArt seed={seed} category="robotics" variant="glyph" testId="glyph" />,
      );
      const glyph = getByTestId('glyph');
      // Three joints, plus the live trace's via and end pad.
      expect(glyph.querySelectorAll('circle')).toHaveLength(5);
      // The live trace and the arm.
      expect(glyph.querySelectorAll('path')).toHaveLength(2);
      // The arm's base.
      expect(glyph.querySelectorAll('rect')).toHaveLength(1);
      unmount();
    }
  });

  test('the raster glyph keeps its burst band and leaves out the threshold line', () => {
    const { getByTestId } = render(<ProjectArt seed="sample" category="academics" variant="glyph" testId="glyph" />);
    const glyph = getByTestId('glyph');
    const band = glyph.querySelectorAll('rect');
    expect(band).toHaveLength(1);
    expect(band[0]).toHaveAttribute('fill-opacity', '0.6');
    // Five somata, five tick rows and the membrane trace.
    expect(glyph.querySelectorAll('circle')).toHaveLength(5);
    expect(glyph.querySelectorAll('path')).toHaveLength(6);
  });

  test('the software glyph keeps its code outline, so its left half is not empty', () => {
    for (const seed of ['alpha', 'beta', 'blockhider', 'storyboard-workshop']) {
      const { getByTestId, unmount } = render(
        <ProjectArt seed={seed} category="software" variant="glyph" testId="glyph" />,
      );
      const outline = [...getByTestId('glyph').querySelectorAll('rect')];
      expect(outline.length).toBeGreaterThanOrEqual(6);
      for (const line of outline) {
        expect(Number(line.getAttribute('x')) + Number(line.getAttribute('width'))).toBeLessThan(80);
        // Drawn at the soft tone: the faint one would vanish at glyph size.
        expect(line).toHaveAttribute('fill-opacity', '0.6');
      }
      // Faint strokes are still left out.
      const strokes = [...getByTestId('glyph').querySelectorAll(SHAPES)].filter(
        (shape) => shape.getAttribute('stroke-opacity') === '0.3',
      );
      expect(strokes).toEqual([]);
      unmount();
    }
  });

  test('paints only in currentColor', () => {
    for (const category of CATEGORIES) {
      const { container, unmount } = render(<ProjectArt seed="sample" category={category} />);
      for (const shape of container.querySelectorAll(SHAPES)) {
        expect([null, 'currentColor']).toContain(shape.getAttribute('stroke'));
        expect([null, 'none', 'currentColor']).toContain(shape.getAttribute('fill'));
      }
      unmount();
    }
  });

  test('uses accent and gray colour tokens only', () => {
    for (const category of CATEGORIES) {
      for (const variant of ['thumbnail', 'glyph'] as const) {
        const { container, unmount } = render(<ProjectArt seed="sample" category={category} variant={variant} />);
        const colours = classTokens(container)
          .map((token) => token.split(':').pop() ?? '')
          .filter((utility) => /^(text|bg|fill|stroke)-/.test(utility));
        expect(colours.length).toBeGreaterThan(0);
        for (const utility of colours) {
          expect(utility).toMatch(/^(?:(?:text|bg|fill|stroke)-(?:accent|gray)-\d+|fill-\[Canvas\])$/);
        }
        unmount();
      }
    }
  });

  test('outlined shapes fall back to Canvas under forced colours', () => {
    const { container } = render(<ProjectArt seed="sample" category="robotics" />);
    const outlined = [...container.querySelectorAll(SHAPES)].filter((shape) =>
      (shape.getAttribute('class') ?? '').includes('fill-accent-50'),
    );
    expect(outlined.length).toBeGreaterThan(0);
    for (const shape of outlined) {
      expect(shape.getAttribute('class')).toContain('forced-colors:fill-[Canvas]');
      expect(shape).not.toHaveAttribute('fill');
    }
  });

  test('an unknown category draws the fallback family instead of breaking the page', () => {
    const { getByTestId } = render(<ProjectArt seed="sample" category={'games' as ProjectCategory} testId="art" />);
    const art = getByTestId('art');
    expect(art).toHaveAttribute('data-family', 'graph');
    expect(art.querySelectorAll(SHAPES).length).toBeGreaterThan(0);
  });

  test('every movement is motion-safe, so reduced motion shows the art still', () => {
    for (const category of CATEGORIES) {
      const { container, unmount } = render(<ProjectArt seed="sample" category={category} />);
      const tokens = classTokens(container);
      expect(tokens).toContain('motion-safe:group-hover:animate-pulse');
      expect(tokens).toContain('motion-safe:group-hover:scale-105');
      const moving = tokens.filter((token) => /animate-|transition|duration-|ease-|scale-|translate-/.test(token));
      expect(moving.filter((token) => !token.startsWith('motion-safe:'))).toEqual([]);
      unmount();
    }
  });
});
