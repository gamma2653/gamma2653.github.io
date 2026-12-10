import clsx from 'clsx';
import Reveal from './reveal';
import { settleCardSpotlight, spotlightAtFocus, spotlightAtPointer } from '../lib/card-spotlight';

type CardProps = {
  as?: 'div' | 'article' | 'section' | 'li';
  interactive?: boolean;
  reveal?: boolean;
  /**
   * A soft teal light that follows the pointer, or sits on whatever has
   * keyboard focus inside, and a slight tilt toward it. When they show is
   * decided in `src/styles.css` (`.card-spotlight`): the light never under
   * reduced motion, in print or in forced-colors mode; the tilt only when
   * motion is allowed, and never in print.
   */
  spotlight?: boolean;
  className?: string;
  children?: React.ReactNode;
}

/**
 * React bubbles events through portals (the screenshot `ImageModal` inside
 * `ProjectCard`), so only events from what is really inside the card count.
 */
function fromInside(event: React.SyntheticEvent<HTMLElement>): boolean {
  return event.target instanceof Node && event.currentTarget.contains(event.target);
}

function followPointer(event: React.PointerEvent<HTMLElement>) {
  if (!fromInside(event)) return;
  spotlightAtPointer(event.currentTarget, event.pointerType, event.clientX, event.clientY);
}

function followFocus(event: React.FocusEvent<HTMLElement>) {
  if (!fromInside(event)) return;
  spotlightAtFocus(event.currentTarget, event.target);
}

function settleOnLeave(event: React.PointerEvent<HTMLElement>) {
  settleCardSpotlight(event.currentTarget);
}

function settleOnBlur(event: React.FocusEvent<HTMLElement>) {
  if (!fromInside(event)) return;
  // Focus moving to another element of the same card is handled by followFocus.
  const next = event.relatedTarget;
  if (next instanceof Node && event.currentTarget.contains(next)) return;
  settleCardSpotlight(event.currentTarget);
}

/**
 * Bordered surface used for grouped content.
 *
 * `className` always lands on the surface. With `reveal` (the default) the
 * surface is wrapped in a `Reveal` that takes the `as` tag, so the scroll-in
 * transition and the hover lift never compete for the same element. With
 * `spotlight` the light layer and its handlers are on the surface too.
 */
export default function Card({
  as: Tag = 'div',
  interactive = false,
  reveal = true,
  spotlight = false,
  className,
  children,
}: CardProps) {
  const surface = clsx(
    'rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 sm:p-6 shadow-sm',
    // Lifts on hover and while something inside has keyboard focus, and settles
    // back when pressed. Only the movement is motion-safe.
    interactive &&
      'motion-safe:transition motion-safe:duration-200 motion-safe:hover:-translate-y-1 hover:shadow-lg hover:shadow-accent-900/10 hover:border-accent-400 motion-safe:active:translate-y-0 active:shadow-md has-focus-visible:border-accent-400 has-focus-visible:shadow-lg motion-safe:has-focus-visible:-translate-y-1',
    // The tilt eases in and out; the light layer below sits behind the content.
    spotlight && 'card-tilt relative isolate motion-safe:transition motion-safe:duration-200',
    className,
  );
  const follow = spotlight
    ? { onPointerMove: followPointer, onPointerLeave: settleOnLeave, onFocus: followFocus, onBlur: settleOnBlur }
    : undefined;
  const content = spotlight ? (
    <>
      <span aria-hidden="true" data-part="card-spotlight" className="card-spotlight" />
      {children}
    </>
  ) : (
    children
  );

  if (!reveal) {
    return (
      <Tag className={surface} {...follow}>
        {content}
      </Tag>
    );
  }

  return (
    <Reveal as={Tag}>
      <div className={clsx('h-full', surface)} {...follow}>
        {content}
      </div>
    </Reveal>
  );
}
