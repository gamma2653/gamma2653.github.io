import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { url } from './pages';

// Page hero touches (src/components/page-header.tsx, hero-motif.tsx): the
// About, Contact and project page headers rise in (Home has its own entrance),
// and the project pages draw a line-art motif beside the heading. All of it
// is decorative and motion-safe.

const MOTIFS = [
  { path: '/software', motif: 'circuit' },
  { path: '/robotics', motif: 'gears' },
  { path: '/academics', motif: 'raster' },
] as const;

/** Headers with the shared staggered entrance (Home has its own, see home.e2e.ts). */
const ENTERING = ['/about', '/software', '/robotics', '/academics', '/contact'] as const;

/** The motif is shown from Tailwind's sm breakpoint. */
function isWide(page: Page): boolean {
  return (page.viewportSize()?.width ?? 0) >= 640;
}

/** Opens a page and returns the header that holds its h1. */
async function openHeader(page: Page, path: string): Promise<Locator> {
  await page.goto(url(path));
  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  return heading.locator('xpath=ancestor::header[1]');
}

function animationNames(header: Locator): Promise<string[]> {
  return header.evaluate((element) =>
    element
      .getAnimations({ subtree: true })
      .filter((animation) => 'animationName' in animation)
      .map((animation) => (animation as CSSAnimation).animationName),
  );
}

/** Waits until everything in the header that is moving has finished. */
function settled(header: Locator): Promise<void> {
  return header.evaluate(async (element) => {
    await Promise.allSettled(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
  });
}

for (const { path, motif } of MOTIFS) {
  test.describe(`${path} hero motif`, () => {
    test('is decorative, click-through, and shown beside the heading from sm', async ({ page }) => {
      const header = await openHeader(page, path);
      const art = header.locator(`svg[data-motif="${motif}"]`);
      await expect(art).toHaveCount(1);
      await expect(art).toHaveAttribute('aria-hidden', 'true');
      expect(await art.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
      if (isWide(page)) {
        await expect(art).toBeVisible();
        await expect(art).toHaveAttribute('data-drawn', 'true');
      } else {
        await expect(art).toBeHidden();
      }
    });

    test('is not printed', async ({ page }) => {
      const header = await openHeader(page, path);
      await page.emulateMedia({ media: 'print' });
      await expect(header.locator('svg[data-motif]')).toBeHidden();
    });

    test.describe('in forced-colors mode', () => {
      test.use({ forcedColors: 'active' });

      test('is not shown', async ({ page, browserName }) => {
        test.skip(browserName !== 'chromium', 'Playwright emulates forced colours in Chromium only');
        const header = await openHeader(page, path);
        await expect(header.locator('svg[data-motif]')).toBeHidden();
      });
    });
  });
}

test.describe('page headers under reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  for (const path of ENTERING) {
    test(`${path}: nothing in the header moves, and any motif is drawn in full`, async ({ page }) => {
      const header = await openHeader(page, path);
      expect(await header.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
      const art = header.locator('svg[data-motif]');
      if ((await art.count()) > 0) await expect(art).toHaveAttribute('data-drawn', 'true');
    });
  }
});

test.describe('page headers with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  for (const path of ENTERING) {
    test(`${path}: the header rises in and settles fully visible`, async ({ page }) => {
      const header = await openHeader(page, path);
      expect(await animationNames(header)).toContain('hero-in');
      await settled(header);
      const heading = page.getByRole('heading', { level: 1 });
      expect(await heading.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');
    });
  }

  test('/robotics: the gears and the servo horn turn once and come to rest', async ({ page }) => {
    const header = await openHeader(page, '/robotics');
    test.skip(!isWide(page), 'the motif is only shown from the sm breakpoint');
    const turning = header.locator('[data-part="gear"], [data-part="servo-horn"]');
    await expect(turning).toHaveCount(3);
    // Read from the computed style rather than getAnimations(): hero-turn fills backwards only, so a
    // turn that has already finished (page.goto waits for the load event) is no longer listed.
    for (const part of await turning.all()) {
      expect(
        await part.evaluate((element) => {
          const style = getComputedStyle(element);
          return [style.animationName, style.animationIterationCount];
        }),
      ).toEqual(['hero-turn', '1']);
    }
    await settled(header);
    for (const part of await turning.all()) {
      expect(await part.evaluate((element) => getComputedStyle(element).transform)).toBe('none');
    }
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    for (const path of ENTERING) {
      test(`${path}: the header has no WCAG 2.1 A/AA violations once it has entered (${colorScheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme });
        const header = await openHeader(page, path);
        await settled(header);
        const { violations } = await new AxeBuilder({ page })
          .include('header:has(h1)')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(
          violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
        ).toEqual([]);
      });
    }
  }
});
