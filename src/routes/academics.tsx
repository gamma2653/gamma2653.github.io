import { pageTitle } from '../lib/site';
import { createFileRoute } from '@tanstack/react-router'
import Page from '../components/page';
import PageHeader from '../components/page-header';
import ProjectCard from '../components/project-card';
import { Timeline, TimelineEntry } from '../components/timeline';
import { projectsByCategory } from '../data/projects';

export const Route = createFileRoute('/academics')({
  component: RouteComponent,
  head: () => ({ meta: [{ title: pageTitle('Academics & Research') }] }),
})

function RouteComponent() {
  const projects = projectsByCategory('academics');

  return (
    <Page>
      <PageHeader title="Academic & Research Projects" kicker="Research & study" motif="raster">
        <p>My academic work focuses on computational psychology, data analysis, and applied research in cognitive science and systems analysis.</p>
        <p>Here are some of my notable research and academic projects.</p>
      </PageHeader>

      {/* A timeline rather than a grid: each card's node fills as it is reached. */}
      <Timeline className="max-w-2xl">
        {projects.map((project, index) => {
          const last = index === projects.length - 1;
          return (
            <TimelineEntry key={project.id} last={last} className={last ? undefined : 'pb-8'}>
              <ProjectCard project={project} />
            </TimelineEntry>
          );
        })}
      </Timeline>
    </Page>
  )
}
