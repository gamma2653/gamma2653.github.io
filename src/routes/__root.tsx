import { Suspense, lazy } from 'react'
import { HeadContent, Outlet, createRootRoute } from '@tanstack/react-router'
import '../styles.css'
import Navbar from '../components/nav';
import SkipLink from '../components/skip-link';
import NewTabHint from '../components/new-tab-hint';
import NotFound from '../components/not-found';
import { NOT_FOUND_PAGE } from '../lib/not-found';
import { SITE, pageTitle } from '../lib/site';

// Dev-only: the dynamic import sits behind a build-time constant, so the
// devtools chunk is dropped from the production bundle entirely.
const RouterDevtools = import.meta.env.DEV
  ? lazy(() =>
      import('@tanstack/react-router-devtools').then((m) => ({
        default: m.TanStackRouterDevtools,
      })),
    )
  : null

export const Route = createRootRoute({
  component: RootComponent,
  // An unknown route renders this in the Outlet, inside the normal layout.
  notFoundComponent: NotFound,
  // On an unknown route the root's own match is the not-found boundary
  // (`globalNotFound`) and no child route sets a title, so the root names the
  // 404 page itself; otherwise this is the default a child route's title replaces.
  head: ({ match }) => ({
    meta: [{ title: match.globalNotFound ? pageTitle(NOT_FOUND_PAGE) : SITE.title }],
  }),

})

function RootComponent() {
  return (
    <>
      <HeadContent />
      <SkipLink />
      <Navbar />
      <Outlet />
      <NewTabHint />
      {RouterDevtools && (
        <Suspense fallback={null}>
          <RouterDevtools position="bottom-right" />
        </Suspense>
      )}
    </>
  )
}
