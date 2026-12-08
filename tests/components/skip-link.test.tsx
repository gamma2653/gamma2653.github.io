import { describe, expect, test } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Page from '../../src/components/page';
import SkipLink from '../../src/components/skip-link';
import { MAIN_CONTENT_ID } from '../../src/lib/main-content';

function renderWithPage() {
  return render(
    <>
      <SkipLink />
      <button type="button">Navigation stand-in</button>
      <Page>
        <p>content</p>
      </Page>
    </>,
  );
}

describe('SkipLink', () => {
  test('is a link to the main content', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveAttribute('href', `#${MAIN_CONTENT_ID}`);
  });

  test('is kept above the page until it has focus, and never printed', () => {
    render(<SkipLink />);
    const link = screen.getByRole('link', { name: 'Skip to main content' });
    expect(link).toHaveClass('absolute', '-top-40', 'focus:top-4', 'print:hidden');
  });

  test('clicking moves focus to main without changing the URL', async () => {
    const user = userEvent.setup();
    renderWithPage();
    const before = window.location.href;

    await user.click(screen.getByRole('link', { name: 'Skip to main content' }));

    expect(screen.getByRole('main')).toHaveFocus();
    expect(window.location.href).toBe(before);
  });

  test('is the first tab stop, and Enter moves focus to main', async () => {
    const user = userEvent.setup();
    renderWithPage();

    await user.tab();
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(screen.getByRole('main')).toHaveFocus();
  });
});
