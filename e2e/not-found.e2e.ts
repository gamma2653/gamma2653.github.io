import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { url } from './pages';

test.describe('not-found page', () => {
  test('an unknown route shows the 404 page inside the site layout, without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url('/no-such-page'));
    await expect(page.getByRole('heading', { level: 1, name: 'Signal lost' })).toBeVisible();
    await expect(page).toHaveTitle('Page not found | Christopher De Jesus');
    await expect(page.getByRole('main')).toContainText('/no-such-page');
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('leaving a page for an unknown route replaces the page title', async ({ page }) => {
    await page.goto(url('/about'));
    await expect(page).toHaveTitle('About | Christopher De Jesus');
    await page.goto(url('/no-such-page'));
    await expect(page.getByRole('heading', { level: 1, name: 'Signal lost' })).toBeVisible();
    await expect(page).toHaveTitle('Page not found | Christopher De Jesus');
  });

  test('a near miss suggests the page, and the suggestion leads there', async ({ page }) => {
    await page.goto(url('/abuot'));
    await page.getByRole('main').getByText('Did you mean').getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL(new RegExp('#/about$'));
    await expect(page.getByRole('heading', { level: 1, name: 'About Me' })).toBeVisible();
  });

  test('a long path does not overflow the page', async ({ page }) => {
    await page.goto(url(`/${'very-long-segment'.repeat(12)}`));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`has no WCAG 2.1 A/AA violations (${colorScheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto(url('/abuot'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });
  }
});
