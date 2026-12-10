import { expect, test, type Page } from '@playwright/test';
import { url } from './pages';

// The section dividers on About (below the header) and Contact (between the
// channels and the closing line): the shared SectionDivider from the other
// pages. Decorative, drawn in once it is reached, still under reduced motion.

const DIVIDER_PAGES = ['/about', '/contact'] as const;

async function openDivider(page: Page, path: string) {
  await page.goto(url(path));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const divider = page.getByRole('main').locator('[data-part="section-divider"]');
  await expect(divider).toHaveCount(1);
  return divider;
}

for (const path of DIVIDER_PAGES) {
  test.describe(`${path} section divider`, () => {
    test.describe('with motion', () => {
      test.use({ reducedMotion: 'no-preference' });

      test('is decorative and draws in once it is reached', async ({ page }) => {
        const divider = await openDivider(page, path);
        await expect(divider).toHaveAttribute('aria-hidden', 'true');
        // Into the middle of the viewport: the divider only draws once it is above
        // the bottom 10% (its observer's rootMargin), and scrollIntoViewIfNeeded
        // would leave this 24px strip on the bottom edge, inside that band.
        await divider.evaluate((element) => element.scrollIntoView({ block: 'center' }));
        await expect(divider).toHaveAttribute('data-drawn', 'true');
        await divider.evaluate(async (element) => {
          await Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished));
        });
        for (const half of await divider.locator(':scope > span').all()) {
          expect((await half.boundingBox())?.width ?? 0).toBeGreaterThan(0);
        }
      });
    });

    test.describe('with reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });

      test('is drawn at once and nothing in it moves', async ({ page }) => {
        const divider = await openDivider(page, path);
        await divider.scrollIntoViewIfNeeded();
        for (const half of await divider.locator(':scope > span').all()) {
          expect((await half.boundingBox())?.width ?? 0).toBeGreaterThan(0);
        }
        expect(await divider.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
      });
    });

    test('is not printed', async ({ page }) => {
      const divider = await openDivider(page, path);
      await page.emulateMedia({ media: 'print' });
      await expect(divider).toBeHidden();
    });
  });
}
