import { expect, test } from '@playwright/test';
import { url } from './pages';

// The site-wide touches: the not-found page, the theme and route transitions
// and the spike easter egg. Each must work with motion and without it.

test('an unknown address keeps the site around it and offers a way home', async ({ page }) => {
  await page.goto(url('/no-such-page'));
  await expect(page.getByRole('heading', { level: 1, name: 'No spike reached this page' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText('/no-such-page');

  await page.getByRole('main').getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/#\/$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Christopher De Jesus' })).toBeVisible();
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`with reducedMotion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test('the theme toggle switches and leaves no transition state behind', async ({ page }) => {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(url('/contact'));
      await page.getByRole('button', { name: 'Switch to dark theme' }).click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();
      await expect(page.locator('html')).not.toHaveAttribute('data-theme-switch');

      await page.getByRole('button', { name: 'Switch to light theme' }).click();
      await expect(page.locator('html')).not.toHaveClass(/dark/);
      await expect(page.locator('html')).not.toHaveAttribute('data-theme-switch');
    });

    test('route changes complete, forwards and back', async ({ page }) => {
      await page.goto(url('/no-such-page'));
      await page.getByRole('main').getByRole('link', { name: 'Robotics' }).click();
      await expect(page).toHaveURL(/#\/robotics$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Robotics' })).toBeVisible();
      await page.goBack();
      await expect(page.getByRole('heading', { level: 1, name: 'No spike reached this page' })).toBeVisible();
    });

    test('typing "spike" fires the easter egg, and Escape dismisses it', async ({ page }) => {
      await page.goto(url('/about'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.keyboard.type('spike');
      const toast = page.getByText('Action potential!');
      await expect(toast).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(toast).toBeHidden();
    });
  });
}
