import { describe, expect, test } from '@rstest/core';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRouterState } from '@tanstack/react-router';
import KeyboardShortcuts from '../../src/components/keyboard-shortcuts';
import { GO_SHORTCUTS, openShortcuts } from '../../src/lib/shortcuts';
import { renderWithRouter } from '../test-utils';

/** Shows the router's current path, so a test can see where a shortcut went. */
function Where() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  return <p data-testid="where">{pathname}</p>;
}

async function renderShortcuts() {
  renderWithRouter(
    <>
      <input aria-label="Name" />
      <p>ready</p>
      <Where />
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

  test('g then a letter goes to that page, and only the letter is handled', async () => {
    await renderShortcuts();
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
    // fireEvent answers false when the key was preventDefault-ed.
    expect(fireEvent.keyDown(document.body, { key: 'g' })).toBe(true);
    expect(fireEvent.keyDown(document.body, { key: 'a' })).toBe(false);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/about$/));
  });

  test('g then a letter typed into a field stays in the field', async () => {
    await renderShortcuts();
    const field = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.keyDown(field, { key: 'g' });
    expect(fireEvent.keyDown(field, { key: 'a' })).toBe(true);
    await act(async () => {});
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  test('keys pressed inside the open list do not navigate', async () => {
    await renderShortcuts();
    fireEvent.keyDown(document.body, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    const close = within(dialog).getByRole('button', { name: 'Close' });
    fireEvent.keyDown(close, { key: 'g' });
    expect(fireEvent.keyDown(close, { key: 'a' })).toBe(true);
    await act(async () => {});
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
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
