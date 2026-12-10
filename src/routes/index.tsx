import { Fragment } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router'
import Page from '../components/page';
import NeuralBackdrop from '../components/neural-backdrop';
import CaseStudyCard from '../components/case-study';
import CategoryCard from '../components/category-card';
import SectionDivider from '../components/section-divider';
import { caseStudies } from '../data/case-studies';
import { LINKS } from '../data/links';
import type { ProjectCategory } from '../data/projects';
import { currentRoles } from '../data/resume';
import { externalLink } from '../lib/external-link';
import { HERO_ENTER, heroEnterAfter } from '../lib/page-hero';
// The only photograph of the owner in the repo. Swapping in a headshot is a one-import change.
import portrait from '../assets/images/butter_tasty.webp';
import storyboard from '../assets/images/portfolio/storyboard.webp';
import c1c0_collage from '../assets/images/portfolio/c1c0_collage.webp';
import bluestamp_collage from '../assets/images/portfolio/bluestamp_collage.webp';

const CATEGORY_ENTRIES: { category: ProjectCategory; image: string }[] = [
  { category: 'software', image: storyboard },
  { category: 'robotics', image: c1c0_collage },
  { category: 'academics', image: bluestamp_collage },
];

const sectionHeading = 'font-display text-xl sm:text-2xl lg:text-3xl font-bold mb-4 sm:mb-6';
const button =
  'inline-flex items-center justify-center rounded-lg px-6 py-3 text-base font-semibold no-underline transition-colors';

// Hero entrance: the name rises in word by word, then the photo, the pitch,
// the buttons and the links, each a beat after the one before. Only under
// motion-safe: with reduced motion everything is simply there. The other
// pages' headers use the same entrance (src/lib/page-hero.ts).
const ENTER = HERO_ENTER;
const NAME_WORDS = ['Christopher', 'De', 'Jesus'];
const WORD_STAGGER_MS = 90;
const enterAfter = heroEnterAfter;

/** "Tagup", "Tagup and Saga Healthcare Co", "A, B and C" */
function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const App = () => {
  const employers = currentRoles().map((role) => role.company);

  return (
    <Page>
      <section
        aria-labelledby="hero-title"
        className="relative isolate grid items-center gap-8 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:gap-12"
      >
        {/* Behind the hero, out to the page padding; kept faint under the text (at most half strength) so a firing neuron never sits bright behind a glyph. */}
        <NeuralBackdrop className="absolute -inset-x-4 -inset-y-6 -z-10 sm:-inset-x-6 lg:-inset-x-8 [mask-image:linear-gradient(to_bottom,rgb(0_0_0/0.35),rgb(0_0_0/0.5)_45%,black_70%)] md:[mask-image:linear-gradient(to_right,rgb(0_0_0/0.35),rgb(0_0_0/0.5)_55%,black_70%)]" />
        <div className="min-w-0">
          <h1 id="hero-title" className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight">
            {NAME_WORDS.map((word, index) => (
              <Fragment key={word}>
                {index > 0 && ' '}
                <span className={`inline-block ${ENTER}`} style={enterAfter(index * WORD_STAGGER_MS)}>
                  {word}
                </span>
              </Fragment>
            ))}
          </h1>
          <p
            className={`mt-4 max-w-prose text-lg sm:text-xl leading-relaxed text-gray-700 dark:text-gray-200 ${ENTER}`}
            style={enterAfter(300)}
          >
            Software engineer at the intersection of cognition and computation.
          </p>
          {employers.length > 0 && (
            <p className={`mt-2 text-sm sm:text-base text-gray-600 dark:text-gray-400 ${ENTER}`} style={enterAfter(380)}>
              Currently at {joinNames(employers)}
            </p>
          )}
          <div className={`mt-6 flex flex-wrap gap-3 ${ENTER}`} style={enterAfter(460)}>
            <Link
              to="/software"
              className={`${button} bg-accent-700 text-white shadow-md hover:bg-accent-800 hover:text-white dark:text-white dark:hover:bg-accent-600 dark:hover:text-white`}
            >
              Projects
            </Link>
            <Link
              to="/contact"
              className={`${button} border border-accent-700 text-accent-800 hover:bg-accent-50 dark:border-accent-300 dark:text-accent-200 dark:hover:bg-gray-800`}
            >
              Contact
            </Link>
          </div>
          <p className={`mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium ${ENTER}`} style={enterAfter(540)}>
            <a href={LINKS.github} {...externalLink}>GitHub</a>
            <a href={LINKS.linkedin} {...externalLink}>LinkedIn</a>
            <Link to="/about">Resume</Link>
          </p>
        </div>
        <img
          src={portrait}
          alt="Christopher De Jesus hiking at Buttermilk Falls"
          width={800}
          height={800}
          loading="eager"
          decoding="async"
          className={`aspect-[4/5] h-auto w-full max-w-xs justify-self-start rounded-2xl object-cover object-[85%_50%] shadow-lg md:max-w-none md:justify-self-end ${ENTER}`}
          style={enterAfter(150)}
        />
      </section>

      <SectionDivider />

      <section aria-labelledby="featured-title">
        <h2 id="featured-title" className={sectionHeading}>Featured projects</h2>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {caseStudies.map((study) => (
            <li key={study.id} className="grid min-w-0">
              <CaseStudyCard study={study} variant="compact" />
            </li>
          ))}
        </ul>
      </section>

      <SectionDivider />

      <section aria-labelledby="areas-title">
        <h2 id="areas-title" className={sectionHeading}>Browse by area</h2>
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_ENTRIES.map(({ category, image }) => (
            <li key={category} className="grid min-w-0">
              <CategoryCard category={category} image={image} />
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
};


export const Route = createFileRoute('/')({
  component: App,

})
