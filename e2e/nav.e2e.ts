import { expect, test } from '@playwright/test';
import { url } from './pages';

test.describe('navigation', () => {
  test('the bar links navigate and mark the current page', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the horizontal bar is hidden below md');
    await page.goto(url('/'));
    const nav = page.getByRole('navigation', { name: 'Main' });

    await nav.getByRole('link', { name: 'About' }).click();
    await expect(page).toHaveURL(/#\/about$/);
    await expect(nav.getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');

    await nav.getByRole('button', { name: 'Projects' }).click();
    await nav.getByRole('link', { name: 'Robotics' }).click();
    await expect(page).toHaveURL(/#\/robotics$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Robotics' })).toBeVisible();
    // The popover closes after choosing a page.
    await expect(nav.getByRole('link', { name: 'Software' })).toBeHidden();

    await nav.getByRole('link', { name: 'Christopher De Jesus' }).click();
    await expect(page).toHaveURL(/#\/$/);
  });

  test('the menu button opens the links on small screens', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the menu button only exists below md');
    await page.goto(url('/'));
    const nav = page.getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Contact' })).toBeHidden();

    await nav.getByRole('button', { name: 'Open main menu' }).click();
    await nav.getByRole('link', { name: 'Software' }).click();
    await expect(page).toHaveURL(/#\/software$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Software' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Contact' })).toBeHidden();
  });

  test('the menu closes when the page changes from outside it', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'the menu button only exists below md');
    await page.goto(url('/about'));
    const nav = page.getByRole('navigation', { name: 'Main' });
    const menu = nav.getByRole('button', { name: 'Open main menu' });
    await menu.click();
    await expect(nav.getByRole('link', { name: 'Contact' })).toBeVisible();

    await nav.getByRole('link', { name: 'Christopher De Jesus' }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect(nav.getByRole('link', { name: 'Contact' })).toBeHidden();
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('the hero buttons lead to projects and contact', async ({ page }) => {
    await page.goto(url('/'));
    await page.getByRole('main').getByRole('link', { name: 'Contact' }).first().click();
    await expect(page).toHaveURL(/#\/contact$/);
  });

  test('the reading progress bar fills as the page scrolls', async ({ page }) => {
    await page.goto(url('/software'));
    const progress = page.getByTestId('scroll-progress');
    await expect(progress).toHaveAttribute('data-progress', '0.00');
    // Screenshots without a reserved height can still grow the page after the
    // first jump (one long column on a phone), leaving the reader short of the
    // bottom; jump again on each try until the bottom holds.
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        return progress.getAttribute('data-progress');
      })
      .toBe('1.00');
    await expect(progress).toHaveAttribute('data-state', 'tracking');
  });

  test('only the current page\'s active bar carries the view-transition name', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the horizontal bar is hidden below md');
    await page.goto(url('/robotics'));
    await expect(page.getByRole('heading', { level: 1, name: 'Robotics' })).toBeVisible();
    const supported = await page.evaluate(() => CSS.supports('view-transition-name', 'none'));
    test.skip(!supported, 'this browser has no View Transitions');

    // A duplicate name would make the browser skip the whole route transition.
    const nav = page.getByRole('navigation', { name: 'Main' });
    const named = async () =>
      (
        await nav
          .locator('[data-part="active-bar"]')
          .evaluateAll((bars) => bars.map((bar) => getComputedStyle(bar).getPropertyValue('view-transition-name')))
      ).filter((name) => name === 'nav-active');
    expect(await named()).toHaveLength(1);
    await expect(nav.getByRole('button', { name: 'Projects' }).locator('[data-part="active-bar"]')).toHaveCSS(
      'view-transition-name',
      'nav-active',
    );

    await nav.getByRole('link', { name: 'Christopher De Jesus' }).click();
    await expect(page).toHaveURL(/#\/$/);
    await expect.poll(named).toHaveLength(0);
  });

  test('the nav stays in view while scrolling', async ({ page }) => {
    await page.goto(url('/software'));
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeInViewport();
  });
});
