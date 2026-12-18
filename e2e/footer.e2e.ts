import { expect, test, type Locator, type Page } from '@playwright/test';
import { url } from './pages';

function neuron(page: Page) {
  const footer = page.getByRole('contentinfo');
  return {
    footer,
    status: footer.getByRole('status'),
    button: footer.getByRole('button', { name: 'Stimulate the neuron' }),
    rhythm: footer.locator('[data-part="rhythm"]'),
    axon: footer.locator('[data-part="axon"]'),
  };
}

/** Presses the button `times` times within one task: far faster than the neuron leaks, on any machine. */
function burst(button: Locator, times: number) {
  return button.evaluate((element: HTMLButtonElement, count) => {
    for (let pressed = 0; pressed < count; pressed++) element.click();
  }, times);
}

test.describe('footer', () => {
  test('one press charges the neuron without firing it, and it settles back to rest', async ({ page }) => {
    await page.goto(url('/contact'));
    const { status, button, rhythm } = neuron(page);
    await expect(status).toHaveText('Resting at -70 mV.');
    await expect(rhythm).toHaveText('Press twice a second or faster to fire it.');
    await button.click();
    await expect(status).toHaveText(/^-\d+ mV\. Threshold is -55 mV\.$/);
    await expect(status).toHaveText('Resting at -70 mV.', { timeout: 15000 });
    await expect(button).toHaveAttribute('data-state', 'resting');
  });

  test('quick presses fire it, it is refractory for a moment, and the spikes are counted', async ({ page }) => {
    await page.goto(url('/contact'));
    const { status, button, axon } = neuron(page);
    await expect(axon).toHaveAttribute('data-strength', '0');
    // Seven presses at once: three fire it, and the four that follow land in the refractory period.
    await burst(button, 7);
    await expect(status).toHaveText('1 spike fired.');
    await expect(axon.locator('[data-part="terminal"]')).toHaveAttribute('data-lit', 'true');
    await expect(axon).not.toHaveAttribute('data-strength', '0');

    await expect(button).not.toHaveAttribute('data-state', 'refractory');
    await burst(button, 3);
    await expect(status).toHaveText('2 spikes fired.');
  });

  test('names the rhythm of the presses', async ({ page }) => {
    await page.goto(url('/contact'));
    const { button, rhythm } = neuron(page);
    for (let pressed = 0; pressed < 4; pressed++) await button.click();
    await expect(rhythm).toHaveText(/^\d+\.\d Hz, an? (delta|theta|alpha|beta|gamma) rhythm\.$/);
    await expect(rhythm).toHaveText('Press twice a second or faster to fire it.', { timeout: 10000 });
  });

  test('Spike sound is off until it is turned on', async ({ page }) => {
    await page.goto(url('/contact'));
    const canSound = await page.evaluate(() => 'AudioContext' in window || 'webkitAudioContext' in window);
    test.skip(!canSound, 'this browser build has no Web Audio, so the footer offers no sound');
    const sound = page.getByRole('contentinfo').getByRole('button', { name: 'Spike sound' });
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await burst(neuron(page).button, 3);
    await expect(neuron(page).status).toHaveText('1 spike fired.');
    await sound.click();
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
  });

  test.describe('with motion', () => {
    test.use({ reducedMotion: 'no-preference' });

    test('the membrane trace moves while the neuron is charged and comes to rest', async ({ page }) => {
      await page.goto(url('/contact'));
      const { footer, button } = neuron(page);
      const line = footer.locator('[data-part="trace"] path');
      const flat = await line.getAttribute('d');
      await button.click();
      await expect(line).not.toHaveAttribute('d', flat!);
      await expect(line).toHaveAttribute('d', flat!, { timeout: 15000 });
    });

    test('on the home page a spike reaches the network behind the hero', async ({ page }) => {
      await page.goto(url('/'));
      const canvas = page.getByRole('region', { name: 'Christopher De Jesus' }).locator('canvas');
      await expect(canvas).toHaveAttribute('data-state', 'running');
      const { status, button, rhythm } = neuron(page);
      await burst(button, 3);
      await expect(status).toHaveText('1 spike fired.');
      // Shown at once when the hero is in view, or as soon as it is back in view.
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(canvas).toHaveAttribute('data-volleys', '1');
      await expect(rhythm).toHaveText('Your spikes reach the network at the top of the page.', { timeout: 10000 });
    });
  });

  test.describe('under reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('the neuron still fires and counts, with no trace and nothing sent to the still backdrop', async ({ page }) => {
      await page.goto(url('/'));
      const { footer, status, button, rhythm } = neuron(page);
      await expect(footer.locator('[data-part="trace"]')).toBeHidden();
      await burst(button, 3);
      await expect(status).toHaveText('1 spike fired.');
      await expect(footer.locator('[data-part="spike"]')).toBeHidden();
      await expect(rhythm).toHaveText('Press twice a second or faster to fire it.');
      await expect(page.getByRole('region', { name: 'Christopher De Jesus' }).locator('canvas')).not.toHaveAttribute(
        'data-volleys',
      );
    });
  });

  test.describe('Focus on the network', () => {
    function view(page: Page) {
      const dialog = page.getByRole('dialog', { name: 'The network' });
      return {
        dialog,
        canvas: dialog.locator('canvas'),
        status: dialog.getByRole('status'),
        button: dialog.getByRole('button', { name: 'Stimulate the neuron' }),
        close: dialog.getByRole('button', { name: 'Show the page' }),
      };
    }

    test.describe('with motion', () => {
      test.use({ reducedMotion: 'no-preference' });

      test('sweeps the page away, leaving a quiet network that only the neuron fires', async ({ page }) => {
        await page.goto(url('/software'));
        const open = page.getByRole('button', { name: 'Focus on the network' });
        await open.click();
        const { dialog, canvas, status, button, close } = view(page);
        await expect(dialog).toBeVisible();
        await expect(button).toBeFocused();
        // The view covers the page once it has swept in, and the page under it cannot be reached.
        const panel = page.locator('[data-part="network-focus"]');
        await expect(panel).toHaveCSS('clip-path', 'inset(0px)');
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        await expect(panel).toHaveCSS('position', 'fixed');
        const viewport = page.viewportSize()!;
        const box = (await panel.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(viewport.width - 1);
        expect(box.height).toBeGreaterThanOrEqual(viewport.height - 1);
        await page.keyboard.press('Tab');
        await expect(close).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(button).toBeFocused();

        // Nothing fires on its own, however long it is left.
        await expect(canvas).toHaveAttribute('data-state', 'running');
        await expect(canvas).toHaveAttribute('data-active', 'false');
        await page.waitForTimeout(3000);
        await expect(canvas).toHaveAttribute('data-active', 'false');
        await expect(canvas).not.toHaveAttribute('data-volleys');

        await burst(button, 3);
        await expect(status).toHaveText('1 spike fired.');
        await expect(canvas).toHaveAttribute('data-volleys', '1');
        await expect(canvas).toHaveAttribute('data-active', 'true');
        // The wave crosses the network and ends.
        await expect(canvas).toHaveAttribute('data-active', 'false', { timeout: 30000 });

        await close.click();
        await expect(dialog).toBeHidden();
        const { status: docked } = neuron(page);
        await expect(docked).toHaveText('1 spike fired.');
        await expect(open).toBeFocused();
      });

      test('Escape brings the page back', async ({ page }) => {
        await page.goto(url('/contact'));
        await page.getByRole('button', { name: 'Focus on the network' }).click();
        const { dialog, button } = view(page);
        await expect(button).toBeFocused();
        // Let the view finish sweeping in, as the other tests with motion do, so Escape closes it and does not reverse the sweep part-way.
        await expect(page.locator('[data-part="network-focus"]')).toHaveCSS('clip-path', 'inset(0px)');
        await page.keyboard.press('Escape');
        await expect(dialog).toBeHidden();
        await expect(neuron(page).button).toBeVisible();
        await expect(page.getByRole('button', { name: 'Focus on the network' })).toBeFocused();
      });

      test('on the home page the hero network keeps its own activity', async ({ page }) => {
        await page.goto(url('/'));
        const hero = page.getByRole('region', { name: 'Christopher De Jesus' }).locator('canvas');
        await expect(hero).toHaveAttribute('data-state', 'running');
        await expect(hero).toHaveAttribute('data-active', 'true', { timeout: 15000 });
      });
    });

    test.describe('under reduced motion', () => {
      test.use({ reducedMotion: 'reduce' });

      test('the view appears at once with the network at rest', async ({ page }) => {
        await page.goto(url('/contact'));
        await page.getByRole('button', { name: 'Focus on the network' }).click();
        const { dialog, canvas, status, button, close } = view(page);
        await expect(dialog).toContainText('Motion is reduced on this device');
        await expect(canvas).toHaveAttribute('data-state', 'still');
        await expect(page.locator('[data-part="network-focus"]')).toHaveCSS('transition-duration', '0s');
        await burst(button, 3);
        await expect(status).toHaveText('1 spike fired.');
        await expect(canvas).not.toHaveAttribute('data-volleys');
        await close.click();
        await expect(dialog).toBeHidden();
      });
    });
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
