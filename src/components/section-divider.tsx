import clsx from 'clsx';
import { useInView } from '../lib/use-in-view';

type SectionDividerProps = {
  className?: string;
};

// Each half of the trace runs out from the spike once it has fired.
const half =
  'h-0.5 flex-1 rounded-full from-accent-500 to-transparent dark:from-accent-400 motion-safe:transition-transform motion-safe:delay-500 motion-safe:duration-700 motion-safe:ease-out';

/**
 * The break between the sections of a page (Home, Software, Robotics, About,
 * Contact): a flat
 * membrane trace with one action potential in the middle. The first time it
 * scrolls into view the spike draws itself and the trace runs out to both
 * sides, all `motion-safe:`; without IntersectionObserver or under reduced
 * motion it is drawn at once. Decorative (`aria-hidden`) and never printed.
 */
export default function SectionDivider({ className }: SectionDividerProps) {
  const [ref, drawn] = useInView<HTMLDivElement>({ rootMargin: '0px 0px -10% 0px' });

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-part="section-divider"
      data-drawn={drawn ? 'true' : 'false'}
      className={clsx('my-8 flex items-center sm:my-10 print:hidden', className)}
    >
      <span className={clsx(half, 'origin-right bg-linear-to-l', drawn ? 'scale-x-100' : 'motion-safe:scale-x-0')} />
      <svg
        viewBox="0 0 64 24"
        fill="none"
        className="h-6 w-16 shrink-0 text-accent-600 dark:text-accent-400 forced-colors:text-[CanvasText]"
      >
        <path
          pathLength={1}
          d="M0 12H20L25 10L30 2L35 20L39 12H64"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          className={
            drawn ? 'motion-safe:animate-trace-draw' : 'motion-safe:[stroke-dasharray:1] motion-safe:[stroke-dashoffset:1]'
          }
        />
      </svg>
      <span className={clsx(half, 'origin-left bg-linear-to-r', drawn ? 'scale-x-100' : 'motion-safe:scale-x-0')} />
    </div>
  );
}
