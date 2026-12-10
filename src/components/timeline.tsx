import clsx from 'clsx';
import { useInView } from '../lib/use-in-view';

/** The halo pings once when an entry is reached, then stays hidden (as on AboutSection's nodes). */
const PING_ONCE: React.CSSProperties = { animationIterationCount: 1, animationFillMode: 'forwards' };

type TimelineProps = {
  className?: string;
  children?: React.ReactNode;
};

/** An ordered list of `TimelineEntry`s hung on a teal rail. */
export function Timeline({ className, children }: TimelineProps) {
  return <ol className={clsx('relative', className)}>{children}</ol>;
}

type TimelineEntryProps = {
  /** The last entry: no rail runs on below its node. */
  last?: boolean;
  /** Lands on the entry; use it for the space before the next entry, which the rail spans. */
  className?: string;
  children?: React.ReactNode;
};

/**
 * One entry on a `Timeline`: a node beside the content and a stretch of rail
 * down to the next entry. The first time the entry scrolls into view its node
 * fills and pings once and its rail draws down, all `motion-safe:`; without
 * IntersectionObserver or under reduced motion it is drawn at once. Only the
 * decoration moves: the content is never hidden (a printed resume stays
 * complete), and the decoration does not print.
 */
export function TimelineEntry({ last = false, className, children }: TimelineEntryProps) {
  const [ref, reached] = useInView<HTMLLIElement>({ rootMargin: '0px 0px -15% 0px' });

  return (
    <li
      ref={ref}
      data-reached={reached ? 'true' : 'false'}
      className={clsx('relative pl-7 print:pl-0', className)}
    >
      {!last && (
        <span
          aria-hidden="true"
          data-part="rail"
          className="absolute bottom-0 left-[5px] top-5 w-0.5 overflow-hidden rounded-full bg-gray-300 dark:bg-gray-700 print:hidden"
        >
          <span
            className={clsx(
              'absolute inset-0 origin-top bg-accent-500 dark:bg-accent-400 motion-safe:transition-transform motion-safe:delay-150 motion-safe:duration-700 motion-safe:ease-out',
              reached ? 'scale-y-100' : 'motion-safe:scale-y-0',
            )}
          />
        </span>
      )}
      <span aria-hidden="true" data-part="node" className="absolute left-0 top-1.5 size-3 print:hidden">
        <span
          className={clsx(
            'absolute inset-0 rounded-full bg-accent-400 opacity-0',
            reached && 'motion-safe:animate-ping motion-safe:opacity-60',
          )}
          style={PING_ONCE}
        />
        <span
          className={clsx(
            'relative block size-3 rounded-full border-2 border-accent-600 dark:border-accent-400 forced-colors:border-[CanvasText] motion-safe:transition-colors motion-safe:duration-300',
            reached ? 'bg-accent-600 dark:bg-accent-400' : 'bg-transparent',
          )}
        />
      </span>
      {children}
    </li>
  );
}
