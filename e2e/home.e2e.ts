import { expect, test, type Locator, type Page } from '@playwright/test';
import { url } from './pages';

/** The hero section (labelled by the name), and the canvas behind it. */
function hero(page: Page): Locator {
  return page.getByRole('region', { name: 'Christopher De Jesus' });
}

function backdrop(page: Page): Locator {
  return hero(page).locator('canvas');
}

/** The canvas as an image, to tell whether anything moved or changed colour. */
function snapshot(canvas: Locator): Promise<string> {
  return canvas.evaluate((element: HTMLCanvasElement) => element.toDataURL());
}

/** An empty canvas of the same size, as an image. */
function blank(canvas: Locator): Promise<string> {
  return canvas.evaluate((element: HTMLCanvasElement) => {
    const empty = document.createElement('canvas');
    empty.width = element.width;
    empty.height = element.height;
    return empty.toDataURL();
  });
}

async function openHome(page: Page) {
  await page.goto(url('/'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Pretends the tab was hidden or shown again. */
function setTabHidden(page: Page, hidden: boolean) {
  return page.evaluate((value) => {
    const doc = document as unknown as Record<string, unknown>;
    if (value) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    } else {
      delete doc.hidden;
      delete doc.visibilityState;
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

test.describe('home hero backdrop', () => {
  test('is decorative: hidden from assistive technology and never in the way', async ({ page }) => {
    await openHome(page);
    const canvas = backdrop(page);
    await expect(canvas).toHaveCount(1);
    await expect(canvas.locator('xpath=..')).toHaveAttribute('aria-hidden', 'true');
    await expect(canvas).not.toHaveAttribute('tabindex');
    expect(await canvas.evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
    // The calls to action drawn over it still take the click.
    await hero(page).getByRole('link', { name: 'Projects' }).click();
    await expect(page).toHaveURL(/software$/);
  });

  test.describe('under reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('shows a still frame that never moves', async ({ page }) => {
      await openHome(page);
      const canvas = backdrop(page);
      await expect(canvas).toHaveAttribute('data-state', 'still');
      const first = await snapshot(canvas);
      expect(first).not.toBe(await blank(canvas));
      await page.waitForTimeout(600);
      expect(await snapshot(canvas)).toBe(first);
    });

    test('the hero does not animate in', async ({ page }) => {
      await openHome(page);
      expect(await hero(page).evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
    });

    test('the still frame is redrawn in the new theme', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' });
      await openHome(page);
      const canvas = backdrop(page);
      await expect(canvas).toHaveAttribute('data-state', 'still');
      const light = await snapshot(canvas);
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect.poll(() => snapshot(canvas)).not.toBe(light);
    });
  });

  test.describe('in forced-colors mode', () => {
    test.use({ forcedColors: 'active' });

    test('the backdrop is not shown', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Playwright emulates forced colours in Chromium only');
      await openHome(page);
      await expect(backdrop(page)).toBeHidden();
    });
  });

  test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' });

    test('animates', async ({ page }) => {
      await openHome(page);
      const canvas = backdrop(page);
      await expect(canvas).toHaveAttribute('data-state', 'running');
      const first = await snapshot(canvas);
      await expect.poll(() => snapshot(canvas)).not.toBe(first);
    });

    test('pauses while the tab is hidden, and resumes', async ({ page }) => {
      await openHome(page);
      const canvas = backdrop(page);
      await expect(canvas).toHaveAttribute('data-state', 'running');
      await setTabHidden(page, true);
      await expect(canvas).toHaveAttribute('data-state', 'paused');
      const paused = await snapshot(canvas);
      await page.waitForTimeout(400);
      expect(await snapshot(canvas)).toBe(paused);
      await setTabHidden(page, false);
      await expect(canvas).toHaveAttribute('data-state', 'running');
    });

    test('pauses while scrolled out of view, and resumes', async ({ page }) => {
      await openHome(page);
      const canvas = backdrop(page);
      await expect(canvas).toHaveAttribute('data-state', 'running');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const outOfView = await canvas.evaluate((element) => element.getBoundingClientRect().bottom <= 0);
      test.skip(!outOfView, 'the page is too short to scroll the hero out of view');
      await expect(canvas).toHaveAttribute('data-state', 'paused');
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(canvas).toHaveAttribute('data-state', 'running');
    });

    test('the hero text rises in and settles fully visible', async ({ page }) => {
      await openHome(page);
      const names = await hero(page).evaluate((element) =>
        element.getAnimations({ subtree: true }).map((animation) => (animation as CSSAnimation).animationName),
      );
      expect(names).toContain('hero-in');
      const words = hero(page).getByRole('heading', { level: 1 }).locator('span');
      await expect(words).toHaveCount(3);
      await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState === 'finished'));
      for (const word of await words.all()) {
        expect(await word.evaluate((element) => getComputedStyle(element).opacity)).toBe('1');
      }
    });
  });
});
