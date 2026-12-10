// Keyboard shortcuts (src/components/keyboard-shortcuts.tsx): "?" lists them,
// and "g" then a letter goes to a page. Nothing here touches the network.
import { isTypingTarget } from './easter-egg';

/** Opens the shortcut list. */
export const HELP_KEY = '?';

/** The first key of a "go to" shortcut. */
export const GO_KEY = 'g';

/** How long after `g` the second key still counts. */
export const CHORD_MS = 1500;

/** Dispatched on window by `openShortcuts()`; `KeyboardShortcuts` opens its list when it hears it. */
export const OPEN_SHORTCUTS_EVENT = 'site:open-shortcuts';

/** `g` then one of these letters goes to that page. */
export const GO_SHORTCUTS = [
  { key: 'h', to: '/', label: 'Home' },
  { key: 'a', to: '/about', label: 'About' },
  { key: 's', to: '/software', label: 'Software' },
  { key: 'r', to: '/robotics', label: 'Robotics' },
  { key: 'e', to: '/academics', label: 'Academics' },
  { key: 'c', to: '/contact', label: 'Contact' },
] as const;

export type GoPath = (typeof GO_SHORTCUTS)[number]['to'];

/**
 * Returns a function to feed keys (`KeyboardEvent.key`) with the time they
 * were pressed; it answers the page to go to when the keys just pressed are
 * `g` and then a shortcut letter within `timeoutMs`, and null otherwise.
 * Named keys (Shift, ArrowLeft...) neither count nor break a chord.
 */
export function createGoChord(timeoutMs: number = CHORD_MS): (key: string, now: number) => GoPath | null {
  let armedAt: number | null = null;
  return (key, now) => {
    if (key.length !== 1) return null;
    const letter = key.toLowerCase();
    const armed = armedAt !== null && now - armedAt <= timeoutMs;
    armedAt = null;
    if (armed) {
      const shortcut = GO_SHORTCUTS.find((candidate) => candidate.key === letter);
      if (shortcut) return shortcut.to;
    }
    if (letter === GO_KEY) armedAt = now;
    return null;
  };
}

export type ShortcutKeyEvent = Pick<
  KeyboardEvent,
  'ctrlKey' | 'metaKey' | 'altKey' | 'repeat' | 'defaultPrevented' | 'target'
>;

/**
 * True when a key press may trigger a shortcut: no Ctrl, Alt or Meta, not a
 * held-down repeat, not already handled, not typed into a field and not
 * inside a dialog (which has keys of its own).
 */
export function isShortcutEvent(event: ShortcutKeyEvent): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || event.defaultPrevented) return false;
  if (isTypingTarget(event.target)) return false;
  const target = event.target;
  return !(target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"], dialog') !== null);
}

/** Opens the shortcut list from anywhere (the footer hint), without a router. */
export function openShortcuts(): void {
  window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
}
