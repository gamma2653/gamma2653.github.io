# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a personal portfolio website for Christopher De Jesus, built as a static site deployed to GitHub Pages. The site showcases software, robotics, and academic projects with a focus on computational psychology and AI.

## Build System & Development

### Commands

- `npm run dev` - Start Rsbuild dev server with hot reload
- `npm run build` - Build for production (outputs to `dist/`)
- `npm run preview` - Preview production build locally
- `npm run lint` - Run ESLint
- `npm run typecheck` - Type-check `src/` and `e2e/` with `tsc`
- `npm run format` - Format code with Prettier
- `npm run test` - Run tests with Rstest
- `npm run test:watch` - Run tests in watch mode
- `npm run test:e2e` - Run the Playwright end-to-end tests against the production build (run `npm run build` first; `npx playwright install` once to get the browsers)
- `npm run test:lighthouse` - Run Lighthouse CI against `dist/` (needs Chrome; thresholds in `lighthouserc.json`)
- `npm run check:dist` - Check the built `dist/` for broken references, missing meta tags and size budgets
- `npm run deploy` - Deploy to GitHub Pages (runs build first)

### Build Configuration

- **Bundler**: Rsbuild (modern bundler built on Rspack, not Vite)
- **Entry point**: `src/main.tsx`
- **Config file**: `rsbuild.config.ts`
- **Test config**: `rstest.config.ts` (Rstest, not Vitest)

## Architecture

### Routing

Uses **TanStack Router** with file-based routing:

- Routes are defined in `src/routes/` directory
- TanStack Router plugin auto-generates route tree at `src/routeTree.gen.ts`
- **Hash history** is used (created by `createAppRouter()` in `src/router.tsx`, mounted in `src/main.tsx`), so URLs look like `https://gamma2653.github.io/#/about` and deep links, refresh and Back/Forward all work on GitHub Pages
- Root route at `src/routes/__root.tsx` contains the layout with Navbar and the default document title
- Per-route titles are set with the route's `head` option and `pageTitle()` from `src/lib/site.ts`
- Site-wide description and Open Graph/Twitter tags are static in the `html` section of `rsbuild.config.ts` (values from `SITE` in `src/lib/site.ts`), because URL fragments are never sent to crawlers; the share image is `public/og-image.png`
- Route files export a `Route` constant created via `createFileRoute()`

Key routes:
- `/` - Home page: hero (name, pitch, photo, Projects/Contact buttons) over a `NeuralBackdrop` with a staggered entrance, featured case studies, and category entry points
- `/about` - About page: an `AboutHeader` (places, heading, neuron emblem, introduction, "On this page" jump buttons), then numbered `AboutSection`s on a spine (listed in `ABOUT_SECTIONS` in `src/lib/about.ts`; Beyond Code holds the `D20Roller`, the `SoundPad` and the `TrailProfile` under the hiking photo): narrative sections (hidden in print) around a printable resume region (`<section id="resume">`) laid out like the owner's resume document (Experience, Projects, Education, Skills & Frameworks) and sized to print on one Letter page
- `/software`, `/robotics`, `/academics` - Project category pages; Software and Robotics separate their sections with `SectionDivider`, Academics lays its projects out on a `Timeline`. Each opens with a hero `PageHeader` (a kicker, the heading and lead rising in, and its own `HeroMotif`: circuit traces for Software, meshing gears and a servo for Robotics, a spike raster for Academics). Robotics ends with a `RobotArm` workbench after its projects
- `/contact` - Contact page: a header with a decorative synapse ("you" to "me"; transmitter crosses the cleft three times, motion-safe) and a "Send a spike" button under it (each press runs a spike down the axon and releases the transmitter once more, motion-safe one-offs remounted by key; a `role=status` line counts the spikes, so it answers under reduced motion too, on a row of its own that is reserved while empty, so a press never moves the button; shown with the synapse from `sm`), which rise in with the shared header entrance, numbered channel cards (contact form, LinkedIn, GitHub) whose node fills and pings on hover or focus, and a closing line to the projects
- Any other address - the root route's `notFoundComponent` (`src/components/not-found.tsx`) renders inside the layout; it keeps the site title and is tested as `/no-such-page` in `e2e/pages.ts` and `lighthouserc.json`
- SpikeServe (an interactive page where a visitor builds a spiking neural network and sees what it does) is **taken down for now**: it has no route and no link. Its components, client and tests are kept. See *SpikeServe page* below for how to bring it back

### Component Structure

**Layout Components** (in `src/components/`):
- `page.tsx` - Main page wrapper: `max-w-5xl` container, page-in transition, and the in-flow `SiteFooter`
- `site-footer.tsx` - `SiteFooter`: copyright with the computed year, a neuron to play with (below), an optional "Spike sound" toggle and "Back to top" (`backToTop()` scrolls up, smoothly unless reduced motion, and focuses `<main>` without touching the hash route). A "Press ? for keyboard shortcuts" button under the copyright opens the shortcut list through `openShortcuts()` in `src/lib/shortcuts.ts` (a window event, so the footer needs no router). `backToTop()` is in `src/lib/footer.ts`. It has no internal `Link`, because `Page` is tested without a router
  - The neuron is a leaky integrate-and-fire cell, pure and tested in `src/lib/footer-neuron.ts` (time is a timestamp passed in; `SiteFooter` takes `now` for tests). Each press of "Stimulate the neuron" adds `KICK` of charge that leaks away, so only about two presses a second or more reach threshold. A spike runs down the `aria-hidden` axon under `motion-safe:`, lights its terminal and is counted in the `role=status` line (`spikeNote()`; a sub-threshold or refractory press shows `pressNote()` until the cell settles). Presses are ignored for `REFRACTORY_MS` after a spike (`data-state` on the button: `resting`, `charged`, `refractory`). Every spike strengthens the axon, which is drawn thicker and conducts faster (`axonWidth()`, `travelMs()`), and the strength fades when it is left alone. The line under the status names the rhythm of the presses (`rhythmNote()`: Hz and delta to gamma), else a hint. A small membrane trace (`data-part="trace"`, written straight to the path, never through React state) is shown only under `motion-safe:`
  - Each spike is announced with `sendSpike()` (the cancelable window event `FOOTER_SPIKE_EVENT`); `NeuralBackdrop` takes it and shows a volley, and the footer then says the spikes reach the network
  - "Spike sound" (`src/lib/spike-sound.ts`) is off until pressed, synthesises one click per spike with Web Audio, makes no request, and is not rendered where the browser has no `AudioContext`
  - "Focus on the network" opens `NetworkFocus` (`network-focus.tsx`), a full-viewport modal dialog that sweeps up from the bottom over the page (a `clip-path` transition, `motion-safe:`; "Show the page" or Escape sweeps it back; a close asked for during the sweep in waits until it has ended, because interrupting Headless UI's enter transition can leave the view stuck in Firefox) and holds only a quiet network (`<NeuralBackdrop quiet />`) and the neuron's controls. The controls are the same JSX and the same neuron, rendered in the view instead of the footer while it is up (`docked` turns true again only after the sweep out), so the spike count carries over. The view's texts (`FOCUS_NOTE`, `FOCUS_INTRO`, `FOCUS_STILL_INTRO`) are in `src/lib/footer-neuron.ts`
  - Nothing in the footer runs until the first press, and its loop stops once the cell is at rest, the rhythm has lapsed and the axon has faded
- `skip-link.tsx` - `SkipLink`, the first tab stop on every page (rendered in `__root.tsx`); focuses `Page`'s `<main id="main-content">` without changing the hash route
- `new-tab-hint.tsx` - `NewTabHint`, a hidden "Opens in a new tab" text rendered once in `__root.tsx`; links spread `externalLink` from `src/lib/external-link.ts` (target, rel and `aria-describedby` pointing at it), so screen readers announce it without changing link names. Use `externalLink` for every external link
- `nav.tsx` - Navigation bar with dropdown menu, dark mode image switching, and project categories. The current page's bar link shows a teal active bar (`.nav-active-bar` in `src/styles.css`: only the active one is displayed and carries `view-transition-name: nav-active`, so it glides to the new link inside the route's View Transition). `ScrollProgress` sits along its bottom edge. Both the mobile menu (Disclosure) and the Projects popover close on any route change, not only from their own links (the brand link, a `g` shortcut, Back/Forward): `CloseOnRouteChange`, mounted only while a menu is open, calls that menu's `close()` render prop when the pathname moves, because Headless UI's Disclosure never closes by itself
- `scroll-progress.tsx` - `ScrollProgress`, a 2px teal reading-progress bar on the nav's bottom edge (`scrollProgress()` in `src/lib/motion.ts`); updated at most once per frame by writing `transform` inline (never add `scale-x-*` classes to it), hidden on pages too short to scroll (`data-state="idle"`), `aria-hidden` and not printed; only its easing is `motion-safe:`
- `section-divider.tsx` - `SectionDivider`, the shared break between page sections (Home, Software, Robotics, About between its header and the numbered sections, Contact between the channels and the closing line, and the top of `EarlierWork`): a trace with one action potential whose spike draws in (`animate-trace-draw`) and whose halves run out to the sides on first intersection, motion-safe; `aria-hidden`, not printed. It brings its own vertical margin
- `timeline.tsx` - `Timeline` (an `ol`) and `TimelineEntry` (an `li`): entries on a teal rail whose node fills and pings once and whose rail draws down when the entry is reached (`data-reached`), motion-safe. Only the decoration moves, so content never prints invisible; the rail and nodes are `print:hidden`. Used by `ExperienceList` and `/academics`
- `collage.tsx` - Image collage component for project showcases; the enlarged view (`ImageModal`) steps through its images with Previous/Next and the arrow keys. `label` says what the images show: each image is named `<label> <n>` and its button `View <label> <n>` (`CaseStudyCard` passes `<title> screenshot`, matching `ProjectCard`)
- `container.tsx` - General container component
- `image.tsx` - Image wrapper utilities
- `image-modal.tsx` - `ImageModal` shows one enlarged image in a dialog; optional `onPrevious`/`onNext` add Previous/Next image buttons and the Left/Right arrow keys. The dialog is named by `imageAlt`, and its `role=dialog` root is `fixed inset-0 z-50` so it has a box (as in `KeyboardShortcuts`). The arrow keys are handled on the `Dialog` root itself, because Headless UI focuses the dialog element on open (a handler on an inner element never sees them). The close button sits on the image's top-right corner, first in the panel, and the image is capped at `calc(100dvh - 2rem)`, so every button stays on screen on short viewports (a phone held sideways); never move the close button back above the panel
- `card.tsx` - `Card` surface (`as`, `interactive` hover lift, `reveal` on by default, opt-in `spotlight`); with `reveal` the `as` tag is a `Reveal` wrapper around the surface. `spotlight` (on for `ProjectCard` and the full `CaseStudyCard`) adds an `aria-hidden` light layer and writes the pointer's, or the visibly focused element's, position into `--card-spot-x/y` and `--card-tilt-x/y` (helpers in `src/lib/card-spotlight.ts`; touch, and events that bubble up from a portal such as the screenshot dialog, are ignored), and settles them when the pointer leaves or focus moves out (`settleCardSpotlight`: back to what still has visible focus inside, else cleared); the `.card-spotlight` block at the end of `src/styles.css` decides when the light and the tilt show
- `reveal.tsx` - `Reveal` fades/slides content in once on first intersection (uses `src/lib/use-in-view.ts`); shows content immediately without IntersectionObserver or under reduced motion
- `page-header.tsx` - `PageHeader` renders the page `h1` plus an optional `kicker` line and lead paragraph block. With a `motif` it is the page's hero: a two-column header (like Contact's) whose kicker, heading and lead rise in one beat apart (`HERO_ENTER`/`heroStep` from `src/lib/page-hero.ts`) beside a `HeroMotif` shown from `sm`. Without one it renders plainly (not-found, SpikeServe)
- `hero-motif.tsx` - `HeroMotif`, the line-art beside a project page's heading: `circuit` (traces from a `</>` chip, pads light up), `gears` (two meshing gears turn once, a servo horn sweeps once) and `raster` (a membrane trace fires while spike ticks fill in left to right, the column under the spike firing in every row). Geometry and data are pure in `src/lib/page-hero.ts` (tested in `tests/lib/page-hero.test.ts`; the gears' turns must stay in the inverse ratio of their teeth). Strokes draw in on first intersection through `drawIn`, everything moving is `motion-safe:`, and under reduced motion or without IntersectionObserver it is drawn at once. `aria-hidden`, click-through, and hidden in print and forced-colors mode by the `.hero-motif` hook in `src/page-hero.css`
- `robot-arm.tsx` - `RobotArm`, the Robotics workbench: a line-art arm (shoulder, elbow, a wrist that keeps the gripper pointing down) the visitor drives to pick up a part and drop it in a tray, counted in a `role=status` line. Geometry and rules are pure in `src/lib/robot-arm.ts`, tested in `tests/lib/robot-arm.test.ts`: `reach()` is the inverse kinematics (elbow up; shoulder kept in (-270, 90] so moves swing over the top), and targets out of reach stretch the arm and say so. A click or tap aims and picks up or drops on arrival; a mouse or pen held down drags the arm, and one pressed on the part picks it up, so the part can be dragged to the tray (letting go is a click there; the drawing's shapes take no pointer events so that it always is one). A point asked for while the arm is on its way to the part waits until the part is gripped (`nextRef`). A finger drag is left to scroll the page (never set `touch-action` on it). The focusable `role=application` takes the arrow keys (Shift for longer steps) and Space/Enter, and stops their propagation so the Konami watcher and `g` shortcuts never see them; the arrow and Grip buttons sit outside it. A click swings the arm there in one eased move (`blendPose()`); drags, keys and the arrow buttons have it follow (`followPose()`), because easing again at every event would hold it still. Both keep the fingers above the table. A grip asked for during a move waits for the arm to arrive, and a part let go over the tray falls into the pile (`animate-part-drop`). Moves run on `requestAnimationFrame` only until they arrive, are instant under reduced motion, and `data-state`/`data-tip`/`data-holding` on the drawing say where it is. Usable in forced colours, `print:hidden`
- `tag.tsx` - `Tag` small rounded accent chip used for technology labels
- `project-card.tsx` - `ProjectCard` renders one `Project` as an interactive `Card` (thumbnail, or its generated `ProjectArt` when it has no images; screenshot strip opening `ImageModal`, which steps through the screenshots with Previous/Next, tags, repository and other links)
- `category-card.tsx` - `CategoryCard` is a `Link` to a category page wrapping an interactive `Card` (image, label, project count); used on the home page
- `case-study.tsx` - `CaseStudyCard` renders a `CaseStudy` either `full` (problem / what I built / outcome, on category pages) or `compact` (thumbnail, or `ProjectArt` without images, summary and a link to the category page, on the home page)
- `earlier-work.tsx` - `EarlierWork` compact row of projects with `tier: 'earlier'`, each marked with a small `ProjectArt` glyph
- `experience-list.tsx` - `ExperienceList` renders resume roles on About as title lines (title, company, location, dates opposite) with bullets, hung on a `Timeline` on screen
- `resume-projects.tsx` - `ResumeProjects` renders the resume's Projects section the same way
- `emphasis.tsx` - `Emphasis` renders resume text, turning `**phrase**` into bold
- `skill-groups.tsx` - `SkillGroups` renders the resume's skills as one line per group
- `print-resume-button.tsx` - `PrintResumeButton` calls `window.print()` to print/save the About resume region
- `about-header.tsx` - `AboutHeader` opens the About page: an ordered list of places, the `h1` with a hand-drawn underline, a decorative neuron emblem (strokes draw in through `drawIn` from `src/lib/about.ts`), the introduction as its lead, and an "On this page" row of buttons that call `goToSection` (scrolls, then focuses the section heading; never a `#id` link, because the hash holds the route). Places, heading, lead and the jump row rise in with the shared header entrance. Hidden in print
- `about-section.tsx` - `AboutSection` is one numbered About section: a region named by its `h2` (`tabIndex={-1}`, number `aria-hidden` outside the heading) on a vertical spine. On first intersection its node pings once, its spine segment fills and its heading slides in, all `motion-safe:`. `printable` keeps it in print (the resume); otherwise it is `print:hidden`. Spread `aboutSection(id)` into it
- `d20-roller.tsx` - `D20Roller` rolls a d20 (`rollD20`/`describeRoll` in `src/lib/about.ts`): the die turns once per roll under `motion-safe:` and the result is announced in a `role="status"` line (as a new node each roll, so a repeated result is announced again); takes `random` for tests. The die's face is the exported `D20Die`, also used by the d20 secret in `SpikeEgg`
- `sound-pad.tsx` - `SoundPad`, six notes of a C major pentatonic to play under Beyond Code (`PAD_NOTES` and the rest in `src/lib/sound-pad.ts`). Each note is synthesised with Web Audio (`pluckWaveform`, no file, no request). Nothing sounds until a key is pressed: the audio context is made inside that first click and closed on unmount. It is not rendered where the browser has no `AudioContext`, and if the browser refuses one the status says the pad stays silent (`SILENT_NOTE`). It is a `role=toolbar` named "Sound pad" with one tab stop: Left/Right (wrapping), Home and End move along it and play nothing; with Ctrl, Alt or Meta they are left to the browser (Alt+Left is Back). Each press is announced in a `role=status` line as a new node (`describePhrase`: the note, or a cheer for a run up or down the whole scale). The key played rings (`animate-pad-ring`, `hidden motion-safe:block`), and the last `PHRASE_LENGTH` notes are drawn on an `aria-hidden` staff (`animate-note-in`, motion-safe). It reuses `audioContextConstructor` from `src/lib/spike-sound.ts`
- `trail-profile.tsx` - `TrailProfile`, a decorative line drawing of the Buttermilk Falls gorge trail under About's hiking photo: on first intersection the ground fades in while the trail draws in through `drawIn`, then its falls (`data-part="falls"`; `cascade` is the Konami burst's hook), then a dot marks the top. Drawn at once under reduced motion or without IntersectionObserver; `aria-hidden` and hidden in forced-colors mode
- `project-grid.tsx` - `ProjectGrid` lays `ProjectCard`s out in a responsive grid (1 column, 2 from `sm`, 3 from `lg`)
- `neural-backdrop.tsx` - `NeuralBackdrop`, the canvas of spiking neurons behind the home hero. The simulation is pure and seeded in `src/lib/neural-field.ts` (leaky integrate-and-fire neurons, capped at `MAX_NODES`; tested in `tests/lib/neural-field.test.ts`); the component only draws it. It animates with `requestAnimationFrame` only while on screen, the tab is visible and motion is allowed, and draws one deterministic still frame under reduced motion; `data-state` on the canvas says which (`running`, `paused`, `still`, `off`). It reacts to the pointer, taps and scrolling, and to the footer neuron's spikes (`FOOTER_SPIKE_EVENT`: `volley()` fires a few of its lowest neurons; volleys sent while it is paused wait, at most 5, and play one at a time when it runs again; none under reduced motion; `data-volleys` counts those shown). It is `aria-hidden` and `pointer-events: none`, is hidden when printing and in forced-colors mode, sizes itself for `devicePixelRatio` (at most 2, and again when the ratio changes, e.g. on another screen) and takes its ink from its own accent classes (`text-*` for connections, `stroke-*` for spikes), redrawing on a theme switch. Tune its liveliness with the constants at the top of `neural-field.ts`
  - With `quiet` (only the footer's focused view; the hero's backdrop is never quiet) the field makes no activity of its own: no random kicks, no opening spike, no pointer or scroll input, and a rest frame under reduced motion. Only the visitor's spikes run: a volley from the footer neuron, or a tap anywhere but on a control. Each starts a numbered wave (`Field.waves`), a neuron fires at most once per wave, and spikes travel faster and deliver more (`QUIET_SPIKE_SPEED`, `QUIET_GAIN`), so a wave crosses the whole field in a few seconds and then ends instead of echoing round loops. It is drawn bolder, and `data-active` on the canvas says whether anything is firing or travelling
- `project-art.tsx` - `ProjectArt` draws a project's generated art as inline SVG (`thumbnail` 16:9 slot or small `glyph`, which leaves out the shapes the generator marks `texture` (the raster's threshold line, the circuit's background traces with their pads) and draws the faint fills it keeps at the soft tone), always `aria-hidden`. The pure generator `projectArt(seed, category)` in `src/lib/project-art.ts` is deterministic in the seed (use the project id) and has one family per category: spike raster (academics), circuit traces and a robot arm (robotics), code outline and dependency graph (software), capped at `MAX_SHAPES` elements. Everything is `currentColor` with accent/gray classes; outlined shapes use `forced-colors:fill-[Canvas]`; the hover pulse and zoom are `motion-safe:group-hover:` and need a `group` ancestor
- `theme-toggle.tsx` - `ThemeToggle`: one inline SVG that morphs between moon (light theme) and sun (dark theme), `data-icon` says which; where View Transitions exist and motion is allowed, the new theme is revealed as a circle growing from the button (helpers in `src/lib/motion.ts`)
- `not-found.tsx` - `NotFound`, the 404 page: the requested address, a membrane trace that never reaches threshold (`role="img"`, drawn with `animate-trace-draw`) and links to every page
- `spike-egg.tsx` - `SpikeEgg`, the easter eggs rendered in `__root.tsx`: a secret typed outside a field or dialog shows a toast in an always-present `role="status"` region (Dismiss, Escape or 6 s close it). `spike` fires an action potential; the Konami code (`KONAMI_CODE`) sets off a cascade, a decorative teal burst over the page that is `hidden motion-safe:flex` and leaves after `CASCADE_MS`, and sends `CASCADE_VOLLEYS` full-strength volleys through `sendCascadeVolleys()` (the footer's `FOOTER_SPIKE_EVENT`, so the home hero's `NeuralBackdrop` plays them; the toast says so when one was taken); `d20` rolls a die (`rollD20`/`describeRoll`, takes `random` for tests). Closing the toast (Dismiss, Escape or the timer) while focus is inside it gives focus back to the element focused when the secret fired, else to `<main>`; a secret typed on Dismiss keeps focus on the new toast's Dismiss. Secrets are listed in `SECRETS` and watched with `createSecretWatcher()`; logic and the console greeting called from `main.tsx` live in `src/lib/easter-egg.ts`; it makes no network request
- `keyboard-shortcuts.tsx` - `KeyboardShortcuts`, rendered in `__root.tsx`: `?` opens a "Keyboard shortcuts" Headless UI dialog (focus trap, Escape, focus returns) and `g` then a letter goes to a page (`GO_SHORTCUTS` in `src/lib/shortcuts.ts`: h, a, s, r, e, c). `openShortcuts()` opens the list from anywhere
- `cursor-sparks.tsx` - `CursorSparks`, rendered in `__root.tsx`: a mouse or pen leaves faint teal sparks (plain DOM nodes in an `aria-hidden`, click-through layer, so React never re-renders). Only with `(pointer: fine)` and without reduced motion, checked on every spark; touch never sparks; throttled and capped at `MAX_SPARKS` (helpers in `src/lib/sparks.ts`)
- **Global keys**: every site-wide key listener ignores keys typed into a field (`isTypingTarget`), keys with Ctrl, Alt or Meta, and keys inside a dialog (`isInDialog`, both in `src/lib/easter-egg.ts`: a dialog makes the page under it inert); shortcuts also ignore repeats and handled keys (`isShortcutEvent`); it only calls `preventDefault` on keys it uses. Add new ones in the root layout, not in the nav

**SpikeServe page** (in `src/components/spikeserve/`, client in `src/lib/spikeserve.ts`). Taken down for now. To bring it back: restore `src/routes/spikeserve.tsx` (a route at `/spikeserve` rendering `<Page><Lab /></Page>`), move `recorded/spikeserve/` back to `public/spikeserve/`, restore the card on `/academics`, and add the route again to `tests/routes/head.test.tsx`, `e2e/pages.ts` and `lighthouserc.json`; reverting the commit that took it down does all of it.
- `lab.tsx` - `Lab` is the whole page body: ready-made networks, the editor (form or JSON), the Run button and the results. Takes `serviceUrl` so tests can give it a service
- `builder.tsx` - `Builder` is the form view of a network description (layers, connections, input currents, run settings). It leaves alone whatever it does not edit (a `world`, a `plasticity`, world-driven inputs)
- `results.tsx` - `Results` shows a run: a table per layer, a canvas raster per layer, a ring's bump against the true heading, and learned weights
- Recorded runs live in `recorded/spikeserve/` while the page is down, so they are not published (`public/spikeserve/` when it is up: `index.json` plus one file per preset). They are generated, not written by hand: run `python -m spikeserve record -o public/spikeserve` in the SpikeServe repository and commit the result. `scripts/check-dist.mjs` budgets them separately from the rest of `dist/`
- The live service is optional. Its address is the build-time variable `PUBLIC_SPIKESERVE_URL` (no trailing slash); when it is unset or the service does not answer, the page shows recorded runs only. It must be an `https` address in production, and the service's CORS list must include `https://gamma2653.github.io`
- A description is checked by the service, not by the page: `problems()` in `src/lib/spikeserve.ts` only catches what can be said at once

### Data

- Projects live in `src/data/projects.ts` as a typed `Project[]`; the Software, Robotics and Academics pages render from it through `projectsByCategory()`
- To add or change a project, edit that file, not the route JSX
- `src/data/case-studies.ts` - the flagship `caseStudies` (problem / what was built / outcome) shown on the home page and at the top of category pages
- `src/data/resume.ts` - `experience`, `resumeProjects`, `education`, `activities` and `currentRoles()` for the About page and the home hero. `experience`, `resumeProjects` and `education` mirror the owner's resume document (minus phone and email, which are never published); keep the wording in sync with it
- `src/data/skills.ts` - `skillGroups` for the resume's Skills & Frameworks section
- `src/data/links.ts` - `LINKS` (GitHub, LinkedIn, contact form); use it instead of hard-coding profile URLs

### Styling

- **Tailwind CSS v4** with PostCSS; there is no Tailwind config file, theme tokens live in the `@theme` block of `src/styles.css`
- Dark mode is class-based: `@custom-variant dark` in `src/styles.css` makes every `dark:` utility follow a `.dark` class on `<html>`. `ThemeToggle` (`src/components/theme-toggle.tsx`) switches it through `src/lib/theme.ts`, which persists the choice in localStorage key `theme` and follows the OS (`prefers-color-scheme`) until the user toggles
- Responsive breakpoints: `sm:`, `md:`, `lg:`; the nav goes horizontal at `md:` and collapses behind a menu button below it
- Global styles in `src/styles.css`; the page hero motif's `@theme` (`animate-hero-turn`) and `.hero-motif` hook live in `src/page-hero.css`, imported at the top of it
- Uses Headless UI for accessible components (Disclosure, etc.)
- Icons from Heroicons

**Theme tokens** (defined in `src/styles.css`):
- `accent-50` .. `accent-950` - the accent colour scale (Tailwind's teal). Use it for links, buttons and highlights (`text-accent-*`, `bg-accent-*`, `border-accent-*`, `ring-accent-*`). Do not use `blue-*` or `purple-*`. White text sits on `accent-700` or darker, hover included and in both themes: white on `accent-600` is about 3.7:1, under AA (the route tests check the white-on-teal buttons).
- `gray-50` .. `gray-950` - re-tinted with Tailwind's slate values, so every `gray-*` utility is a cool neutral
- `font-display` - Space Grotesk Variable, self-hosted through `@fontsource-variable/space-grotesk` (no third-party font requests). Applied to `h1`-`h3` by the base layer.
- `animate-page-in` - short fade/slide used by `Page` as the route transition
- `animate-hero-in` - fade/rise/unblur for the home hero's entrance and every page header's (`HERO_ENTER`, with `heroEnterAfter`/`heroStep` from `src/lib/page-hero.ts`); each part gets a later `animation-delay` (headers are on screen at load, so they use this rather than `Reveal`)
- `animate-hero-turn` - in `src/page-hero.css`: a `HeroMotif` gear or servo horn turns once from the angle in `--hero-turn` (set with `heroTurn()`) to rest
- `animate-backdrop-in` - slow fade-in of the hero's `NeuralBackdrop`
- `animate-spike-travel`, `animate-terminal-flash` - the footer neuron's spike and terminal (one run per spike; the footer sets their duration inline from the axon's strength)
- `animate-transmit` - the contact synapse's transmitter (three runs, then rests)
- `animate-synapse-spike`, `animate-transmit-once` - "Send a spike" on Contact: one spike down the axon (`SPIKE_ARRIVES_MS` matches), then one crossing; fill `backwards`, because one-offs that end at `transform: none` must not use `both`
- Reduced motion is read with `prefersReducedMotion()` from `src/lib/motion.ts` everywhere in `src/lib` (`about.ts`, `use-in-view.ts`, `footer.ts`, `sparks.ts`); do not add another copy of the query
- `animate-trace-draw` (draws a path with `pathLength="1"`) and `animate-toast-in` - defined in the site-wide touches block at the end of `src/styles.css`, which has its own `@theme`; add new site-wide motion there rather than to the first `@theme`
- `animate-spark`, `animate-cascade`, `animate-cascade-ring`, `animate-die-roll` - the cursor sparks, the Konami cascade and the d20 secret's die, in the same touches block; their lengths match `SPARK_MS` and `CASCADE_MS`
- `animate-pad-ring`, `animate-note-in` - About's sound pad: the ring off the key played and the note landing on the staff, one run per press, in the same touches block (`note-in` fills `backwards`, as it ends at `transform: none`)
- `animate-part-drop` - the Robotics workbench: a part falls into the tray from `--drop-x`/`--drop-y`, once per part, in the same touches block (the next part on the table appears with `animate-note-in`)
- Decorative animations run a fixed number of times and rest in a meaningful still state; nothing loops on its own

**Base styles**: `body` carries the page background and text colour, `#root` is a full-height flex column (which keeps the footer at the bottom on short pages), and links are accent coloured with no visited colour and an accent `:focus-visible` outline.

**Layout conventions**:
- `Page` provides a centred `max-w-5xl` container; content inside it is left-aligned (no `text-center` page wrappers)
- Body text is constrained with `max-w-prose`
- The footer is a normal in-flow element after `<main>` (never `fixed`) and is hidden when printing
- Focus rings: the base `:focus-visible` outline (`accent-600`, `accent-300` in dark mode) is the site's one focus ring. Do not override it with `focus-visible:outline-*` utilities on controls (`accent-500` is weaker in both themes); `tests/components/nav.test.tsx`, `tests/components/collage.test.tsx` and the nav focus-ring check in `e2e/a11y.e2e.ts` guard this

**Motion**: all animation, transitions that move things, and hover transforms must use `motion-safe:` variants (e.g. `motion-safe:animate-page-in`, `motion-safe:hover:-translate-y-1`) so nothing moves under `prefers-reduced-motion: reduce`.
- Route changes run inside a View Transition (`defaultViewTransition` in `src/router.tsx`) where the browser has one: the nav (`.vt-nav`) stays still and the old page lifts away above the new one. Under reduced motion every view-transition animation is off; without View Transitions `page-in` alone is the transition
- A theme switch sets `data-theme-switch` on `<html>` for the length of its transition, which folds the nav into the circular reveal
- Project cards (Software, Robotics, Academics) and the full case-study cards (Software, Robotics) also carry a teal spotlight that follows the pointer, or sits on what has keyboard focus inside, and tilt up to 3° toward it (less on large cards); the tilt is a `transform`, so it composes with the `translate` lift and `scale` zoom. It is plain CSS under `prefers-reduced-motion: no-preference` (hover only with `(hover: hover)`); the light is hidden in print and forced-colors mode and cards print flat. The meta line on spotlight cards is `text-gray-600 dark:text-gray-300` so it stays AA where the light is brightest
- Interactive cards lift on hover and on keyboard focus inside (`has-focus-visible:`), and settle when pressed; their images zoom slightly inside a clipped frame on hover (`CARD_IMAGE_ZOOM` in `src/lib/motion.ts`); nav bar links show a teal `::after` bar on hover, focus and open, and the active bar slides between links on route changes; in-text links have a half-strength underline that fills in on hover

### Key Patterns

1. **Dark Mode Images**: The navbar brand renders the logo as a light/dark pair (`favicon.png` with `block dark:hidden`, `favicon_darkmode.png` with `hidden dark:block`); use the same pair of classes for any image that needs a dark variant

2. **Route Structure**: Each route file follows this pattern:
   ```tsx
   export const Route = createFileRoute('/path')({
     component: RouteComponent,
     head: () => ({ meta: [{ title: pageTitle('Page Name') }] }),
   })
   ```
   Keep the `head` property when rewriting a route; `pageTitle` comes from `src/lib/site.ts`.

3. **TypeScript**: Full TypeScript throughout, with strict mode enabled

4. **Router Configuration**: Uses hash history (`createHashHistory`, see `src/router.tsx`) instead of browser history, because GitHub Pages only serves `index.html` at the root. Routes live in the URL fragment (`/#/about`), so they are shareable and survive a refresh

5. **Internal Navigation**: **CRITICAL** - Always use TanStack Router's `Link` component for internal navigation instead of anchor tags:
   ```tsx
   import { Link } from '@tanstack/react-router'

   // Good - uses Link component for client-side routing
   <Link to="/contact">Contact</Link>

   // Bad - requests /contact from GitHub Pages and 404s
   <a href="/contact">Contact</a>
   ```
   Because this project uses hash history, a raw `<a href="/contact">` asks GitHub Pages for `/contact`, which does not exist and returns a 404. Internal links must be `Link` components with `to` props, which resolve to `/#/contact`. Only use `<a>` tags for external URLs (e.g., `https://github.com/...`).

## Testing

- Uses Rstest (not Vitest) with React Testing Library
- Test environment: jsdom
- Setup file: `rstest.setup.ts`
- Test files in `tests/` directory
- End-to-end tests live in `e2e/` as `*.e2e.ts` (Playwright, not picked up by Rstest) and run against `rsbuild preview` in Chromium, Firefox, WebKit and a mobile viewport: every route (deep link, refresh, images, overflow, link targets), navigation, theme toggle, print, and axe WCAG 2.1 A/AA checks in light and dark
- `e2e/home.e2e.ts` covers the home hero: the backdrop is decorative and click-through, still under reduced motion (and redrawn on a theme switch), running with motion, paused on a hidden tab or off-screen, hidden in forced-colors mode (Chromium); `a11y.e2e.ts` also runs axe on `/` with motion once the entrance has finished
- When adding a route, add it to `PAGES` in `e2e/pages.ts` and to the `url` list in `lighthouserc.json`
- `e2e/page-hero.e2e.ts` covers the page headers: the motifs are decorative, click-through, shown from `sm`, not printed and hidden in forced colours (Chromium); headers rise in with motion and stand still under reduced motion; the Robotics gears turn once and rest; axe runs on each header with motion, in light and dark
- `e2e/robot-arm.e2e.ts` covers the Robotics workbench: picking up and placing by click and by dragging the part with and without reduced motion (`data-state` never `moving` under reduce), resting once arrived, out of reach, the keyboard (without scrolling the page), the buttons, a tap on mobile, a 320px width, print, forced colours (Chromium) and axe in light and dark
- `e2e/touches.e2e.ts` covers the site-wide touches (not-found way back, theme switch, route changes, easter egg) with and without reduced motion
- `e2e/footer.e2e.ts` covers the footer neuron (charging, firing, the refractory period, the rhythm line, the trace, the sound toggle, a spike reaching the home backdrop, reduced motion), the focused network view (the sweep, silence until a spike, the wave ending, Escape, reduced motion) and Back to top. It fires the neuron with several `click()`s in one task, so the test does not depend on how fast the machine presses
- `e2e/cards.e2e.ts` covers the project-card spotlight: present on every card on Software, Robotics and Academics, following the pointer and keyboard focus with motion, absent under reduced motion and in forced colours
- `e2e/dividers.e2e.ts` covers the About and Contact section dividers: decorative, drawn in on arrival with motion, drawn at once without animations under reduced motion, not printed
- `e2e/playful.e2e.ts` covers the shortcut list (`?`, focus trap, Escape, the footer hint), `g` navigation, the Konami and d20 secrets (and focus returning when the toast is dismissed from the keyboard), the Konami volleys reaching the home network (`data-volleys`), Contact's "Send a spike" (computed `animation-name`, since one-offs leave `getAnimations()` once finished), About's sound pad (a note plays and rings only with motion; its arrow keys; skipped without Web Audio) and the cursor sparks, with and without reduced motion; `a11y.e2e.ts` runs axe on the open shortcut list
- `e2e/nav.e2e.ts` covers the nav: bar and menu links, the reading progress bar, and that only the current page's active bar carries the `nav-active` view-transition name
- `e2e/image-viewer.e2e.ts` covers the screenshot viewer (`ImageModal`): on a short, wide viewport (740x360) the close and Next buttons are fully in view, and the dialog, named after the image, steps with the arrow keys and closes with Escape; `a11y.e2e.ts` also runs axe on the open viewer and checks that the nav's buttons show the same focus ring as its links

## Continuous Integration

- CI runs on the developer's computer, not on GitHub: `./scripts/ci.ps1` runs the jobs in `ci.json` on `HEAD`, in Docker: lint + typecheck, unit tests, build + `check:dist`, Playwright (one job per browser; Chromium's also runs the mobile project), Lighthouse CI, and `npm audit` for production dependencies. When every job passes, it signs the commit: it adds the line `CI-Passed: <hash>` to the message, where the hash is the id of the commit's tree. A commit that was already pushed gets an empty signed commit on top instead. `./scripts/ci.ps1 -Verify` checks the line. It needs PowerShell 7 and Docker
- `.github/workflows/links.yml` checks external links weekly, and by hand from the Actions tab
- `.github/dependabot.yml` opens weekly grouped updates for npm packages and GitHub Actions
- Size budgets are in `scripts/check-dist.mjs`; raise them deliberately when the site legitimately grows

## Deployment

- Deployed to GitHub Pages by the GitHub Actions workflow at `.github/workflows/static.yml`
- Pushing to `master` triggers the workflow, which builds and publishes the `dist/` artifact to GitHub Pages if the last commit passed CI: it is signed, or has a successful `local-ci` commit status (HERA sets it, and the workflow runs again when it does). Otherwise it deploys nothing and says so in a warning
- Production build goes to `dist/`, which is gitignored and must **never** be committed
- `npm run deploy` (`gh-pages` package) is a manual alternative to the workflow

### Pull request previews

- Every open pull request is also published, at `https://gamma2653.github.io/pr-preview/pr-<number>/`, and the deploy workflow leaves one comment on the pull request with the link. GitHub Pages serves one site per repository, so the previews are folders of the live site: each deployment carries master plus all current previews
- `.github/workflows/preview.yml` builds the pull request with `PREVIEW_BASE=/pr-preview/pr-<number>/` (read in `rsbuild.config.ts`: assets are loaded from that folder, the output goes to `dist-preview/`, and a `robots` `noindex` tag is added) and uploads it as the artifact `preview-pr-<number>`, kept 30 days. Without `PREVIEW_BASE` the build is unchanged. In Git Bash on Windows set `MSYS2_ENV_CONV_EXCL=PREVIEW_BASE` too, or the shell rewrites the path
- `static.yml` also runs when a pull request's preview has been built (`workflow_run`). That runs the workflow as it is on master with master checked out; a pull request's code is never checked out or run there. Nothing runs when a pull request is closed, because GitHub blocks `pull_request_target` on public repositories by default. `scripts/collect-previews.sh` unpacks the artifacts into `dist/pr-preview/` before the Pages upload
- Only open pull requests from branches of this repository whose author is not a bot get a preview (not forks, not Dependabot), because previews are served from the live site's address
- Every run deploys master too, so its `gate` job stops it when master is not signed as having passed CI
- A preview appears a few minutes after a push, is replaced on each one, and comes down on the first deployment after the pull request is closed or its artifact expires (a merge deploys at once; after an unmerged close it stays until something else deploys). Changes to these workflows only take effect once they are on master, and `npm run deploy` publishes without previews
- Uses hash history routing (`/#/about`) so deep links and refresh work with GitHub Pages static hosting

## Important Notes

- README.md describes the site for its visitors, page by page; update it when what a page contains changes
- AGENTS.md already exists with basic command documentation
- The project is **not** using Vite - it uses Rsbuild/Rspack
- The project is **not** using Vitest - it uses Rstest
