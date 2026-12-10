import { createHashHistory, createRouter } from '@tanstack/react-router'
import type { RouterHistory } from '@tanstack/react-router'

import { routeTree } from './routeTree.gen'

// Hash history keeps every route under the single index.html that GitHub Pages
// serves, so deep links (/#/about), refresh and Back/Forward all work.
export function createAppRouter(history: RouterHistory = createHashHistory()) {
  // Each navigation runs inside a View Transition where the browser has one
  // (see the transition block in src/styles.css); elsewhere it runs directly
  // and Page's page-in animation is the whole transition.
  return createRouter({ routeTree, history, scrollRestoration: true, defaultViewTransition: true })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
