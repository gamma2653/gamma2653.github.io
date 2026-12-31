import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { url } from './pages';

// The logic circuit puzzle at the end of /software (src/components/circuit-puzzle.tsx).

async function openPuzzle(page: Page) {
  await page.goto(url('/software'));
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const puzzle = page.getByRole('region', { name: 'Light the lamp' });
  await puzzle.scrollIntoViewIfNeeded();
  return {
    puzzle,
    circuit: puzzle.locator('[data-part="circuit"]'),
    status: puzzle.getByRole('status'),
    toggle: (id: string) => puzzle.getByRole('switch', { name: `Switch ${id}` }),
  };
}

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test.describe(`circuit puzzle with reducedMotion: ${reducedMotion}`, () => {
    test.use({ reducedMotion });

    test('lights the lamp and goes on to the next level, moving only when motion is allowed', async ({ page }) => {
      const { puzzle, circuit, status, toggle } = await openPuzzle(page);
      await toggle('A').click();
      await expect(toggle('A')).toHaveAttribute('aria-checked', 'true');
      await expect(status).toHaveText('Switch A is on. The lamp stays dark.');
      // One-off animations drop out of getAnimations() once finished, so check the computed name.
      await expect(circuit.locator('[data-part="signal"]')).toHaveCSS(
        'animation-name',
        reducedMotion === 'reduce' ? 'none' : 'trace-draw',
      );

      await toggle('B').click();
      await expect(circuit).toHaveAttribute('data-lit', 'true');
      await expect(status).toHaveText('Switch B is on. The lamp is lit! Solved in 2 flips, the fewest it takes.');
      if (reducedMotion === 'reduce') await expect(circuit.locator('[data-part="lamp-ring"]')).toBeHidden();

      // Switched off again, the lamp goes dark and its rays go out with it.
      await toggle('B').click();
      await expect(circuit).toHaveAttribute('data-lit', 'false');
      await expect(circuit.locator('[data-part="lamp-rays-out"]')).toHaveCSS('opacity', '0');

      await puzzle.getByRole('button', { name: 'Next level' }).click();
      await expect(puzzle.getByRole('heading', { name: 'Level 2: Say no' })).toBeVisible();
      await expect(toggle('A')).toBeFocused();
      await expect(puzzle.getByRole('button', { name: 'Level 1, solved' })).toBeVisible();
    });
  });
}

test('the circuit puzzle can be played from the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard use is checked on desktop');
  const { circuit, toggle } = await openPuzzle(page);
  await toggle('A').focus();
  await page.keyboard.press('Space');
  await expect(toggle('A')).toHaveAttribute('aria-checked', 'true');
  await toggle('B').focus();
  await page.keyboard.press('Enter');
  await expect(circuit).toHaveAttribute('data-lit', 'true');
});

test('the circuit puzzle fits a 320px screen, and its switches do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  const { puzzle, circuit } = await openPuzzle(page);
  await puzzle.getByRole('button', { name: 'Level 5', exact: true }).click();
  const switches = puzzle.getByRole('switch');
  await expect(switches).toHaveCount(4);
  let bottom = -Infinity;
  for (const each of await switches.all()) {
    const box = await each.boundingBox();
    expect(box).not.toBeNull();
    if (!box) continue;
    expect(box.y).toBeGreaterThanOrEqual(bottom);
    expect(box.height).toBeGreaterThanOrEqual(35);
    bottom = box.y + box.height;
  }
  const drawing = await circuit.boundingBox();
  expect((drawing?.x ?? 0) + (drawing?.width ?? 0)).toBeLessThanOrEqual(320);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('the circuit puzzle is not printed', async ({ page }) => {
  const { circuit } = await openPuzzle(page);
  await page.emulateMedia({ media: 'print' });
  await expect(circuit).toBeHidden();
});

test.describe('circuit puzzle in forced-colors mode', () => {
  test.use({ forcedColors: 'active', reducedMotion: 'reduce' });

  test('a trace that is on still looks different from one that is off', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright emulates forced colours in Chromium only');
    const { circuit, toggle } = await openPuzzle(page);
    await toggle('A').click();
    const strokeOf = (part: string) =>
      circuit
        .locator(`[data-part="${part}"]`)
        .first()
        .evaluate((element) => getComputedStyle(element).stroke);
    expect(await strokeOf('signal')).not.toBe(await strokeOf('wire'));
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`circuit puzzle accessibility (${colorScheme})`, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' });

    test('has no WCAG 2.1 A/AA violations once solved, with the words open', async ({ page }) => {
      const { puzzle, circuit, toggle } = await openPuzzle(page);
      await toggle('A').click();
      await toggle('B').click();
      await expect(circuit).toHaveAttribute('data-lit', 'true');
      await puzzle.locator('summary').click();
      await expect(puzzle.getByText('The lamp follows gate 1. It is lit.')).toBeVisible();
      const { violations } = await new AxeBuilder({ page })
        .include('section[aria-labelledby="circuit-puzzle-heading"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target.join(' ')) })),
      ).toEqual([]);
    });
  });
}
