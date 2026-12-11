// The site's small secrets: a styled console greeting, and key sequences that
// fire the easter eggs (src/components/spike-egg.tsx). Nothing here touches the network.

import { sendSpike } from './footer-neuron';

/** Typed anywhere outside a field, this fires the easter egg. */
export const SECRET_SEQUENCE = 'spike';

/** How long the easter egg toast stays up by itself. */
export const TOAST_MS = 6000;

/**
 * Returns a function to feed keys (`KeyboardEvent.key`) one at a time; it
 * answers true when the keys just typed spell `sequence` (case-insensitive),
 * then starts over. Named keys (Shift, ArrowLeft...) neither count nor break it.
 */
export function createSequenceMatcher(sequence: string): (key: string) => boolean {
  const target = sequence.toLowerCase();
  let typed = '';
  return (key) => {
    if (key.length !== 1) return false;
    typed = (typed + key.toLowerCase()).slice(-target.length);
    if (typed !== target) return false;
    typed = '';
    return true;
  };
}

/** The Konami code, as `KeyboardEvent.key` values. It sets off a cascade. */
export const KONAMI_CODE = [
  'ArrowUp',
  'ArrowUp',
  'ArrowDown',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ArrowLeft',
  'ArrowRight',
  'b',
  'a',
] as const;

/** Typed anywhere outside a field, this rolls a d20. */
export const D20_SEQUENCE = 'd20';

/** How long the Konami cascade stays on the page; matches `--animate-cascade` in src/styles.css. */
export const CASCADE_MS = 1400;

/** Full-strength volleys the cascade sends into a network on the page (the home hero's `NeuralBackdrop`). */
export const CASCADE_VOLLEYS = 3;

/**
 * Sends the cascade's volleys through `sendSpike` (`FOOTER_SPIKE_EVENT`), so
 * a network on the page plays them one after another. Answers how many were
 * taken: none where no network listens, or where motion is reduced.
 */
export function sendCascadeVolleys(send: (strength: number) => boolean = sendSpike): number {
  let taken = 0;
  for (let sent = 0; sent < CASCADE_VOLLEYS; sent += 1) {
    if (send(1)) taken += 1;
  }
  return taken;
}

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock']);

const normalizeKey = (key: string) => (key.length === 1 ? key.toLowerCase() : key);

/**
 * Like `createSequenceMatcher`, but for sequences with named keys (arrows):
 * every key counts except the modifiers (Shift, Control...), letters in any
 * case. Answers true when the keys just pressed are `keys`, then starts over.
 */
export function createKeySequenceMatcher(keys: readonly string[]): (key: string) => boolean {
  const target = keys.map(normalizeKey);
  let recent: string[] = [];
  return (key) => {
    if (MODIFIER_KEYS.has(key)) return false;
    recent = [...recent, normalizeKey(key)].slice(-target.length);
    if (recent.length !== target.length || recent.some((pressed, index) => pressed !== target[index])) return false;
    recent = [];
    return true;
  };
}

export type SecretId = 'spike' | 'cascade' | 'd20';

/** Every secret, with a fresh matcher for its keys. */
export const SECRETS: readonly { id: SecretId; createMatcher: () => (key: string) => boolean }[] = [
  { id: 'spike', createMatcher: () => createSequenceMatcher(SECRET_SEQUENCE) },
  { id: 'cascade', createMatcher: () => createKeySequenceMatcher(KONAMI_CODE) },
  { id: 'd20', createMatcher: () => createSequenceMatcher(D20_SEQUENCE) },
];

/**
 * Returns a function to feed keys one at a time; it names the secret the keys
 * just completed, or answers null. Every secret sees every key.
 */
export function createSecretWatcher(): (key: string) => SecretId | null {
  const watchers = SECRETS.map(({ id, createMatcher }) => ({ id, matches: createMatcher() }));
  return (key) => {
    let found: SecretId | null = null;
    for (const { id, matches } of watchers) {
      if (matches(key) && found === null) found = id;
    }
    return found;
  };
}

/** True when a key event comes from somewhere the visitor is typing text. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return (
    target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null
  );
}

/** True when a key event comes from inside a dialog, which has keys of its own (and makes the rest of the page inert). */
export function isInDialog(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"], dialog') !== null;
}

/** One styled greeting for visitors who open the developer tools. */
export function greetConsole(out: Pick<Console, 'info'> = console): void {
  out.info(
    `%c⚡ Hello, fellow inspector of elements.%c\nThis site is hand-built with React, TanStack Router and Tailwind CSS.\nPsst: type "${SECRET_SEQUENCE}" anywhere on the page.`,
    'font: 600 16px/1.5 ui-sans-serif, system-ui, sans-serif; color: #0d9488;',
    'font: 13px/1.5 ui-sans-serif, system-ui, sans-serif;',
  );
}
