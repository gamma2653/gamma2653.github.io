import { describe, expect, test } from '@rstest/core';
import {
  CHORD_MS,
  GO_KEY,
  GO_SHORTCUTS,
  OPEN_SHORTCUTS_EVENT,
  createGoChord,
  isShortcutEvent,
  openShortcuts,
  type ShortcutKeyEvent,
} from '../../src/lib/shortcuts';

function keyEvent(overrides: Partial<ShortcutKeyEvent> = {}): ShortcutKeyEvent {
  return {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    defaultPrevented: false,
    target: document.body,
    ...overrides,
  };
}

describe('createGoChord', () => {
  test('g then a shortcut letter goes to its page', () => {
    for (const { key, to } of GO_SHORTCUTS) {
      const go = createGoChord();
      expect(go('g', 0)).toBeNull();
      expect(go(key, 100)).toBe(to);
    }
  });

  test('the second key must come within CHORD_MS', () => {
    const go = createGoChord();
    go('g', 0);
    expect(go('a', CHORD_MS + 1)).toBeNull();
    go('g', 1000);
    expect(go('a', 1000 + CHORD_MS)).toBe('/about');
  });

  test('a letter on its own does nothing, and a chord is used once', () => {
    const go = createGoChord();
    expect(go('a', 0)).toBeNull();
    go('g', 10);
    expect(go('a', 20)).toBe('/about');
    expect(go('a', 30)).toBeNull();
  });

  test('another key in between cancels it, and g again starts over', () => {
    const go = createGoChord();
    go('g', 0);
    expect(go('x', 10)).toBeNull();
    expect(go('a', 20)).toBeNull();
    go('g', 30);
    go('g', 40);
    expect(go('s', 50)).toBe('/software');
  });

  test('named keys neither count nor cancel it, and capitals count', () => {
    const go = createGoChord();
    go('g', 0);
    expect(go('Shift', 5)).toBeNull();
    expect(go('C', 10)).toBe('/contact');
  });

  test('every shortcut has a letter of its own, and none is g', () => {
    const keys = GO_SHORTCUTS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toHaveLength(1);
      expect(key).not.toBe(GO_KEY);
    }
    const paths = GO_SHORTCUTS.map(({ to }) => to);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('isShortcutEvent', () => {
  test('a plain key on the page counts', () => {
    expect(isShortcutEvent(keyEvent())).toBe(true);
    expect(isShortcutEvent(keyEvent({ target: document.createElement('button') }))).toBe(true);
  });

  test('modified, repeated or already handled keys do not', () => {
    expect(isShortcutEvent(keyEvent({ ctrlKey: true }))).toBe(false);
    expect(isShortcutEvent(keyEvent({ metaKey: true }))).toBe(false);
    expect(isShortcutEvent(keyEvent({ altKey: true }))).toBe(false);
    expect(isShortcutEvent(keyEvent({ repeat: true }))).toBe(false);
    expect(isShortcutEvent(keyEvent({ defaultPrevented: true }))).toBe(false);
  });

  test('keys typed into a field or pressed inside a dialog do not', () => {
    expect(isShortcutEvent(keyEvent({ target: document.createElement('input') }))).toBe(false);
    expect(isShortcutEvent(keyEvent({ target: document.createElement('textarea') }))).toBe(false);

    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    const button = document.createElement('button');
    dialog.appendChild(button);
    expect(isShortcutEvent(keyEvent({ target: button }))).toBe(false);
  });
});

describe('openShortcuts', () => {
  test('dispatches the open event on window', () => {
    let heard = 0;
    const listener = () => {
      heard += 1;
    };
    window.addEventListener(OPEN_SHORTCUTS_EVENT, listener);
    openShortcuts();
    window.removeEventListener(OPEN_SHORTCUTS_EVENT, listener);
    expect(heard).toBe(1);
  });
});
