import clsx from 'clsx';

/**
 * The About page's numbered sections, in page order. A section's element id is
 * `id` and its heading's id is `headingId(id)`. `resume` is also the id the
 * print layout and the end-to-end tests look for.
 */
export const ABOUT_SECTIONS = [
  { id: 'why', title: 'Why cognition and computation' },
  { id: 'resume', title: 'Resume' },
  { id: 'activities', title: 'Achievements & Activities' },
  { id: 'beyond-code', title: 'Beyond Code' },
  { id: 'connect', title: "Let's Connect" },
] as const;

export type AboutSectionId = (typeof ABOUT_SECTIONS)[number]['id'];

export type AboutSectionInfo = {
  id: AboutSectionId;
  title: string;
  /** 0-based position on the page. */
  index: number;
  /** The last section: its spine fades out instead of running on. */
  last: boolean;
};

/** Everything `AboutSection` needs to know about one of `ABOUT_SECTIONS`. */
export function aboutSection(id: AboutSectionId): AboutSectionInfo {
  const index = ABOUT_SECTIONS.findIndex((section) => section.id === id);
  return { id, title: ABOUT_SECTIONS[index].title, index, last: index === ABOUT_SECTIONS.length - 1 };
}

export function headingId(id: string): string {
  return `${id}-heading`;
}

/** 0 -> '01': the number shown beside a section. */
export function sectionNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

/**
 * Classes for an SVG stroke with `pathLength={1}` that draws itself in once
 * `drawn` is true. The undrawn state only applies under `motion-safe:`, so the
 * stroke is always visible under reduced motion.
 */
export function drawIn(drawn: boolean): string {
  return clsx(
    '[stroke-dasharray:1] motion-safe:transition-[stroke-dashoffset] motion-safe:duration-1000 motion-safe:ease-out',
    drawn ? '[stroke-dashoffset:0]' : 'motion-safe:[stroke-dashoffset:1]',
  );
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * Scrolls an About section into view and moves focus to its heading, so
 * keyboard and screen-reader users land where the page went. The URL is left
 * alone: with hash history the fragment holds the route, not an anchor.
 * Returns false when there is no such section.
 */
export function goToSection(id: string, doc: Document = document): boolean {
  const section = doc.getElementById(id);
  if (!section) return false;
  section.scrollIntoView?.({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  doc.getElementById(headingId(id))?.focus({ preventScroll: true });
  return true;
}

export const D20_SIDES = 20;

/** A d20 roll, 1..20, from a source of numbers in [0, 1). */
export function rollD20(random: () => number = Math.random): number {
  const roll = Math.floor(random() * D20_SIDES) + 1;
  return Math.min(D20_SIDES, Math.max(1, roll));
}

/** The line announced after a roll. */
export function describeRoll(roll: number): string {
  if (roll === D20_SIDES) return 'Natural 20! Critical success.';
  if (roll === 1) return 'Natural 1. The dice are not on my side today.';
  const article = roll === 8 || roll === 11 || roll === 18 ? 'an' : 'a';
  return `You rolled ${article} ${roll}.`;
}
