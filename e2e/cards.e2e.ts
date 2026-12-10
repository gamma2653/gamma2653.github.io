import { expect, test, type Locator, type Page } from '@playwright/test';
import { url } from './pages';

// The project cards on Software, Robotics and Academics: a teal light follows
// the pointer, or keyboard focus, and the card dips slightly toward it.
// Nothing of it moves or shows under reduced motion.

const CARD_PAGES = ['/software', '/robotics', '/academics'] as const;

/** A project card by its title: the article, its light layer and the surface that carries both. */
function projectCard(page: Page, title: string) {
  const article = page
    .getByRole('main')
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { level: 3, name: title, exact: true }) });
  const light = article.locator('[data-part="card-spotlight"]');
  return { article, light, surface: light.locator('xpath=..') };
}

/** Scrolls the card in and waits for its reveal to finish, so it holds still. */
async function settle(article: Locator) {
  await article.scrollIntoViewIfNeeded();
  await expect(article).toHaveAttribute('data-revealed', 'true');
  await article.evaluate(async (element) => {
    await Promise.all(element.getAnimations().map((animation) => animation.finished));
  });
}

/** What the card wrote: light position in %, tilt in degrees (NaN when unset). */
function spot(surface: Locator) {
  return surface.evaluate((element: HTMLElement) => {
    const read = (name: string) => parseFloat(element.style.getPropertyValue(name));
    return {
      x: read('--card-spot-x'),
      y: read('--card-spot-y'),
      tiltX: read('--card-tilt-x'),
      tiltY: read('--card-tilt-y'),
    };
  });
}

const transform = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).transform);
const opacity = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).opacity);
const display = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).display);

for (const path of CARD_PAGES) {
  test(`every project card on ${path} carries a decorative light`, async ({ page }) => {
    await page.goto(url(path));
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const main = page.getByRole('main');
    const articles = await main.getByRole('article').count();
    expect(articles).toBeGreaterThan(0);
    const lights = main.locator('[data-part="card-spotlight"]');
    await expect(lights).toHaveCount(articles);
    for (const light of await lights.all()) {
      await expect(light).toHaveAttribute('aria-hidden', 'true');
    }
  });
}

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('the light and tilt follow the pointer, and settle when it leaves', async ({ page, isMobile }) => {
    test.skip(isMobile, 'touch has no hover to follow');
    await page.goto(url('/software'));
    const { article, light, surface } = projectCard(page, 'OpenVChange');
    await settle(article);
    expect(await opacity(light)).toBe('0');
    expect(await transform(surface)).toBe('none');

    const box = await surface.boundingBox();
    if (!box) throw new Error('the card has no box');
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.2);
    await expect.poll(async () => (await spot(surface)).x).toBeGreaterThan(60);
    const near = await spot(surface);
    expect(near.y).toBeLessThan(40);
    // The card dips toward the point: top edge (rotateX > 0) and right edge (rotateY > 0).
    expect(near.tiltX).toBeGreaterThan(0);
    expect(near.tiltY).toBeGreaterThan(0);
    await expect.poll(() => transform(surface)).not.toBe('none');
    await expect.poll(() => opacity(light)).toBe('1');

    await page.mouse.move(box.x + box.width * 0.15, box.y + box.height * 0.8);
    await expect.poll(async () => (await spot(surface)).x).toBeLessThan(40);
    const far = await spot(surface);
    expect(far.tiltX).toBeLessThan(0);
    expect(far.tiltY).toBeLessThan(0);

    await page.mouse.move(1, 1);
    await expect.poll(() => transform(surface)).toBe('none');
    await expect.poll(() => opacity(light)).toBe('0');
  });

  test('keyboard focus inside a card moves the light and tilt to it', async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, 'keyboard focus is checked on desktop');
    test.skip(browserName === 'webkit', 'Safari only moves Tab between links with full keyboard access turned on');
    await page.goto(url('/software'));
    const { article, light, surface } = projectCard(page, 'OpenVChange');
    await settle(article);

    await article.getByRole('link', { name: 'OpenVChange', exact: true }).focus();
    await page.keyboard.press('Tab');
    const repository = article.getByRole('link', { name: 'OpenVChange repository' });
    await expect(repository).toBeFocused();
    // The Repository link sits at the foot of the card.
    await expect.poll(async () => (await spot(surface)).y).toBeGreaterThan(75);
    await expect.poll(() => transform(surface)).not.toBe('none');
    await expect.poll(() => opacity(light)).toBe('1');

    await repository.evaluate((element: HTMLElement) => element.blur());
    await expect.poll(() => transform(surface)).toBe('none');
    await expect.poll(() => opacity(light)).toBe('0');
  });

  test('the light is not shown in forced-colors mode', async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, 'touch has no hover to follow');
    test.skip(browserName !== 'chromium', 'Playwright emulates forced colours in Chromium only');
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto(url('/software'));
    const { article, light, surface } = projectCard(page, 'OpenVChange');
    await settle(article);
    await surface.hover();
    expect(await display(light)).toBe('none');
  });
});

test.describe('with reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('neither the pointer nor focus moves the card or shows the light', async ({ page, isMobile }) => {
    test.skip(isMobile, 'touch has no hover to follow');
    await page.goto(url('/software'));
    const { article, light, surface } = projectCard(page, 'OpenVChange');
    await settle(article);

    await surface.hover({ position: { x: 20, y: 20 } });
    expect(await display(light)).toBe('none');
    expect(await transform(surface)).toBe('none');
    expect(await article.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);

    await article.getByRole('link', { name: 'OpenVChange repository' }).focus();
    expect(await display(light)).toBe('none');
    expect(await transform(surface)).toBe('none');
  });
});
