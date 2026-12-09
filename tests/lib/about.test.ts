import { expect, test, describe, afterEach } from '@rstest/core';
import {
  ABOUT_SECTIONS,
  aboutSection,
  describeRoll,
  drawIn,
  goToSection,
  headingId,
  rollD20,
  sectionNumber,
} from '../../src/lib/about';

const originalScrollIntoView = Element.prototype.scrollIntoView;
const originalMatchMedia = window.matchMedia;

afterEach(() => {
  Element.prototype.scrollIntoView = originalScrollIntoView;
  window.matchMedia = originalMatchMedia;
  document.body.innerHTML = '';
});

function recordScrolls() {
  const calls: Array<{ element: Element; options: unknown }> = [];
  Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) {
    calls.push({ element: this, options });
  };
  return calls;
}

describe('About sections', () => {
  test('have unique ids and keep the resume at #resume', () => {
    const ids = ABOUT_SECTIONS.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('resume');
  });

  test('aboutSection gives the position, title and whether it is the last', () => {
    expect(aboutSection('why')).toEqual({ id: 'why', title: 'Why cognition and computation', index: 0, last: false });
    expect(aboutSection('resume')).toMatchObject({ index: 1, last: false });
    expect(aboutSection('connect')).toEqual({ id: 'connect', title: "Let's Connect", index: 4, last: true });
  });

  test('numbers sections from 01 and names heading ids after the section', () => {
    expect(sectionNumber(0)).toBe('01');
    expect(sectionNumber(4)).toBe('05');
    expect(sectionNumber(9)).toBe('10');
    expect(headingId('why')).toBe('why-heading');
    expect(headingId('resume')).toBe('resume-heading');
  });
});

describe('drawIn', () => {
  test('hides the stroke only under motion-safe until drawn', () => {
    const hidden = drawIn(false).split(' ');
    expect(hidden).toContain('motion-safe:[stroke-dashoffset:1]');
    expect(hidden).not.toContain('[stroke-dashoffset:1]');
    expect(hidden).toContain('[stroke-dasharray:1]');

    const drawn = drawIn(true).split(' ');
    expect(drawn).toContain('[stroke-dashoffset:0]');
    expect(drawn).not.toContain('motion-safe:[stroke-dashoffset:1]');
  });

  test('animates only under motion-safe', () => {
    for (const token of drawIn(false).split(' ')) {
      if (token.includes('transition') || token.includes('duration')) {
        expect(token.startsWith('motion-safe:')).toBe(true);
      }
    }
  });
});

describe('goToSection', () => {
  function renderSection() {
    document.body.innerHTML =
      '<section id="why"><h2 id="why-heading" tabindex="-1">Why</h2><p>Body</p></section>';
    return {
      section: document.getElementById('why') as HTMLElement,
      heading: document.getElementById('why-heading') as HTMLElement,
    };
  }

  test('scrolls the section into view smoothly and focuses its heading', () => {
    const calls = recordScrolls();
    const { section, heading } = renderSection();
    expect(goToSection('why')).toBe(true);
    expect(calls).toEqual([{ element: section, options: { behavior: 'smooth', block: 'start' } }]);
    expect(heading).toHaveFocus();
  });

  test('jumps without smooth scrolling under reduced motion', () => {
    const calls = recordScrolls();
    window.matchMedia = ((query: string) => ({ matches: query.includes('reduce') })) as unknown as typeof window.matchMedia;
    renderSection();
    goToSection('why');
    expect(calls[0].options).toEqual({ behavior: 'auto', block: 'start' });
  });

  test('still focuses the heading where scrollIntoView is missing', () => {
    Element.prototype.scrollIntoView = undefined as unknown as Element['scrollIntoView'];
    const { heading } = renderSection();
    expect(goToSection('why')).toBe(true);
    expect(heading).toHaveFocus();
  });

  test('returns false for a section that is not on the page', () => {
    const calls = recordScrolls();
    renderSection();
    expect(goToSection('nowhere')).toBe(false);
    expect(calls).toEqual([]);
  });
});

describe('d20', () => {
  test('maps the random source onto 1..20', () => {
    expect(rollD20(() => 0)).toBe(1);
    expect(rollD20(() => 0.049)).toBe(1);
    expect(rollD20(() => 0.05)).toBe(2);
    expect(rollD20(() => 0.5)).toBe(11);
    expect(rollD20(() => 0.999999)).toBe(20);
  });

  test('never leaves 1..20, even for a source out of range', () => {
    expect(rollD20(() => 1)).toBe(20);
    expect(rollD20(() => -0.5)).toBe(1);
    for (let i = 0; i < 200; i += 1) {
      const roll = rollD20();
      expect(Number.isInteger(roll)).toBe(true);
      expect(roll).toBeGreaterThanOrEqual(1);
      expect(roll).toBeLessThanOrEqual(20);
    }
  });

  test('describes criticals, fumbles and the rest with the right article', () => {
    expect(describeRoll(20)).toBe('Natural 20! Critical success.');
    expect(describeRoll(1)).toMatch(/^Natural 1\./);
    expect(describeRoll(8)).toBe('You rolled an 8.');
    expect(describeRoll(11)).toBe('You rolled an 11.');
    expect(describeRoll(18)).toBe('You rolled an 18.');
    expect(describeRoll(2)).toBe('You rolled a 2.');
    expect(describeRoll(17)).toBe('You rolled a 17.');
  });
});
