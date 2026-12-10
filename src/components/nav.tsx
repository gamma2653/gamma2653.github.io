import { useEffect, useRef } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import {
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Popover,
  PopoverButton,
  PopoverPanel,
} from '@headlessui/react';
import { ChevronDownIcon, Bars3Icon, XMarkIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';

import favicon from '../assets/images/favicon.png';
import faviconDark from '../assets/images/favicon_darkmode.png';
import ThemeToggle from './theme-toggle';
import ScrollProgress from './scroll-progress';

const categories = [
  { to: '/software', label: 'Software' },
  { to: '/robotics', label: 'Robotics' },
  { to: '/academics', label: 'Academics' },
] as const;

// Active state comes from `data-status="active"`: TanStack's Link sets it (with
// aria-current="page") on the current route, and the Projects trigger sets it
// itself while one of the category pages is open. The active page shows its
// ActiveBar.
// The ::after bar sweeps in from the left on hover, keyboard focus and while
// the Projects popover is open; it only moves under motion-safe.
const barLink =
  'relative inline-flex h-14 items-center gap-1 border-b-2 border-transparent text-sm font-medium no-underline text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 data-[status=active]:text-accent-700 dark:data-[status=active]:text-accent-300 after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-accent-500 dark:after:bg-accent-400 hover:after:scale-x-100 focus-visible:after:scale-x-100 data-open:after:scale-x-100 motion-safe:after:transition-transform motion-safe:after:duration-300 motion-safe:after:ease-out';

const panelLink =
  'block rounded-md px-3 py-2 text-sm font-medium no-underline transition-colors text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 data-[status=active]:text-accent-700 dark:data-[status=active]:text-accent-300';

const mobileLink =
  'block border-l-2 border-transparent px-3 py-2 text-base font-medium no-underline transition-colors text-gray-700 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800 data-[status=active]:border-accent-600 dark:data-[status=active]:border-accent-400 data-[status=active]:text-accent-700 dark:data-[status=active]:text-accent-300';

const brandLogoMotion =
  'motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:-rotate-12 motion-safe:group-hover:scale-110';

/**
 * The active page's bar under a bar link. styles.css only displays it inside
 * the active link and gives that one bar a view-transition name, so on a route
 * change it glides from the old link to the new one (and simply switches under
 * reduced motion).
 */
function ActiveBar() {
  return (
    <span
      aria-hidden="true"
      data-part="active-bar"
      className="nav-active-bar absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-accent-600 dark:bg-accent-400 forced-colors:bg-[CanvasText]"
    />
  );
}

/**
 * Mounted while a menu is open: closes it when the route changes by any other
 * way than its own links (the brand link, a `g` shortcut, Back or Forward).
 * Headless UI's Disclosure never closes by itself, and a Popover only does on
 * an outside click or when focus leaves it.
 */
function CloseOnRouteChange({ pathname, close }: { pathname: string; close: () => void }) {
  const openedAt = useRef(pathname);
  useEffect(() => {
    if (pathname === openedAt.current) return;
    openedAt.current = pathname;
    close();
  }, [pathname, close]);
  return null;
}

export default function Navbar() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const projectsActive = categories.some(
    ({ to }) => pathname === to || pathname.startsWith(`${to}/`),
  );

  return (
    <Disclosure
      as="nav"
      aria-label="Main"
      className="vt-nav sticky top-0 z-40 border-b border-gray-200 dark:border-gray-800 bg-white/80 dark:bg-gray-900/80 backdrop-blur print:hidden"
    >
      {({ open, close }) => (
        <>
          {open && <CloseOnRouteChange pathname={pathname} close={close} />}
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className="group flex items-center gap-2 no-underline text-gray-900 dark:text-gray-100 hover:text-gray-900 dark:hover:text-gray-100"
            >
              <img src={favicon} alt="" className={clsx('h-8 w-8 block dark:hidden', brandLogoMotion)} />
              <img src={faviconDark} alt="" className={clsx('h-8 w-8 hidden dark:block', brandLogoMotion)} />
              {/* Visually hidden below sm but still read out, so the link is always named. */}
              <span className="sr-only sm:not-sr-only font-display text-base font-semibold">
                Christopher De Jesus
              </span>
            </Link>

            <div className="flex items-center gap-2 md:gap-6">
              {/* Horizontal links from md: up */}
              <ul className="hidden md:flex items-center gap-6">
                <li>
                  <Link to="/about" className={barLink}>
                    About
                    <ActiveBar />
                  </Link>
                </li>
                <Popover as="li" className="relative">
                  {({ open: popoverOpen, close: closePopover }) => (
                    <>
                      {popoverOpen && <CloseOnRouteChange pathname={pathname} close={closePopover} />}
                      <PopoverButton
                        data-status={projectsActive ? 'active' : undefined}
                        className={clsx(barLink, 'group cursor-pointer')}
                      >
                        Projects
                        <ChevronDownIcon
                          className="h-4 w-4 motion-safe:transition-transform group-data-open:rotate-180"
                          aria-hidden="true"
                        />
                        <ActiveBar />
                      </PopoverButton>
                      <PopoverPanel className="absolute right-0 top-full z-50 w-44 rounded-md border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 p-1 shadow-lg">
                        {({ close: closePanel }) => (
                          <ul>
                            {categories.map(({ to, label }) => (
                              <li key={to}>
                                <Link to={to} onClick={() => closePanel()} className={panelLink}>
                                  {label}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        )}
                      </PopoverPanel>
                    </>
                  )}
                </Popover>
                <li>
                  <Link to="/contact" className={barLink}>
                    Contact
                    <ActiveBar />
                  </Link>
                </li>
              </ul>

              <ThemeToggle />

              {/* Menu button below md */}
              <DisclosureButton className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-md text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-800">
                <span className="sr-only">Open main menu</span>
                {open ? (
                  <XMarkIcon className="block h-6 w-6" aria-hidden="true" />
                ) : (
                  <Bars3Icon className="block h-6 w-6" aria-hidden="true" />
                )}
              </DisclosureButton>
            </div>
          </div>

          {/* Mobile menu panel: unmounted while closed */}
          <DisclosurePanel className="md:hidden border-t border-gray-200 dark:border-gray-800">
            {({ close }) => (
              <ul className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-2">
                {[{ to: '/about', label: 'About' }, ...categories, { to: '/contact', label: 'Contact' }].map(
                  ({ to, label }) => (
                    <li key={to}>
                      <Link to={to} onClick={() => close()} className={mobileLink}>
                        {label}
                      </Link>
                    </li>
                  ),
                )}
              </ul>
            )}
          </DisclosurePanel>

          <ScrollProgress />
        </>
      )}
    </Disclosure>
  );
}
