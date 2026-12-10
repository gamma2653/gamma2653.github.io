import { Fragment, useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { XMarkIcon } from '@heroicons/react/20/solid';
import {
  GO_KEY,
  GO_SHORTCUTS,
  HELP_KEY,
  OPEN_SHORTCUTS_EVENT,
  createGoChord,
  isShortcutEvent,
} from '../lib/shortcuts';

const keyCap =
  'inline-block min-w-6 rounded-md border border-b-2 border-gray-300 bg-gray-50 px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-gray-800 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-100';

const groupHeading = 'mt-5 font-display text-sm font-semibold text-gray-900 dark:text-gray-100';

const shortcutList =
  'mt-2 grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm text-gray-700 dark:text-gray-200';

function Keys({ keys }: { keys: readonly string[] }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      {keys.map((key, index) => (
        <Fragment key={index}>
          {index > 0 && <span className="text-xs text-gray-600 dark:text-gray-300">then</span>}
          <kbd className={keyCap}>{key}</kbd>
        </Fragment>
      ))}
    </span>
  );
}

/**
 * Site-wide keyboard shortcuts, rendered once in `__root.tsx`: `?` opens a
 * dialog listing them (Headless UI traps focus, Escape closes it and focus
 * returns), and `g` then a letter goes to a page. Keys typed into a field, with
 * Ctrl, Alt or Meta, or inside a dialog are left alone. `openShortcuts()`
 * (the footer hint) opens the list too.
 */
export default function KeyboardShortcuts() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const go = createGoChord();
    function onKeyDown(event: KeyboardEvent) {
      if (!isShortcutEvent(event)) return;
      if (event.key === HELP_KEY) {
        event.preventDefault();
        setOpen(true);
        return;
      }
      const to = go(event.key, Date.now());
      if (to === null) return;
      event.preventDefault();
      void navigate({ to });
    }
    const onOpen = () => setOpen(true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    };
  }, [navigate]);

  return (
    // Headless UI puts role="dialog" and its name on this root, so it must have a
    // box of its own (fixed children add no height): it covers the viewport.
    <Dialog open={open} onClose={() => setOpen(false)} className="fixed inset-0 z-50 print:hidden">
      <DialogBackdrop className="fixed inset-0 bg-gray-950/60" />

      <div className="fixed inset-0 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel className="w-full max-w-md rounded-xl border border-accent-400 bg-white p-6 shadow-xl shadow-accent-900/10 dark:border-accent-500 dark:bg-gray-800 motion-safe:animate-toast-in">
            <div className="flex items-start justify-between gap-4">
              <DialogTitle className="font-display text-lg font-semibold text-gray-900 dark:text-gray-100">
                Keyboard shortcuts
              </DialogTitle>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="-m-1 shrink-0 rounded-md p-1 text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-gray-700 dark:hover:text-gray-100"
              >
                <XMarkIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">They work anywhere outside a text field.</p>

            <h3 className={groupHeading}>Go to a page</h3>
            <dl className={shortcutList}>
              {GO_SHORTCUTS.map(({ key, label }) => (
                <Fragment key={key}>
                  <dt>
                    <Keys keys={[GO_KEY, key]} />
                  </dt>
                  <dd>{label}</dd>
                </Fragment>
              ))}
            </dl>

            <h3 className={groupHeading}>Anywhere</h3>
            <dl className={shortcutList}>
              <dt>
                <Keys keys={[HELP_KEY]} />
              </dt>
              <dd>Show this list</dd>
              <dt>
                <Keys keys={['Esc']} />
              </dt>
              <dd>Close this list or a message</dd>
            </dl>

            <p className="mt-5 border-t border-gray-200 pt-4 text-sm text-gray-600 dark:border-gray-700 dark:text-gray-300">
              A few keys are secret. One of them goes up, up, down, down...
            </p>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
