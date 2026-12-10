import clsx from 'clsx';
import { ABOUT_SECTIONS, drawIn, goToSection, sectionNumber } from '../lib/about';
import { HERO_ENTER, heroStep } from '../lib/page-hero';
import { useInView } from '../lib/use-in-view';

type AboutHeaderProps = {
  /** Places the story passes through, in order, shown above the heading. */
  places: string[];
  /** The introduction, set as the header's lead. */
  children?: React.ReactNode;
};

/** Dendrites, axon and axon terminals of the emblem, drawn in this order. */
const NEURITES = [
  'M68 62 C 56 50, 46 42, 28 36',
  'M50 46 C 46 36, 44 30, 42 20',
  'M92 62 C 104 48, 116 40, 134 32',
  'M114 42 C 118 32, 120 26, 124 16',
  'M66 74 C 50 76, 36 84, 18 82',
  'M94 74 C 110 78, 124 86, 142 84',
  'M80 86 C 76 104, 86 118, 80 134',
  'M80 134 C 74 140, 70 144, 64 150',
  'M80 134 C 80 140, 80 146, 80 152',
  'M80 134 C 86 140, 90 144, 96 150',
];

/** Where the neurites end; each gets a small synapse dot. */
const TIPS: [number, number][] = [
  [28, 36], [42, 20], [134, 32], [124, 16], [18, 82], [142, 84], [64, 150], [80, 152], [96, 150],
];

function NeuronEmblem({ drawn }: { drawn: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 160 160"
      fill="none"
      className="group hidden size-28 shrink-0 text-accent-600 sm:block lg:size-36 dark:text-accent-400"
    >
      {NEURITES.map((d, index) => (
        <path
          key={d}
          d={d}
          pathLength={1}
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          className={drawIn(drawn)}
          style={{ transitionDelay: `${index * 70}ms` }}
        />
      ))}
      {TIPS.map(([cx, cy], index) => (
        <circle
          key={`${cx}-${cy}`}
          cx={cx}
          cy={cy}
          r={4}
          className={clsx(
            'fill-accent-500 dark:fill-accent-300 motion-safe:transition-opacity motion-safe:duration-500',
            drawn ? 'opacity-100' : 'motion-safe:opacity-0',
          )}
          style={{ transitionDelay: `${700 + index * 60}ms` }}
        />
      ))}
      <circle
        cx={80}
        cy={70}
        r={16}
        stroke="currentColor"
        strokeWidth={3}
        className="origin-center fill-accent-100 [transform-box:fill-box] motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-110 dark:fill-accent-900"
      />
      <circle cx={80} cy={70} r={6} className="fill-accent-600 dark:fill-accent-300" />
    </svg>
  );
}

/**
 * The About page's opening: the places of the story, a large display heading
 * with a hand-drawn underline, a neuron emblem, the introduction, and buttons
 * that jump to each numbered section. Hidden when printing.
 */
export default function AboutHeader({ places, children }: AboutHeaderProps) {
  const [ref, drawn] = useInView<HTMLElement>();

  return (
    <header ref={ref} className="mb-12 sm:mb-16 print:hidden">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0 max-w-prose">
          <ol
            aria-label="Where I have been"
            className={`flex flex-wrap items-center gap-x-2 gap-y-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-accent-700 sm:text-sm dark:text-accent-300 ${HERO_ENTER}`}
            style={heroStep(0)}
          >
            {places.map((place, index) => (
              <li key={place} className="flex items-center gap-2">
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'block h-px w-5 origin-left bg-accent-500 sm:w-8 dark:bg-accent-400 motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-out',
                      drawn ? 'scale-x-100' : 'motion-safe:scale-x-0',
                    )}
                    style={{ transitionDelay: `${index * 200}ms` }}
                  />
                )}
                {place}
              </li>
            ))}
          </ol>
          <h1
            className={`mt-3 font-display text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl ${HERO_ENTER}`}
            style={heroStep(1)}
          >
            About <span className="text-accent-700 dark:text-accent-300">Me</span>
          </h1>
          <svg
            aria-hidden="true"
            viewBox="0 0 220 16"
            fill="none"
            className="mt-2 h-3 w-40 text-accent-500 sm:w-56 dark:text-accent-400"
          >
            <path
              d="M2 10 C 30 2, 52 2, 74 9 S 118 16, 140 8 S 186 1, 218 7"
              pathLength={1}
              stroke="currentColor"
              strokeWidth={3}
              strokeLinecap="round"
              className={drawIn(drawn)}
              style={{ transitionDelay: '150ms' }}
            />
          </svg>
        </div>
        <NeuronEmblem drawn={drawn} />
      </div>

      {children && (
        <div
          className={`mt-6 max-w-prose space-y-3 text-base leading-relaxed text-gray-700 sm:mt-8 sm:space-y-4 sm:text-lg dark:text-gray-300 ${HERO_ENTER}`}
          style={heroStep(2)}
        >
          {children}
        </div>
      )}

      <nav aria-label="On this page" className={`mt-8 sm:mt-10 ${HERO_ENTER}`} style={heroStep(3)}>
        <ul className="flex flex-wrap gap-2">
          {ABOUT_SECTIONS.map((section, index) => (
            <li key={section.id}>
              <button
                type="button"
                onClick={() => goToSection(section.id)}
                className="inline-flex items-baseline gap-2 rounded-full border border-gray-300 bg-white px-3 py-1 text-sm font-medium text-gray-700 shadow-sm hover:border-accent-500 hover:text-accent-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-accent-400 dark:hover:text-accent-200 motion-safe:transition motion-safe:hover:-translate-y-0.5"
              >
                <span aria-hidden="true" className="font-display text-xs font-semibold text-accent-700 dark:text-accent-300">
                  {sectionNumber(index)}
                </span>
                {section.title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
