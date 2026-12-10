// Helpers for the not-found page: where a lost visitor most likely meant to go.

/** The not-found page's name in the document title (`pageTitle(NOT_FOUND_PAGE)`). */
export const NOT_FOUND_PAGE = 'Page not found';

/** The pages a lost visitor can be sent to, in nav order. */
export const SITE_PAGES = [
  { path: '/', label: 'Home' },
  { path: '/about', label: 'About' },
  { path: '/software', label: 'Software' },
  { path: '/robotics', label: 'Robotics' },
  { path: '/academics', label: 'Academics' },
  { path: '/contact', label: 'Contact' },
] as const;

export type SitePage = (typeof SITE_PAGES)[number];

/** Words people try for a page that has another name here. */
const ALIASES = new Map<string, SitePage['path']>([
  ['home', '/'],
  ['index', '/'],
  ['index.html', '/'],
  ['resume', '/about'],
  ['cv', '/about'],
  ['me', '/about'],
  ['projects', '/software'],
  ['portfolio', '/software'],
  ['code', '/software'],
  ['research', '/academics'],
  ['papers', '/academics'],
  ['email', '/contact'],
  ['hire', '/contact'],
]);

/** The first segment of a path, in lower case: `/Software/x?y` gives `software`, `/` gives ``. */
export function firstSegment(path: string): string {
  const [withoutQuery] = path.trim().toLowerCase().split(/[?#]/);
  return withoutQuery.split('/').find((part) => part.length > 0) ?? '';
}

/** Levenshtein distance: the fewest single-character edits that turn `a` into `b`. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}

/** How many typos a guess at this page name may have: two, or a third of a long name. */
function allowedTypos(name: string): number {
  return Math.max(2, Math.floor(name.length / 3));
}

/**
 * The page a missing path most likely meant, or `undefined` when none is close.
 * In order: a known alias (`/resume` is About), a prefix either way (`/ab`,
 * `/contact-me`, `/software/anything`), then the nearest page name within a
 * few typos (`/abuot`, `/sofware`). Ties go to the earlier page in nav order.
 */
export function closestPage(path: string): SitePage | undefined {
  const segment = firstSegment(path);
  if (!segment) return undefined;

  const alias = ALIASES.get(segment);
  if (alias !== undefined) return SITE_PAGES.find((page) => page.path === alias);

  let best: SitePage | undefined;
  let bestScore = Infinity;
  for (const page of SITE_PAGES) {
    const name = page.path.slice(1);
    if (!name) continue;
    const prefix = segment.startsWith(name) || (segment.length >= 2 && name.startsWith(segment));
    const score = prefix ? 0 : editDistance(segment, name);
    if (score < bestScore) {
      best = page;
      bestScore = score;
    }
  }
  return best && bestScore <= allowedTypos(best.path.slice(1)) ? best : undefined;
}
