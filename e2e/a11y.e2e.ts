import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PAGES, url } from './pages';

// Reveal and page-in animations are skipped under reduced motion, so axe
// measures the final colours instead of a half-faded frame.
test.use({ reducedMotion: 'reduce' });

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility (${colorScheme})`, () => {
    test.use({ colorScheme });

    for (const { path } of PAGES) {
      test(`${path} has no WCAG 2.1 A/AA violations`, async ({ page }) => {
        await page.goto(url(path));
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
          .analyze();
        expect(
          violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
        ).toEqual([]);
      });
    }

    test('the spike easter egg toast has no WCAG 2.1 A/AA violations', async ({ page }) => {
      await page.goto(url('/about'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.keyboard.type('spike');
      await expect(page.getByText('Action potential!')).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });

    test('the keyboard shortcuts dialog has no WCAG 2.1 A/AA violations', async ({ page }) => {
      await page.goto(url('/contact'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.keyboard.press('?');
      await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });

    test('the screenshot viewer has no WCAG 2.1 A/AA violations', async ({ page }) => {
      await page.goto(url('/software'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'View Campaign Master screenshot 1' }).click();
      await expect(page.getByRole('dialog', { name: 'Campaign Master screenshot 1' })).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });

    test('the focused network view has no WCAG 2.1 A/AA violations', async ({ page }) => {
      await page.goto(url('/contact'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.getByRole('button', { name: 'Focus on the network' }).click();
      await expect(page.getByRole('dialog', { name: 'The network' })).toBeVisible();
      await expect(page.locator('[data-part="network-focus"]')).toHaveCSS('clip-path', 'inset(0px)');
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });

    test('the nav\'s buttons show the same focus ring as its links', async ({ page, isMobile }) => {
      test.skip(isMobile, 'keyboard focus is checked on desktop');
      await page.goto(url('/'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      // Skip link, brand, About, Projects, Contact, theme toggle.
      const stops: { name: string; color: string }[] = [];
      for (let stop = 0; stop < 6; stop += 1) {
        await page.keyboard.press('Tab');
        stops.push(
          await page.evaluate(() => {
            const element = document.activeElement as HTMLElement;
            return {
              name: element.getAttribute('aria-label') ?? element.textContent?.trim() ?? '',
              color: getComputedStyle(element).outlineColor,
            };
          }),
        );
      }
      expect(stops[5].name).toMatch(/Switch to (dark|light) theme/);
      for (const { color } of stops) expect(color).toBe(stops[0].color);
    });

    test('keyboard focus is visible', async ({ page, isMobile }) => {
      test.skip(isMobile, 'keyboard focus is checked on desktop');
      await page.goto(url('/'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      // Tab through the skip link and the nav: every stop must show a focus outline.
      for (const name of ['Skip to main content', 'Christopher De Jesus', 'About', 'Projects']) {
        await page.keyboard.press('Tab');
        const focused = await page.evaluate(() => {
          const element = document.activeElement as HTMLElement;
          return { text: element.textContent?.trim(), outline: getComputedStyle(element).outlineStyle };
        });
        expect(focused).toEqual({ text: name, outline: 'solid' });
      }
    });

    test('an "On this page" jump focuses the section heading visibly', async ({ page, isMobile, browserName }) => {
      test.skip(isMobile, 'keyboard focus is checked on desktop');
      await page.goto(url('/about'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const before = page.url();
      await page.getByRole('navigation', { name: 'On this page' }).getByRole('button', { name: 'Beyond Code' }).focus();
      await page.keyboard.press('Enter');
      const heading = page.getByRole('heading', { level: 2, name: 'Beyond Code' });
      await expect(heading).toBeFocused();
      expect(page.url()).toBe(before);
      // When :focus-visible shows after programmatic focus is up to the browser; Chromium shows it after a key press.
      if (browserName === 'chromium') {
        expect(await heading.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
      }
    });

    test('/ has no WCAG 2.1 A/AA violations with motion, once the hero entrance has finished', async ({ page }) => {
      // The home hero animates in and its backdrop runs only when motion is allowed.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(url('/'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator('section[aria-labelledby="hero-title"] canvas')).toHaveAttribute('data-state', 'running');
      await page.waitForFunction(() => document.getAnimations().every((animation) => animation.playState === 'finished'));
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });

    test('the skip link moves focus past the nav without changing the route', async ({ page, isMobile }) => {
      test.skip(isMobile, 'keyboard focus is checked on desktop');
      await page.goto(url('/about'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const before = page.url();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('main')).toBeFocused();
      expect(page.url()).toBe(before);
    });
  });
}
