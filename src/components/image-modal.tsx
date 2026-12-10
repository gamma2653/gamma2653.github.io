import type { KeyboardEvent } from 'react';
import { Dialog, DialogPanel, DialogBackdrop } from '@headlessui/react';
import { ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from '@heroicons/react/24/outline';

type ImageModalProps = {
  isOpen: boolean;
  onClose: () => void;
  imageSrc: string | null;
  imageAlt: string;
  /** When given, shows a Previous image button and makes the Left arrow key go back. */
  onPrevious?: () => void;
  /** When given, shows a Next image button and makes the Right arrow key go forward. */
  onNext?: () => void;
}

/** The round buttons laid over the image: close, previous and next. */
const overlayButton = 'absolute rounded-full bg-black/50 p-2 text-white hover:bg-black/70 transition-colors';
const stepButtonClasses = `${overlayButton} top-1/2 -translate-y-1/2`;

export default function ImageModal({ isOpen, onClose, imageSrc, imageAlt, onPrevious, onNext }: ImageModalProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' && onPrevious) {
      event.preventDefault();
      onPrevious();
    } else if (event.key === 'ArrowRight' && onNext) {
      event.preventDefault();
      onNext();
    }
  };

  return (
    // Headless UI puts role="dialog" on this root, so it needs a box of its own
    // (fixed children add none); it is named after the image it shows.
    // The arrow keys are handled here, on the root: Headless UI focuses the
    // dialog element itself when it opens, so a handler on anything inside it
    // would never see a key pressed before Tab.
    <Dialog
      open={isOpen}
      onClose={onClose}
      aria-label={imageAlt || undefined}
      className="fixed inset-0 z-50"
      onKeyDown={handleKeyDown}
    >
      <DialogBackdrop className="fixed inset-0 bg-black/75 transition-opacity" />

      <div className="fixed inset-0 z-10 overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel className="relative max-w-7xl w-full">
            {/* On the image's corner, not above it: above the panel it left the
                screen on short viewports such as a phone held sideways. First
                in the panel, so it is the first Tab stop. */}
            <button
              type="button"
              onClick={onClose}
              className={`${overlayButton} top-2 right-2`}
              aria-label="Close modal"
            >
              <XMarkIcon className="h-6 w-6" aria-hidden="true" />
            </button>

            {imageSrc != null && (
              <img
                src={imageSrc}
                alt={imageAlt}
                className="w-full h-auto max-h-[calc(100dvh-2rem)] object-contain rounded-lg"
              />
            )}

            {onPrevious && (
              <button
                type="button"
                onClick={onPrevious}
                className={`${stepButtonClasses} left-2`}
                aria-label="Previous image"
              >
                <ChevronLeftIcon className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                className={`${stepButtonClasses} right-2`}
                aria-label="Next image"
              >
                <ChevronRightIcon className="h-6 w-6" aria-hidden="true" />
              </button>
            )}
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
