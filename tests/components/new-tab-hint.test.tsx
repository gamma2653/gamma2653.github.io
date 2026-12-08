import { describe, expect, test } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import NewTabHint from '../../src/components/new-tab-hint';
import { externalLink, NEW_TAB_HINT_ID } from '../../src/lib/external-link';

describe('NewTabHint', () => {
  test('is hidden and carries the shared id', () => {
    render(<NewTabHint />);
    const hint = document.getElementById(NEW_TAB_HINT_ID);
    expect(hint).not.toBeNull();
    expect(hint).toHaveAttribute('hidden');
    expect(hint).toHaveTextContent('Opens in a new tab');
  });

  test('describes a link that uses externalLink, without changing its name', () => {
    render(
      <>
        <NewTabHint />
        <a href="https://example.com" {...externalLink}>Example</a>
      </>,
    );
    const link = screen.getByRole('link', { name: 'Example' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(link).toHaveAttribute('aria-describedby', NEW_TAB_HINT_ID);
    expect(link).toHaveAccessibleDescription('Opens in a new tab');
  });
});
