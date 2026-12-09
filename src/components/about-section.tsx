import clsx from 'clsx';
import { headingId, sectionNumber } from '../lib/about';
import { useInView } from '../lib/use-in-view';

type AboutSectionProps = {
  id: string;
  /** 0-based position on the page; shown as `01`, `02`... */
  index: number;
  title: string;
  /** The last section: its spine fades out instead of running on to a next node. */
  last?: boolean;
  /** Kept when printing (the resume). Any other section is hidden in print. */
  printable?: boolean;
  /** Shown beside the heading, e.g. the print button. */
  action?: React.ReactNode;
  children?: React.ReactNode;
};

/** The halo pings once when the section arrives, then stays hidden. */
const HALO_ONCE: React.CSSProperties = { animationIterationCount: 1, animationFillMode: 'forwards' };

/**
 * One numbered section of the About page, hung on a vertical spine like a
 * neuron on an axon. The first time the section scrolls into view its node
 * fires, its stretch of spine fills from the top and its heading slides in.
 * All of that is `motion-safe:` only; without IntersectionObserver or under
 * reduced motion the section is shown in its final state at once.
 */
export default function AboutSection({
  id,
  index,
  title,
  last = false,
  printable = false,
  action,
  children,
}: AboutSectionProps) {
  const [ref, active] = useInView<HTMLElement>({ rootMargin: '0px 0px -20% 0px' });
  const labelId = headingId(id);

  return (
    <section
      ref={ref}
      id={id}
      aria-labelledby={labelId}
      data-active={active ? 'true' : 'false'}
      className={clsx(
        'relative scroll-mt-24 pb-12 pl-9 sm:pb-16 sm:pl-14',
        printable ? 'print:p-0' : 'print:hidden',
      )}
    >
      <span
        aria-hidden="true"
        data-part="spine"
        className={clsx(
          'absolute bottom-0 left-[11px] top-3 w-0.5 overflow-hidden rounded-full print:hidden',
          last ? 'bg-linear-to-b from-gray-300 to-transparent dark:from-gray-700' : 'bg-gray-300 dark:bg-gray-700',
        )}
      >
        <span
          className={clsx(
            'absolute inset-0 origin-top motion-safe:transition-transform motion-safe:duration-1000 motion-safe:ease-out',
            last
              ? 'bg-linear-to-b from-accent-500 to-transparent dark:from-accent-400'
              : 'bg-accent-500 dark:bg-accent-400',
            active ? 'scale-y-100' : 'motion-safe:scale-y-0',
          )}
        />
      </span>

      <span aria-hidden="true" data-part="node" className="absolute left-0 top-0 size-6 print:hidden">
        <span
          className={clsx(
            'absolute inset-0 rounded-full bg-accent-400 opacity-0',
            active && 'motion-safe:animate-ping motion-safe:opacity-60',
          )}
          style={HALO_ONCE}
        />
        <span className="relative grid size-6 place-items-center rounded-full border-2 border-accent-600 bg-gray-100 dark:border-accent-400 dark:bg-gray-900">
          <span
            className={clsx(
              'size-2.5 rounded-full bg-accent-600 dark:bg-accent-300 motion-safe:transition-transform motion-safe:delay-150 motion-safe:duration-300',
              active ? 'scale-100' : 'motion-safe:scale-0',
            )}
          />
        </span>
      </span>

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6 print:hidden">
        <div
          className={clsx(
            'motion-safe:transition motion-safe:duration-500 motion-safe:ease-out',
            active ? 'opacity-100 translate-x-0' : 'motion-safe:opacity-0 motion-safe:-translate-x-3',
          )}
        >
          <span
            aria-hidden="true"
            className="block font-display text-xs font-semibold tracking-[0.3em] text-accent-700 sm:text-sm dark:text-accent-300"
          >
            {sectionNumber(index)}
          </span>
          <h2
            id={labelId}
            tabIndex={-1}
            className="mt-1 font-display text-2xl font-bold tracking-tight focus:outline-none sm:text-3xl lg:text-4xl"
          >
            {title}
          </h2>
          <span
            aria-hidden="true"
            className={clsx(
              'mt-3 block h-1 w-14 origin-left rounded-full bg-accent-500 dark:bg-accent-400 motion-safe:transition-transform motion-safe:delay-200 motion-safe:duration-700 motion-safe:ease-out',
              active ? 'scale-x-100' : 'motion-safe:scale-x-0',
            )}
          />
        </div>
        {action}
      </div>

      {children}
    </section>
  );
}
