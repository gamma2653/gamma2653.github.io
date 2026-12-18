import { expect, test, describe, rstest, afterEach } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { routeTree } from '../../src/routeTree.gen';
import { LINKS } from '../../src/data/links';
import { ABOUT_SECTIONS, sectionNumber } from '../../src/lib/about';
import { stubAudio } from '../test-audio';

function renderRoute(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  // @ts-expect-error - test router vs registered router type mismatch
  return render(<RouterProvider router={router} />);
}

/** Renders /about and returns queries scoped to <main> (the nav is excluded). */
async function renderAbout() {
  const view = renderRoute('/about');
  await screen.findByRole('heading', { level: 1, name: 'About Me' });
  const mainElement = screen.getByRole('main');
  return { ...view, mainElement, main: within(mainElement) };
}

/** Shades of the accent backgrounds an element takes on hover, in either theme (`hover:bg-accent-800`, `dark:hover:bg-accent-600`). */
function hoverAccentShades(element: Element): number[] {
  return (element.getAttribute('class') ?? '')
    .split(/\s+/)
    .map((name) => /(?:^|:)hover:bg-accent-(\d+)$/.exec(name)?.[1])
    .filter((shade): shade is string => shade !== undefined)
    .map(Number);
}

const originalPrint = window.print;
const originalScrollIntoView = Element.prototype.scrollIntoView;

afterEach(() => {
  window.print = originalPrint;
  Element.prototype.scrollIntoView = originalScrollIntoView;
});

describe('About Route (/about)', () => {
  test('renders the section headings', async () => {
    const { main } = await renderAbout();
    for (const name of [
      'Experience',
      'Projects',
      'Education',
      'Skills & Frameworks',
      'Achievements & Activities',
      'Beyond Code',
      "Let's Connect",
    ]) {
      expect(main.getByRole('heading', { name })).toBeInTheDocument();
    }
  });

  test('opens with the places of the story over the heading, all hidden in print', async () => {
    const { main } = await renderAbout();
    const header = main.getByRole('heading', { level: 1, name: 'About Me' }).closest('header') as HTMLElement;
    expect(header).toHaveClass('print:hidden');
    const places = within(main.getByRole('list', { name: 'Where I have been' })).getAllByRole('listitem');
    expect(places.map((place) => place.textContent)).toEqual(['The Bronx', 'Ithaca', 'New York']);
    expect(header).toContainElement(main.getByText(/early years in the Bronx/));
  });

  test('separates the introduction from the numbered sections with the shared divider', async () => {
    const { mainElement, main } = await renderAbout();
    const dividers = mainElement.querySelectorAll('[data-part="section-divider"]');
    expect(dividers).toHaveLength(1);
    const header = main.getByRole('heading', { level: 1, name: 'About Me' }).closest('header') as HTMLElement;
    expect(header.nextElementSibling).toBe(dividers[0]);
    expect(dividers[0].nextElementSibling).toHaveAttribute('id', ABOUT_SECTIONS[0].id);
    expect(dividers[0]).toHaveAttribute('aria-hidden', 'true');
    expect(dividers[0]).toHaveClass('print:hidden');
  });

  test('numbers the sections in page order, each a region named by its heading', async () => {
    const { mainElement, main } = await renderAbout();
    const regions = Array.from(mainElement.querySelectorAll('section'));
    expect(regions.map((region) => region.id)).toEqual(ABOUT_SECTIONS.map((section) => section.id));
    ABOUT_SECTIONS.forEach((section, index) => {
      const region = main.getByRole('region', { name: section.title });
      expect(region).toHaveAttribute('id', section.id);
      expect(within(region).getByRole('heading', { level: 2, name: section.title })).toBeInTheDocument();
      expect(within(region).getByText(sectionNumber(index))).toHaveAttribute('aria-hidden', 'true');
    });
  });

  test('the "On this page" buttons scroll to a section and move focus to its heading', async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this);
    };
    const { main } = await renderAbout();
    const jump = within(main.getByRole('navigation', { name: 'On this page' }));
    expect(jump.getAllByRole('button').map((button) => button.textContent)).toEqual(
      ABOUT_SECTIONS.map((section, index) => `${sectionNumber(index)}${section.title}`),
    );

    fireEvent.click(jump.getByRole('button', { name: 'Beyond Code' }));
    const region = main.getByRole('region', { name: 'Beyond Code' });
    expect(scrolled).toEqual([region]);
    expect(within(region).getByRole('heading', { level: 2 })).toHaveFocus();

    fireEvent.click(jump.getByRole('button', { name: 'Resume' }));
    expect(within(main.getByRole('region', { name: 'Resume' })).getByRole('heading', { level: 2 })).toHaveFocus();
  });

  test('keeps the hiking photo and a d20 to roll under Beyond Code', async () => {
    const { main } = await renderAbout();
    const region = within(main.getByRole('region', { name: 'Beyond Code' }));
    expect(region.getByAltText('Hiking Buttermilk Falls')).toBeInTheDocument();
    fireEvent.click(region.getByRole('button', { name: 'Roll a d20' }));
    expect(region.getByRole('status')).toHaveTextContent(/rolled|Natural/);
    // The gorge trail under the photo is decorative.
    const trail = main.getByRole('region', { name: 'Beyond Code' }).querySelector('[data-part="trail-profile"]');
    expect(trail).toHaveAttribute('aria-hidden', 'true');
  });

  test('offers a sound pad under Beyond Code where the browser can make sound, silent until a key is pressed', async () => {
    const audio = stubAudio();
    try {
      const { main } = await renderAbout();
      const region = within(main.getByRole('region', { name: 'Beyond Code' }));
      const pad = region.getByRole('toolbar', { name: 'Sound pad' });
      expect(audio.contexts).toHaveLength(0);
      fireEvent.click(within(pad).getByRole('button', { name: 'E' }));
      expect(audio.started).toBe(1);
      expect(region.getByText('Played E.')).toBeInTheDocument();
    } finally {
      audio.restore();
    }
  });

  test('no longer claims to be job hunting and has no skill ratings', async () => {
    const { mainElement } = await renderAbout();
    expect(mainElement).not.toHaveTextContent(/seeking opportunities/i);
    expect(mainElement).not.toHaveTextContent(/\d+\/10/);
    expect(mainElement).not.toHaveTextContent(/deep but outdated/);
  });

  test('has no mis-decoded characters, and keeps its em dashes and resume separators', async () => {
    const { mainElement, main } = await renderAbout();
    // UTF-8 read as code page 437 turns an em dash (U+2014) into U+0393 U+00C7 U+00F6
    // and the diamond (U+2B25) into U+0393 U+00BC U+00D1. Written as escapes so no editor can mangle them.
    expect(mainElement.textContent).not.toMatch(/ΓÇ|Γ¼/);
    expect(main.getByText(/how things work—particularly/)).toBeInTheDocument();
    expect(main.getByTestId('resume-header')).toHaveTextContent('⬥');
  });

  test('introduces the current roles', async () => {
    const { main } = await renderAbout();
    expect(
      main.getByText(/currently a Software Engineer at Tagup and a part-time Founding Engineer at Saga Healthcare Co/),
    ).toBeInTheDocument();
    expect(main.getByText(/early years in the Bronx/)).toBeInTheDocument();
  });

  test('carries the essay under "Why cognition and computation", outside the printed resume', async () => {
    const { mainElement, main } = await renderAbout();
    const essay = main.getByRole('region', { name: 'Why cognition and computation' });
    expect(within(essay).getByRole('heading', { level: 2, name: 'Why cognition and computation' })).toBeInTheDocument();
    expect(essay).toHaveTextContent(/computational irreducibility/);
    expect(essay).toHaveTextContent(/This led me down/);
    expect(essay).toHaveClass('print:hidden');
    expect(mainElement.querySelector('#resume')).not.toContainElement(essay);
    expect(mainElement.textContent!.match(/computational irreducibility/g)).toHaveLength(1);
  });

  test('lists the resume roles with their dates', async () => {
    const { mainElement } = await renderAbout();
    const resume = within(mainElement.querySelector('#resume') as HTMLElement);
    const entryFor = (company: string) =>
      resume
        .getAllByRole('article')
        .find((article) => within(article).queryByRole('heading', { name: new RegExp(company) }) !== null) as HTMLElement;

    for (const company of ['Tagup', 'Saga Healthcare Co']) {
      const entry = entryFor(company);
      expect(entry).toBeDefined();
      expect(entry).toHaveTextContent('Mar 2026 – Present');
    }
    expect(entryFor('Saga Healthcare Co')).toHaveTextContent('(Part-time)');
    expect(entryFor('Tompkins Consolidated Area Transit')).toHaveTextContent('(Contract)');
    expect(entryFor('aRoboticsCompany')).toHaveTextContent('Sept 2023 – June 2025');
    expect(entryFor('Tagup')).toHaveTextContent(/Contributed to the agent harness and tool-calling layer for Argus/);

    // Four roles and two projects, as on the resume document.
    expect(resume.getAllByRole('article')).toHaveLength(6);
  });

  test('lists the resume projects and points to the category pages for the rest', async () => {
    const { mainElement } = await renderAbout();
    const resume = within(mainElement.querySelector('#resume') as HTMLElement);
    expect(resume.getByRole('heading', { level: 4, name: /Campaign Master - AI-enabled TTRPG Planner/ })).toBeInTheDocument();
    expect(resume.getByRole('heading', { level: 4, name: /C1C0 - Automated Lab Assistant Robot/ })).toBeInTheDocument();
    for (const [name, path] of [['Software', '/software'], ['Robotics', '/robotics'], ['Academics', '/academics']]) {
      expect(resume.getByRole('link', { name }).getAttribute('href')).toContain(path);
    }
  });

  test('renders education from the resume and keeps the influential courses outside it', async () => {
    const { mainElement, main } = await renderAbout();
    const resume = mainElement.querySelector('#resume') as HTMLElement;
    expect(within(resume).getByText('Cornell University')).toBeInTheDocument();
    expect(within(resume).getByText('Class of 2023')).toBeInTheDocument();
    expect(
      within(resume).getByText(/B\.A\. Psychology \(Computational Focus\), Minor in Computer Science/),
    ).toBeInTheDocument();
    expect(resume).toHaveTextContent('Relevant Coursework: Systems Programming');
    expect(resume).not.toContainElement(main.getByRole('heading', { name: 'Influential Courses & Professors' }));
    expect(main.getByText(/Robbert van Renesse/)).toBeInTheDocument();
  });

  test('renders the skills as the resume\'s three lines', async () => {
    const { mainElement } = await renderAbout();
    const resume = mainElement.querySelector('#resume') as HTMLElement;
    expect(resume).toHaveTextContent('Languages: Python, TypeScript, Rust, C++, SQL');
    expect(resume).toHaveTextContent(/Frameworks & Tools: FastAPI, Next\.js/);
    expect(resume).toHaveTextContent(/Specialized: LLM agent tooling/);
  });

  test('renders achievements and activities', async () => {
    const { main } = await renderAbout();
    expect(main.getByRole('heading', { name: 'Cornell Cup Robotics' })).toBeInTheDocument();
    expect(main.getByRole('heading', { name: /Cornell Animal Health Hackathon/ })).toBeInTheDocument();
    expect(main.getByText(/Encompass, a unified veterinarian health portal/)).toBeInTheDocument();
  });

  test('the print button calls window.print', async () => {
    const print = rstest.fn();
    window.print = print;
    const { main } = await renderAbout();
    fireEvent.click(main.getByRole('button', { name: 'Print / save resume as PDF' }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  test('the print button keeps its white text readable on hover in both themes', async () => {
    const { main } = await renderAbout();
    const print = main.getByRole('button', { name: 'Print / save resume as PDF' });
    expect(print).toHaveClass('text-white');
    // White on accent-600 is about 3.7:1, under AA; accent-700 and darker pass.
    const shades = hoverAccentShades(print);
    expect(shades.length).toBeGreaterThan(0);
    for (const shade of shades) expect(shade).toBeGreaterThanOrEqual(700);
  });

  test('only the resume region prints, under a header of public URLs', async () => {
    const { mainElement, main } = await renderAbout();
    const resume = mainElement.querySelector('#resume') as HTMLElement;
    expect(resume).not.toBeNull();
    expect(resume).toHaveAccessibleName('Resume');
    for (const name of ['Experience', 'Projects', 'Education', 'Skills & Frameworks']) {
      expect(within(resume).getByRole('heading', { level: 3, name })).toBeInTheDocument();
    }

    const header = main.getByTestId('resume-header');
    expect(resume).toContainElement(header);
    expect(header).toHaveTextContent('Christopher De Jesus');
    for (const url of ['https://gamma2653.github.io', LINKS.github, LINKS.linkedin]) {
      expect(within(header).getByRole('link', { name: url })).toHaveAttribute('href', url);
    }

    // Everything outside the resume region is hidden when printing.
    for (const sibling of Array.from(resume.parentElement!.children)) {
      if (sibling !== resume) {
        expect(sibling).toHaveClass('print:hidden');
      }
    }
    for (const name of ['Achievements & Activities', 'Beyond Code', "Let's Connect"]) {
      expect(resume).not.toContainElement(main.getByRole('heading', { name }));
    }
    expect(resume).not.toContainElement(main.getByAltText('Hiking Buttermilk Falls'));
  });

  test('keeps the GitHub, LinkedIn and contact links', async () => {
    const { main } = await renderAbout();
    expect(main.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/gamma2653');
    expect(main.getByRole('link', { name: 'LinkedIn' })).toHaveAttribute(
      'href',
      'https://www.linkedin.com/in/cdejesus26/',
    );
    expect(main.getByRole('link', { name: 'contact page' }).getAttribute('href')).toContain('/contact');
  });

  test('the LinkedIn button keeps its white text readable on hover in both themes', async () => {
    const { main } = await renderAbout();
    const linkedin = main.getByRole('link', { name: 'LinkedIn' });
    expect(linkedin).toHaveClass('text-white');
    // White on accent-600 is about 3.7:1, under AA; accent-700 and darker pass.
    const shades = hoverAccentShades(linkedin);
    expect(shades.length).toBeGreaterThan(0);
    for (const shade of shades) expect(shade).toBeGreaterThanOrEqual(700);
  });

  test('publishes no phone number or email address', async () => {
    await renderAbout();
    expect(document.body.textContent).not.toMatch(/\(\d{3}\)\s?\d{3}/);
    expect(document.body.querySelector('a[href^="mailto:"]')).toBeNull();
  });

  test('renders footer copyright', async () => {
    await renderAbout();
    expect(screen.getByText(/All rights reserved/)).toBeInTheDocument();
  });
});
