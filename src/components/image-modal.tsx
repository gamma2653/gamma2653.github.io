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

const stepButtonClasses =
  'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-2 text-white hover:bg-black/70 transition-colors';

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
    <Dialog open={isOpen} onClose={onClose} className="relative z-50">
      <DialogBackdrop className="fixed inset-0 bg-black/75 transition-opacity" />

      <div className="fixed inset-0 z-10 overflow-y-auto" onKeyDown={handleKeyDown}>
        <div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel className="relative max-w-7xl w-full">
            <button
              onClick={onClose}
              className="absolute -top-12 right-0 text-white hover:text-gray-300 transition-colors"
              aria-label="Close modal"
            >
              <XMarkIcon className="h-8 w-8" />
            </button>

            {imageSrc != null && (
              <img
                src={imageSrc}
                alt={imageAlt}
                className="w-full h-auto max-h-[90vh] object-contain rounded-lg"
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
