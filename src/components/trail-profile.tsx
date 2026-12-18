import clsx from 'clsx';
import { drawIn } from '../lib/about';
import { useInView } from '../lib/use-in-view';

/** The trail up the gorge, trailhead on the left, climbing a ledge beside each cascade to the top on the right. */
const TRAIL = 'M4 56 L 34 54 L 40 44 L 70 42 L 76 32 L 106 30 L 112 20 L 142 18 L 148 10 L 196 8';

/** Each cascade pours from a ledge's lip into the pool below it. */
const CASCADES = [
  'M41 44 C 39 48, 38 51, 37 55',
  'M77 32 C 75 36, 74 39, 73 43',
  'M113 20 C 111 24, 110 27, 109 31',
  'M149 10 C 147 14, 146 16, 145 19',
];

/**
 * A small line drawing of the Buttermilk Falls gorge trail, shown under the
 * hiking photo on About. Decorative (`aria-hidden`, hidden in forced colours).
 * On first intersection the ground fades in as the trail draws in, then the
 * falls, then a dot at the top; all of it under `motion-safe:`, so under
 * reduced motion or without IntersectionObserver it is drawn at once. The falls
 * are `data-part="falls"`: `cascade` is the Konami burst's hook.
 */
export default function TrailProfile() {
  const [ref, drawn] = useInView<SVGSVGElement>();

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      data-part="trail-profile"
      viewBox="0 0 200 64"
      fill="none"
      className="mt-5 block h-auto w-52 max-w-full text-gray-500 forced-colors:hidden dark:text-gray-400"
    >
      <path
        d={`${TRAIL} L 196 64 L 4 64 Z`}
        data-part="trail-ground"
        className={clsx(
          'fill-accent-50 dark:fill-gray-800 motion-safe:transition-opacity motion-safe:duration-1000 motion-safe:ease-out',
          drawn ? 'opacity-100' : 'motion-safe:opacity-0',
        )}
      />
      <path
        d={TRAIL}
        pathLength={1}
        stroke="currentColor"
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        data-part="trail"
        className={drawIn(drawn)}
      />
      {CASCADES.map((d, index) => (
        <path
          key={d}
          d={d}
          pathLength={1}
          strokeWidth={2}
          strokeLinecap="round"
          data-part="falls"
          className={clsx('stroke-accent-500 dark:stroke-accent-300', drawIn(drawn))}
          style={{ transitionDelay: `${400 + index * 150}ms` }}
        />
      ))}
      <circle
        cx={196}
        cy={8}
        r={4}
        data-part="trail-top"
        className={clsx(
          'fill-accent-600 dark:fill-accent-300 motion-safe:transition-opacity motion-safe:duration-500',
          drawn ? 'opacity-100' : 'motion-safe:opacity-0',
        )}
        style={{ transitionDelay: '1000ms' }}
      />
    </svg>
  );
}
