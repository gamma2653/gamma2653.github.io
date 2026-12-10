import { Suspense, lazy } from 'react'
import { HeadContent, Outlet, createRootRoute } from '@tanstack/react-router'
import '../styles.css'
import Navbar from '../components/nav';
import SkipLink from '../components/skip-link';
import NewTabHint from '../components/new-tab-hint';
import NotFound from '../components/not-found';
import SpikeEgg from '../components/spike-egg';
import KeyboardShortcuts from '../components/keyboard-shortcuts';
import CursorSparks from '../components/cursor-sparks';
import { SITE } from '../lib/site';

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
  // Any unknown hash route renders inside this layout, with the nav and footer.
  notFoundComponent: NotFound,
  head: () => ({
    meta: [{ title: SITE.title }],
  })

})

function RootComponent() {
  return (
    <>
      <HeadContent />
      <SkipLink />
      <Navbar />
      <Outlet />
      <NewTabHint />
      <SpikeEgg />
      <KeyboardShortcuts />
      <CursorSparks />
      {RouterDevtools && (
        <Suspense fallback={null}>
          <RouterDevtools position="bottom-right" />
        </Suspense>
      )}
    </>
  )
}
