import { pageTitle } from '../lib/site';
import { createFileRoute } from '@tanstack/react-router'
import Page from '../components/page';
import PageHeader from '../components/page-header';
import ProjectGrid from '../components/project-grid';
import { Link } from '@tanstack/react-router'
import Card from '../components/card';
import { projectsByCategory } from '../data/projects';

export const Route = createFileRoute('/academics')({
  component: RouteComponent,
  head: () => ({ meta: [{ title: pageTitle('Academics & Research') }] }),
})

function RouteComponent() {
  return (
    <Page>
      <PageHeader title="Academic & Research Projects">
        <p>My academic work focuses on computational psychology, data analysis, and applied research in cognitive science and systems analysis.</p>
        <p>Here are some of my notable research and academic projects.</p>
      </PageHeader>
      <Card as="section" className="relative mb-8 sm:mb-10 border-accent-500 dark:border-accent-400" interactive>
        <h2 className="font-display text-xl font-semibold">
          <Link to="/spikeserve" className="no-underline hover:underline after:absolute after:inset-0 after:rounded-xl">
            SpikeServe: build a spiking network
          </Link>
        </h2>
        <p className="mt-2 max-w-prose text-sm sm:text-base text-gray-600 dark:text-gray-300">
          An interactive page. Describe a network of spiking neurons as layers and connections and see what it does,
          starting from a pyramidal-interneuron gamma rhythm or from a spiking network that learns a map and finds its
          heading in it.
        </p>
      </Card>

      <ProjectGrid projects={projectsByCategory('academics')} />
    </Page>
  )
}
