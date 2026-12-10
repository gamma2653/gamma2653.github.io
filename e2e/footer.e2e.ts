import { expect, test } from '@playwright/test';
import { url } from './pages';

test.describe('footer', () => {
  test('the footer neuron fires and counts its spikes', async ({ page }) => {
    await page.goto(url('/contact'));
    const footer = page.getByRole('contentinfo');
    const status = footer.getByRole('status');
    await expect(status).toHaveText('Resting at -70 mV.');
    const fire = footer.getByRole('button', { name: 'Fire a neuron' });
    await fire.click();
    await expect(status).toHaveText('1 spike fired.');
    await fire.click();
    await fire.click();
    await expect(status).toHaveText('3 spikes fired.');
  });

  test('Back to top scrolls up and focuses the main content without changing the route', async ({ page }) => {
    await page.goto(url('/software'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const before = page.url();
    await page.getByRole('contentinfo').getByRole('button', { name: 'Back to top' }).click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await expect(page.getByRole('main')).toBeFocused();
    expect(page.url()).toBe(before);
  });
});
