import { expect, test } from '@playwright/test';
import { url } from './pages';

// The playful touches: keyboard shortcuts ("?" and "g" then a letter), the
// secret sequences and the cursor sparks. Each must work with motion and without it.

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];

test.describe('keyboard shortcuts', () => {
  test('? opens the shortcut list, which keeps focus and closes on Escape', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard focus is checked on desktop');
    await page.goto(url('/contact'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('?');
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Software', { exact: true })).toBeVisible();

    // Focus stays inside the dialog.
    const close = dialog.getByRole('button', { name: 'Close' });
    for (let press = 0; press < 3; press += 1) {
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
    }

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('the footer hint opens the list, and focus goes back to it on close', async ({ page, browserName }) => {
    await page.goto(url('/about'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const hint = page.getByRole('contentinfo').getByRole('button', { name: 'Press ? for keyboard shortcuts' });
    await hint.click();
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    // WebKit does not focus a button on click, so there is nothing to return to.
    if (browserName !== 'webkit') await expect(hint).toBeFocused();
  });

  test('g then a letter goes to that page', async ({ page }) => {
    await page.goto(url('/contact'));
    await expect(page.getByRole('heading', { level: 1, name: 'Get in Touch' })).toBeVisible();
    await page.keyboard.press('g');
    await page.keyboard.press('a');
    await expect(page).toHaveURL(/#\/about$/);
    await expect(page.getByRole('heading', { level: 1, name: 'About Me' })).toBeVisible();

    await page.keyboard.press('g');
    await page.keyboard.press('h');
    await expect(page).toHaveURL(/#\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Christopher De Jesus' })).toBeVisible();
  });
});

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`secrets with reducedMotion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test('the Konami code sets off a cascade, drawn only when motion is allowed', async ({ page }) => {
      await page.goto(url('/contact'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      for (const key of KONAMI) await page.keyboard.press(key);
      await expect(page.getByText('Cascade!')).toBeVisible();

      const cascade = page.locator('[data-part="cascade"]');
      if (reducedMotion === 'reduce') await expect(cascade).toBeHidden();
      else await expect(cascade).toBeVisible();
      // It plays once and leaves the page.
      await expect(cascade).toHaveCount(0);
    });

    test('typing "d20" rolls a die', async ({ page }) => {
      await page.goto(url('/contact'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.keyboard.type('d20');
      await expect(page.getByText(/You rolled an? \d+\.|Natural (1|20)/)).toBeVisible();
    });

    test('cursor sparks follow the mouse only when motion is allowed', async ({ page, isMobile }) => {
      test.skip(isMobile, 'sparks follow a fine pointer only');
      await page.goto(url('/contact'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.mouse.move(100, 200);
      await page.mouse.move(400, 260, { steps: 8 });

      const sparks = page.locator('[data-part="spark"]');
      if (reducedMotion === 'reduce') {
        await expect(sparks).toHaveCount(0);
      } else {
        await expect(sparks.first()).toBeAttached();
        // Each spark removes itself once it has faded.
        await expect(sparks).toHaveCount(0);
      }
    });
  });
}
