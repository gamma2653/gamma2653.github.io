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

  test('dismissing a secret from the keyboard gives focus back to where it was typed', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard focus is checked on desktop');
    await page.goto(url('/contact'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    // A button, not a link: WebKit does not focus links the way other engines do, so focus would start on <body>.
    const origin = page.getByRole('main').getByRole('button', { name: 'Send a spike' });
    await origin.focus();
    await expect(origin).toBeFocused();
    await page.keyboard.type('spike');
    await expect(page.getByText('Action potential!')).toBeVisible();
    const dismiss = page.getByRole('button', { name: 'Dismiss' });
    await dismiss.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Action potential!')).toHaveCount(0);
    await expect(origin).toBeFocused();
  });

  test('the About sound pad is one tab stop, moved along with the arrow keys', async ({ page, isMobile }) => {
    test.skip(isMobile, 'keyboard focus is checked on desktop');
    await page.goto(url('/about'));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const canSound = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
    test.skip(!canSound, 'this browser build has no Web Audio, so About offers no sound pad');
    const region = page.getByRole('region', { name: 'Beyond Code' });
    const pad = region.getByRole('toolbar', { name: 'Sound pad' });
    await pad.getByRole('button', { name: 'C', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(pad.getByRole('button', { name: 'D', exact: true })).toBeFocused();
    await page.keyboard.press('End');
    await expect(pad.getByRole('button', { name: 'high C', exact: true })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(region.getByText('Played high C.')).toBeVisible();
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

    test('the Konami code on the home page sends volleys into the hero network only when motion is allowed', async ({ page }) => {
      await page.goto(url('/'));
      const canvas = page.getByRole('region', { name: 'Christopher De Jesus' }).locator('canvas');
      await expect(canvas).toHaveAttribute('data-state', reducedMotion === 'reduce' ? 'still' : 'running');
      for (const key of KONAMI) await page.keyboard.press(key);
      await expect(page.getByText(/Cascade!/)).toBeVisible();
      if (reducedMotion === 'reduce') {
        await expect(canvas).not.toHaveAttribute('data-volleys');
        await expect(page.getByText(/caught the wave/)).toHaveCount(0);
      } else {
        await expect(page.getByText(/caught the wave/)).toBeVisible();
        // The arrows may have scrolled the hero a little; queued volleys play once it is in view.
        await page.evaluate(() => window.scrollTo(0, 0));
        await expect(canvas).toHaveAttribute('data-volleys', '3');
      }
    });

    test('Send a spike on Contact crosses the synapse, moving only when motion is allowed', async ({ page, isMobile }) => {
      test.skip(isMobile, 'the synapse is shown from sm');
      await page.goto(url('/contact'));
      const header = page.locator('main header');
      const button = header.getByRole('button', { name: 'Send a spike' });
      await expect(button).toBeVisible();
      // A late font swap would change the header's height by itself.
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      // Neither number is affected by the entrance, which only moves the button vertically with a transform.
      const layout = async () => ({
        buttonX: Math.round((await button.boundingBox())?.x ?? -1),
        headerHeight: await header.evaluate((element) => (element as HTMLElement).offsetHeight),
      });
      const before = await layout();
      await button.click();
      await expect(header.getByRole('status')).toHaveText('1 spike crossed from you to me.');
      // The line appearing moves neither the button under the pointer nor the page below.
      expect(await layout()).toEqual(before);
      // One-off animations drop out of getAnimations() once finished, so check the computed name.
      const spike = header.locator('[data-part="synapse-spike"]');
      await expect(spike).toHaveCSS('animation-name', reducedMotion === 'reduce' ? 'none' : 'synapse-spike');
      await expect(header.locator('[data-part="transmitter"]').first()).toHaveCSS(
        'animation-name',
        reducedMotion === 'reduce' ? 'none' : 'transmit',
      );
      await button.click();
      await expect(header.getByRole('status')).toHaveText('2 spikes crossed from you to me.');
    });

    test('the About sound pad plays a note, ringing the key only when motion is allowed', async ({ page }) => {
      await page.goto(url('/about'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const canSound = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
      test.skip(!canSound, 'this browser build has no Web Audio, so About offers no sound pad');
      const region = page.getByRole('region', { name: 'Beyond Code' });
      const pad = region.getByRole('toolbar', { name: 'Sound pad' });
      await pad.getByRole('button', { name: 'E', exact: true }).click();
      await expect(region.getByText('Played E.')).toBeVisible();
      await expect(region.locator('[data-part="phrase"] circle')).toHaveCount(1);
      await expect(pad.locator('[data-part="pad-ring"]')).toHaveCSS(
        'animation-name',
        reducedMotion === 'reduce' ? 'none' : 'pad-ring',
      );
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
