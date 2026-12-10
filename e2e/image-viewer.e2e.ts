import { expect, test } from '@playwright/test';
import { url } from './pages';

// The enlarged screenshot view (ImageModal): a named dialog whose buttons sit
// on the image, so they stay on screen however short the window is.

test('the screenshot viewer keeps its buttons on screen when the window is short and wide', async ({ page }) => {
  // A phone held sideways.
  await page.setViewportSize({ width: 740, height: 360 });
  await page.goto(url('/software'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  const open = page.getByRole('button', { name: 'View Campaign Master screenshot 1' });
  await open.scrollIntoViewIfNeeded();
  await open.click();

  const dialog = page.getByRole('dialog', { name: 'Campaign Master screenshot 1' });
  await expect(dialog).toBeVisible();
  // Measure once the image has its full height.
  await expect(dialog.getByRole('img', { name: 'Campaign Master screenshot 1' })).toHaveJSProperty('complete', true);

  const close = dialog.getByRole('button', { name: 'Close modal' });
  await expect(close).toBeInViewport({ ratio: 1 });
  await expect(dialog.getByRole('button', { name: 'Next image' })).toBeInViewport({ ratio: 1 });

  await close.click();
  await expect(dialog).toBeHidden();
});

test('the screenshot viewer steps through the images and closes with Escape', async ({ page }) => {
  await page.goto(url('/software'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('button', { name: 'View Campaign Master screenshot 1' }).click();

  await expect(page.getByRole('dialog', { name: 'Campaign Master screenshot 1' })).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Campaign Master screenshot 2' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});
