import clsx from 'clsx';
import HeroMotif from './hero-motif';
import { HERO_ENTER, heroStep, type HeroMotifName } from '../lib/page-hero';

type PageHeaderProps = {
  title: string;
  /** A short line set above the heading, in the accent colour. */
  kicker?: string;
  /**
   * The page's line-art motif, drawn beside the heading from `sm`. A header
   * with a motif is the page's hero: it is wider and rises in part by part.
   */
  motif?: HeroMotifName;
  children?: React.ReactNode;
}

const KICKER = 'font-display text-sm font-semibold uppercase tracking-widest text-accent-700 dark:text-accent-300';

export default function PageHeader({ title, kicker, motif, children }: PageHeaderProps) {
  const hero = motif !== undefined;
  // In a hero, each part enters a beat after the one before (motion-safe only).
  const enter = (step: number) => (hero ? heroStep(step) : undefined);

  const text = (
    <>
      {kicker && (
        <p className={clsx(KICKER, hero && HERO_ENTER)} style={enter(0)}>
          {kicker}
        </p>
      )}
      <h1
        className={clsx(
          'font-display text-3xl sm:text-4xl font-bold tracking-tight',
          kicker && 'mt-2',
          hero && `lg:text-5xl ${HERO_ENTER}`,
        )}
        style={enter(1)}
      >
        {title}
      </h1>
      {children && (
        <div
          className={clsx('mt-3 space-y-2 text-base sm:text-lg text-gray-600 dark:text-gray-300', hero && HERO_ENTER)}
          style={enter(2)}
        >
          {children}
        </div>
      )}
    </>
  );

  if (!motif) {
    return <header className="mb-8 sm:mb-10 max-w-prose">{text}</header>;
  }

  return (
    <header
      data-motif={motif}
      className="mb-8 sm:mb-12 grid items-center gap-6 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-10"
    >
      <div className="min-w-0 max-w-prose">{text}</div>
      <HeroMotif motif={motif} className="hidden sm:block h-auto w-full max-w-xs md:justify-self-end" />
    </header>
  );
}
