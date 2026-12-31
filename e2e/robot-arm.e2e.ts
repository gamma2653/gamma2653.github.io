import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { url } from './pages';

// The Robotics workbench (src/components/robot-arm.tsx, geometry in
// src/lib/robot-arm.ts): a line-art arm the visitor drives with a click, a
// tap, the arrow keys or the buttons under it, to pick up a part and drop it
// in the tray. With motion it swings there and rests; under reduced motion it
// is there at once. Points below are in the drawing's 320 by 200 view box.

const VIEW = { width: 320, height: 200 };
const PART = { x: 72, y: 174 };
const TRAY = { x: 266, y: 150 };

type Spot = { x: number; y: number };
type WatchedWindow = Window & { armStates?: string[] };

async function openWorkbench(page: Page) {
  await page.goto(url('/robotics'));
  await expect(page.getByRole('heading', { level: 1, name: 'Robotics' })).toBeVisible();
  const bench = page.getByRole('region', { name: 'Workbench' });
  const app = bench.getByRole('application', { name: 'Robot arm' });
  const art = app.locator('svg[data-part="workcell"]');
  await app.scrollIntoViewIfNeeded();
  await expect(art).toHaveAttribute('data-state', 'still');
  // Records every state the drawing passes through from here on.
  await art.evaluate((element) => {
    const states: string[] = [];
    (window as WatchedWindow).armStates = states;
    new MutationObserver(() => states.push(element.getAttribute('data-state') ?? '')).observe(element, {
      attributes: true,
      attributeFilter: ['data-state'],
    });
  });
  return { bench, app, art, status: bench.getByRole('status') };
}

function statesSeen(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as WatchedWindow).armStates ?? []);
}

/** A view-box point as a position on the drawing, however large it is drawn. */
async function on(art: Locator, spot: Spot) {
  const box = await art.boundingBox();
  if (!box) throw new Error('The workbench is not laid out.');
  return { x: (spot.x / VIEW.width) * box.width, y: (spot.y / VIEW.height) * box.height };
}

async function clickAt(art: Locator, spot: Spot) {
  await art.click({ position: await on(art, spot) });
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`workbench with reducedMotion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test('a click on the part picks it up, and a click on the tray drops it in and counts it', async ({ page }) => {
      const { bench, art, status } = await openWorkbench(page);
      await clickAt(art, PART);
      await expect(art).toHaveAttribute('data-holding', 'true');
      await expect(status).toHaveText('Got it. Now take it to the tray.');
      await expect(bench.getByRole('button', { name: 'Release' })).toBeVisible();

      await clickAt(art, TRAY);
      await expect(status).toHaveText(/^1 part placed/);
      await expect(art).toHaveAttribute('data-holding', 'false');
      await expect(bench.getByText('In the tray: 1')).toBeVisible();
      await expect(art).toHaveAttribute('data-state', 'still');

      // The part falls into the tray with motion only.
      const newest = art.locator('[data-part="newest"]');
      await expect(newest).toHaveCount(1);
      expect(await newest.evaluate((element) => getComputedStyle(element).animationName)).toBe(
        reducedMotion === 'reduce' ? 'none' : 'part-drop',
      );

      const states = await statesSeen(page);
      if (reducedMotion === 'reduce') expect(states).not.toContain('moving');
      else expect(states).toContain('moving');
    });

    test('the part can be dragged to the tray with a mouse', async ({ page, isMobile }) => {
      test.skip(isMobile, 'a finger dragging scrolls the page instead');
      const { art, bench, status } = await openWorkbench(page);
      await art.dragTo(art, { sourcePosition: await on(art, PART), targetPosition: await on(art, TRAY) });
      await expect(status).toHaveText(/^1 part placed/);
      await expect(bench.getByText('In the tray: 1')).toBeVisible();
      await expect(art).toHaveAttribute('data-holding', 'false');
    });

    test('rests where it was sent: nothing moves on its own', async ({ page }) => {
      const { art } = await openWorkbench(page);
      await clickAt(art, { x: 120, y: 90 });
      await expect(art).toHaveAttribute('data-state', 'still');
      const tip = (await art.getAttribute('data-tip')) ?? '';
      await page.waitForTimeout(500);
      await expect(art).toHaveAttribute('data-tip', tip);
      await expect(art).toHaveAttribute('data-state', 'still');
      expect(await art.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(0);
    });

    test('a click out of reach stretches toward it and says so', async ({ page }) => {
      const { art, status } = await openWorkbench(page);
      await clickAt(art, { x: 12, y: 12 });
      await expect(status).toHaveText('Out of reach. The arm stretches as far as it can.');
      await expect(art.locator('[data-part="target"]')).toHaveAttribute('data-reached', 'false');
    });

    test('the keyboard steers it, grips and releases, without scrolling the page', async ({ page, isMobile }) => {
      test.skip(isMobile, 'keyboard use is checked on desktop');
      const { app, art, bench, status } = await openWorkbench(page);
      await app.focus();
      await expect(app).toBeFocused();
      const scrollY = () => page.evaluate(() => window.scrollY);
      const before = await scrollY();

      for (const key of ['Shift+ArrowLeft', 'Shift+ArrowLeft', 'Shift+ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']) {
        await page.keyboard.press(key);
      }
      await page.keyboard.press('Shift+ArrowDown');
      await page.keyboard.press('Shift+ArrowDown');
      await expect(status).toHaveText('Over the part. Grip to pick it up.');
      await page.keyboard.press('Shift+ArrowDown');
      await expect(status).toHaveText('That is as far as it goes.');
      await page.keyboard.press('Space');
      await expect(status).toHaveText('Got it. Now take it to the tray.');
      await expect(art).toHaveAttribute('data-holding', 'true');

      for (let press = 0; press < 5; press++) await page.keyboard.press('Shift+ArrowRight');
      await expect(status).toHaveText('Over the tray. Release to drop the part in.');
      await page.keyboard.press('Enter');
      await expect(status).toHaveText(/^1 part placed/);
      await expect(bench.getByText('In the tray: 1')).toBeVisible();
      await expect(app).toBeFocused();
      expect(await scrollY()).toBe(before);
    });

    test('the buttons under it move it and work the gripper', async ({ page }) => {
      const { art, bench, status } = await openWorkbench(page);
      const tip = await art.getAttribute('data-tip');
      await bench.getByRole('button', { name: 'Move down' }).click();
      await expect(art).toHaveAttribute('data-state', 'still');
      expect(await art.getAttribute('data-tip')).not.toBe(tip);
      await bench.getByRole('button', { name: 'Grip' }).click();
      await expect(status).toHaveText('Nothing between the fingers. Move over the part first.');
    });
  });
}

test.describe('on a touch screen', () => {
  test('a tap aims, and a drag is left to scroll the page', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'touch is checked on the mobile project');
    const { app, art, status } = await openWorkbench(page);
    expect(await app.evaluate((element) => getComputedStyle(element).touchAction)).toBe('auto');
    await art.tap({ position: await on(art, PART) });
    await expect(art).toHaveAttribute('data-holding', 'true');
    await expect(status).toHaveText('Got it. Now take it to the tray.');
  });
});

test.describe('at a narrow width', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits the screen and still picks up the part', async ({ page }) => {
    const { art } = await openWorkbench(page);
    const box = await art.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(200);
    expect((box?.x ?? -1) + (box?.width ?? 0)).toBeLessThanOrEqual(320);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await clickAt(art, PART);
    await expect(art).toHaveAttribute('data-holding', 'true');
  });
});

test('the workbench is not printed', async ({ page }) => {
  const { bench } = await openWorkbench(page);
  await page.emulateMedia({ media: 'print' });
  await expect(bench).toBeHidden();
});

test.describe('in forced-colors mode', () => {
  test.use({ forcedColors: 'active' });

  test('the workbench is still shown and still works', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright emulates forced colours in Chromium only');
    const { art } = await openWorkbench(page);
    await expect(art).toBeVisible();
    await clickAt(art, PART);
    await expect(art).toHaveAttribute('data-holding', 'true');
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`workbench accessibility (${colorScheme})`, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' });

    test('has no WCAG 2.1 A/AA violations while holding a part', async ({ page }) => {
      const { art } = await openWorkbench(page);
      await clickAt(art, PART);
      await expect(art).toHaveAttribute('data-holding', 'true');
      const { violations } = await new AxeBuilder({ page })
        .include('[data-part="workbench"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });
  });
}
