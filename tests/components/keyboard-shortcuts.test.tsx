import { describe, expect, test } from '@rstest/core';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import KeyboardShortcuts from '../../src/components/keyboard-shortcuts';
import { GO_SHORTCUTS, openShortcuts } from '../../src/lib/shortcuts';
import { renderWithRouter } from '../test-utils';

async function renderShortcuts() {
  renderWithRouter(
    <>
      <input aria-label="Name" />
      <p>ready</p>
      <KeyboardShortcuts />
    </>,
  );
  await screen.findByText('ready');
}

describe('KeyboardShortcuts', () => {
  test('? opens a named dialog listing every shortcut', async () => {
    await renderShortcuts();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    for (const { label } of GO_SHORTCUTS) {
      expect(within(dialog).getByText(label, { selector: 'dd' })).toBeInTheDocument();
    }
    expect(within(dialog).getByText('Show this list')).toBeInTheDocument();
  });

  test('Escape and the Close button close it', async () => {
    await renderShortcuts();
    const user = userEvent.setup();

    fireEvent.keyDown(document.body, { key: '?' });
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  test('? typed into a field or with a modifier does nothing', async () => {
    await renderShortcuts();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name' }), { key: '?' });
    fireEvent.keyDown(document.body, { key: '?', ctrlKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('openShortcuts() opens it too', async () => {
    await renderShortcuts();
    act(() => openShortcuts());
    expect(await screen.findByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
  });

  test('the dialog pops in only under motion-safe', async () => {
    await renderShortcuts();
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    for (const element of dialog.querySelectorAll('[class*="animate-"]')) {
      const animations = (element.getAttribute('class') ?? '').split(' ').filter((name) => name.includes('animate-'));
      for (const name of animations) expect(name.startsWith('motion-safe:')).toBe(true);
    }
  });
});
