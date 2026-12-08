import { MAIN_CONTENT_ID } from '../lib/main-content';

/**
 * First tab stop on every page: lets keyboard users jump past the navigation
 * to the page's `<main>`. It sits above the viewport until it has focus.
 *
 * The site uses hash routing, so following `#main-content` would be read as a
 * route. The click is handled here instead: it focuses `<main>` and leaves the
 * URL alone. Pressing Enter on a link fires the same click.
 */
export default function SkipLink() {
  const skip = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById(MAIN_CONTENT_ID)?.focus();
  };

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      onClick={skip}
      className="absolute left-4 -top-40 z-50 rounded-md bg-white dark:bg-gray-800 px-4 py-2 font-medium no-underline shadow-lg focus:top-4 print:hidden"
    >
      Skip to main content
    </a>
  );
}
