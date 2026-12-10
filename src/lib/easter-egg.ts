// The site's small secret: a styled console greeting, and a key sequence that
// fires a spike (src/components/spike-egg.tsx). Nothing here touches the network.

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

/** True when a key event comes from somewhere the visitor is typing text. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  return (
    target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') !== null
  );
}

/** One styled greeting for visitors who open the developer tools. */
export function greetConsole(out: Pick<Console, 'info'> = console): void {
  out.info(
    `%cΓÜí Hello, fellow inspector of elements.%c\nThis site is hand-built with React, TanStack Router and Tailwind CSS.\nPsst: type "${SECRET_SEQUENCE}" anywhere on the page.`,
    'font: 600 16px/1.5 ui-sans-serif, system-ui, sans-serif; color: #0d9488;',
    'font: 13px/1.5 ui-sans-serif, system-ui, sans-serif;',
  );
}
