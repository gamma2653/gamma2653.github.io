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

  // Smooth with motion, a jump under reduced motion: both must arrive at the top.
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    test.describe(`Back to top with reducedMotion: ${reducedMotion}`, () => {
      test.use({ reducedMotion });

      test('scrolls up and focuses the main content without changing the route', async ({ page }) => {
        await page.goto(url('/software'));
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
        const before = page.url();
        await page.getByRole('contentinfo').getByRole('button', { name: 'Back to top' }).click();
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
        // Focus is moved by the button, not by the click, so this holds in WebKit too.
        await expect(page.getByRole('main')).toBeFocused();
        expect(page.url()).toBe(before);
      });
    });
  }

  // The tests above pass whenever the engine's own smooth scroll arrives, so they cannot show the
  // fallback works. This one makes the smooth scroll stop halfway, in every browser.
  test.describe('Back to top when the smooth scroll stops short', () => {
    test.use({ reducedMotion: 'no-preference' });

    test('finishes the way to the top with a jump', async ({ page }) => {
      await page.goto(url('/software'));
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await page.evaluate(() => {
        const scrollTo = window.scrollTo.bind(window) as (...args: unknown[]) => void;
        const calls: string[] = [];
        (window as unknown as { backToTopCalls: string[] }).backToTopCalls = calls;
        // Stands in for an engine that drops a smooth scroll part-way: halfway up at once, then still.
        window.scrollTo = ((...args: unknown[]) => {
          calls.push(JSON.stringify(args));
          const options = args[0];
          if (typeof options === 'object' && options !== null && (options as ScrollToOptions).behavior === 'smooth') {
            scrollTo(0, Math.round(window.scrollY / 2));
            return;
          }
          scrollTo(...args);
        }) as typeof window.scrollTo;
        scrollTo(0, document.documentElement.scrollHeight);
      });
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      const before = page.url();
      await page.getByRole('contentinfo').getByRole('button', { name: 'Back to top' }).click();
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
      await expect(page.getByRole('main')).toBeFocused();
      expect(page.url()).toBe(before);
      // The smooth scroll stalled, and the watch's jump is what reached the top.
      const calls = await page.evaluate(() => (window as unknown as { backToTopCalls: string[] }).backToTopCalls);
      expect(calls).toEqual(
        expect.arrayContaining([JSON.stringify([{ top: 0, behavior: 'smooth' }]), JSON.stringify([0, 0])]),
      );
      expect(calls.indexOf(JSON.stringify([0, 0]))).toBeGreaterThan(
        calls.indexOf(JSON.stringify([{ top: 0, behavior: 'smooth' }])),
      );
    });
  });
});
