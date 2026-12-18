import { Fragment, useRef, type ReactNode } from 'react';
import { Description, Dialog, DialogPanel, DialogTitle, Transition, TransitionChild } from '@headlessui/react';
import { ArrowsPointingInIcon } from '@heroicons/react/20/solid';
import NeuralBackdrop from './neural-backdrop';
import { FOCUS_INTRO, FOCUS_STILL_INTRO } from '../lib/footer-neuron';
import { prefersReducedMotion } from '../lib/motion';

/** Text sits on one of these, so the network never runs bright behind a glyph. */
const surface = 'relative rounded-xl bg-gray-100/90 p-3 dark:bg-gray-900/90';

type NetworkFocusProps = {
  open: boolean;
  /** Asked to close: "Show the page" or Escape. */
  onClose: () => void;
  /** The view has gone, after its sweep out. */
  onClosed: () => void;
  /** The footer neuron's controls, which live here while the view is up. */
  children: ReactNode;
};

/**
 * The footer neuron's focused view: the page is swept away from the bottom
 * up, leaving a quiet network (`NeuralBackdrop` with `quiet`) and the
 * neuron's controls, so the visitor's own spikes can be followed through it.
 * Opened by "Focus on the network" in the footer; "Show the page" or Escape
 * sweeps the page back.
 *
 * It is a modal dialog (Headless UI): the page under it is inert, focus is
 * kept inside and goes back to the footer's button on close. The sweep is a
 * `clip-path` transition under `motion-safe:`; with reduced motion the view
 * simply appears, and its network is drawn at rest.
 *
 * A close asked for while the view is still sweeping in waits for the sweep
 * to end, then runs: interrupting Headless UI's enter transition can leave
 * it stuck (seen in Firefox), with the clipped panel still mounted and the
 * page under it inert.
 */
export default function NetworkFocus({ open, onClose, onClosed, children }: NetworkFocusProps) {
  const still = open && prefersReducedMotion();
  /** True from the start of the sweep in until it has ended. */
  const entering = useRef(false);
  /** A close was asked for during the sweep in. */
  const closeAsked = useRef(false);

  function requestClose() {
    if (entering.current) {
      closeAsked.current = true;
      return;
    }
    onClose();
  }

  function beforeEnter() {
    entering.current = true;
    closeAsked.current = false;
  }

  function afterEnter() {
    entering.current = false;
    if (!closeAsked.current) return;
    closeAsked.current = false;
    onClose();
  }

  return (
    <Transition show={open} afterLeave={onClosed}>
      <Dialog onClose={requestClose} className="fixed inset-0 z-50 print:hidden">
        <TransitionChild as={Fragment} beforeEnter={beforeEnter} afterEnter={afterEnter}>
        <DialogPanel
          data-part="network-focus"
          className="fixed inset-0 flex flex-col justify-between gap-4 bg-gray-100 p-4 text-gray-700 [clip-path:inset(0)] sm:p-6 dark:bg-gray-900 dark:text-gray-200 motion-safe:transition-[clip-path] motion-safe:duration-700 motion-safe:ease-in-out data-closed:[clip-path:inset(100%_0_0_0)]"
        >
          <NeuralBackdrop quiet className="absolute inset-0" />

          <div className={`${surface} flex flex-wrap items-start justify-between gap-x-4 gap-y-2`}>
            <div className="min-w-0">
              <DialogTitle className="font-display text-lg font-semibold text-gray-900 dark:text-gray-100">
                The network
              </DialogTitle>
              <Description className="mt-1 max-w-prose text-sm">{still ? FOCUS_STILL_INTRO : FOCUS_INTRO}</Description>
            </div>
            <button
              type="button"
              onClick={requestClose}
              className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:border-accent-500 hover:text-accent-800 dark:border-gray-600 dark:text-gray-200 dark:hover:border-accent-400 dark:hover:text-accent-200"
            >
              Show the page
              <ArrowsPointingInIcon aria-hidden="true" className="size-4" />
            </button>
          </div>

          <div
            className={`${surface} flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 self-center text-xs sm:text-sm`}
          >
            {children}
          </div>
        </DialogPanel>
        </TransitionChild>
      </Dialog>
    </Transition>
  );
}
