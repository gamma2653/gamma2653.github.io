import { pageTitle } from '../lib/site';
import { createFileRoute } from '@tanstack/react-router'
import Page from '../components/page';
import Lab from '../components/spikeserve/lab';

export const Route = createFileRoute('/spikeserve')({
  component: RouteComponent,
  head: () => ({ meta: [{ title: pageTitle('SpikeServe') }] }),
})

function RouteComponent() {
  return (
    <Page>
      <Lab />
    </Page>
  )
}
