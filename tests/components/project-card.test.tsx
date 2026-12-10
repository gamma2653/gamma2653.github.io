import { expect, test, describe } from '@rstest/core';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ProjectCard from '../../src/components/project-card';
import ProjectGrid from '../../src/components/project-grid';
import Tag from '../../src/components/tag';
import type { Project } from '../../src/data/projects';

const base: Project = {
  id: 'sample',
  title: 'Sample Project',
  tagline: 'A sample tagline',
  blurb: 'A short description of the sample project.',
  category: 'software',
  tags: ['Python', 'React'],
  year: '2025 - present',
  org: 'Sample Org',
  repo: 'https://github.com/example/sample',
  links: [{ label: 'Docs', href: 'https://example.com/docs' }],
  images: ['/one.webp', '/two.webp', '/three.webp'],
};

describe('ProjectCard', () => {
  test('renders an article with title, secondary text and blurb', () => {
    render(<ProjectCard project={base} />);
    const card = screen.getByRole('article');
    expect(within(card).getByRole('heading', { level: 3, name: 'Sample Project' })).toBeInTheDocument();
    expect(within(card).getByText('A sample tagline')).toBeInTheDocument();
    expect(within(card).getByText(/Sample Org/)).toBeInTheDocument();
    expect(within(card).getByText(/2025 - present/)).toBeInTheDocument();
    expect(within(card).getByText('A short description of the sample project.')).toBeInTheDocument();
  });

  test('renders tags as a Technologies list', () => {
    render(<ProjectCard project={base} />);
    const list = screen.getByRole('list', { name: 'Technologies' });
    const items = within(list).getAllByRole('listitem');
    expect(items.map((item) => item.textContent)).toEqual(['Python', 'React']);
  });

  test('links the title and a Repository link to the repo in a new tab', () => {
    render(<ProjectCard project={base} />);
    const titleLink = screen.getByRole('link', { name: 'Sample Project' });
    const repoLink = screen.getByRole('link', { name: 'Sample Project repository' });
    expect(repoLink).toHaveTextContent('Repository');
    for (const link of [titleLink, repoLink]) {
      expect(link).toHaveAttribute('href', 'https://github.com/example/sample');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  test('renders extra links as external links', () => {
    render(<ProjectCard project={base} />);
    const docs = screen.getByRole('link', { name: 'Docs' });
    expect(docs).toHaveAttribute('href', 'https://example.com/docs');
    expect(docs).toHaveAttribute('target', '_blank');
    expect(docs).toHaveAttribute('rel', 'noopener noreferrer');
  });

  test('has no title or repository link without a repo', () => {
    render(<ProjectCard project={{ ...base, repo: undefined, links: undefined }} />);
    expect(screen.getByRole('heading', { name: 'Sample Project' })).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('lazy-loads the thumbnail and the strip thumbnails', () => {
    render(<ProjectCard project={base} />);
    const thumbnail = screen.getByAltText('Sample Project screenshot 1');
    expect(thumbnail).toHaveAttribute('src', '/one.webp');
    expect(thumbnail).toHaveAttribute('loading', 'lazy');
    expect(thumbnail).toHaveClass('object-cover');

    const strip = screen.getByRole('list', { name: 'Screenshots' });
    const stripImages = within(strip).getAllByRole('img');
    expect(stripImages.map((img) => img.getAttribute('alt'))).toEqual([
      'Sample Project screenshot 2',
      'Sample Project screenshot 3',
    ]);
    expect(screen.queryByTestId('project-thumbnail-placeholder')).not.toBeInTheDocument();
  });

  test('shows no strip for a single image', () => {
    render(<ProjectCard project={{ ...base, images: ['/one.webp'] }} />);
    expect(screen.getByAltText('Sample Project screenshot 1')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Screenshots' })).not.toBeInTheDocument();
  });

  test('shows generated art for the project when there are no images', () => {
    render(<ProjectCard project={{ ...base, images: undefined, category: 'robotics' }} />);
    const art = screen.getByTestId('project-thumbnail-placeholder');
    expect(art).toHaveAttribute('aria-hidden', 'true');
    expect(art).toHaveAttribute('data-family', 'circuit');
    expect(art.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('the art reacts to hovering the card it sits in', () => {
    render(<ProjectCard project={{ ...base, images: undefined }} />);
    expect(screen.getByTestId('project-thumbnail-placeholder').closest('.group')).not.toBeNull();
  });

  test('the thumbnail zooms inside its frame while the card is hovered, motion-safe', () => {
    render(<ProjectCard project={base} />);
    const thumbnail = screen.getByAltText('Sample Project screenshot 1');
    expect(thumbnail).toHaveClass('motion-safe:group-hover:scale-105');
    expect(thumbnail).not.toHaveClass('group-hover:scale-105');
    expect(thumbnail.parentElement).toHaveClass('overflow-hidden');
    expect(thumbnail.closest('.group')).not.toBeNull();
  });

  test('carries the spotlight on its card surface', () => {
    render(<ProjectCard project={base} />);
    const light = screen.getByRole('article').querySelector('[data-part="card-spotlight"]') as HTMLElement;
    expect(light).not.toBeNull();
    expect(light).toHaveAttribute('aria-hidden', 'true');
    expect(light.parentElement).toHaveClass('card-tilt', 'group');
  });

  test('keeps its meta line strong enough to read under the light', () => {
    render(<ProjectCard project={base} />);
    const meta = within(screen.getByRole('article')).getByText(/Sample Org/);
    expect(meta).toHaveClass('text-gray-600', 'dark:text-gray-300');
    expect(meta).not.toHaveClass('text-gray-500');
  });

  test('draws the same art for the same project and different art for another', () => {
    const project = { ...base, images: undefined };
    const art = (rendered: ReturnType<typeof render>) =>
      rendered.container.querySelector('[data-testid="project-thumbnail-placeholder"]')?.innerHTML;
    const first = art(render(<ProjectCard project={project} />));
    const again = art(render(<ProjectCard project={project} />));
    const other = art(render(<ProjectCard project={{ ...project, id: 'other' }} />));
    expect(first).toBeTruthy();
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  test('clicking a thumbnail opens the modal on that image', async () => {
    render(<ProjectCard project={base} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View Sample Project screenshot 2' }));

    const dialog = await screen.findByRole('dialog');
    const enlarged = within(dialog).getByRole('img');
    expect(enlarged).toHaveAttribute('src', '/two.webp');
    expect(enlarged).toHaveAttribute('alt', 'Sample Project screenshot 2');
  });

  test('clicking the main thumbnail opens the modal on the first image', async () => {
    render(<ProjectCard project={base} />);
    fireEvent.click(screen.getByRole('button', { name: 'View Sample Project screenshot 1' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/one.webp');
  });

  test('next and previous step through the screenshots without going past the ends', async () => {
    render(<ProjectCard project={base} />);
    fireEvent.click(screen.getByRole('button', { name: 'View Sample Project screenshot 1' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('button', { name: 'Previous image' })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next image' }));
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/two.webp');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next image' }));
    const last = within(dialog).getByRole('img');
    expect(last).toHaveAttribute('src', '/three.webp');
    expect(last).toHaveAttribute('alt', 'Sample Project screenshot 3');
    expect(within(dialog).queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous image' }));
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/two.webp');
  });

  test('arrow keys step through the screenshots', async () => {
    render(<ProjectCard project={base} />);
    fireEvent.click(screen.getByRole('button', { name: 'View Sample Project screenshot 2' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowRight' });
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/three.webp');

    fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowRight' });
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/three.webp');

    fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowLeft' });
    fireEvent.keyDown(within(dialog).getByRole('img'), { key: 'ArrowLeft' });
    expect(within(dialog).getByRole('img')).toHaveAttribute('src', '/one.webp');
  });

  test('a single image has no previous or next buttons', async () => {
    render(<ProjectCard project={{ ...base, images: ['/one.webp'] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'View Sample Project screenshot 1' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('button', { name: 'Previous image' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Next image' })).not.toBeInTheDocument();
  });
});

describe('ProjectGrid', () => {
  test('renders one card per project in a responsive grid', () => {
    render(<ProjectGrid projects={[base, { ...base, id: 'other', title: 'Other Project' }]} />);
    expect(screen.getAllByRole('article')).toHaveLength(2);
    const grid = screen.getAllByRole('list')[0];
    expect(grid).toHaveClass('grid', 'gap-6', 'sm:grid-cols-2', 'lg:grid-cols-3');
  });
});

describe('Tag', () => {
  test('renders a rounded chip and merges className', () => {
    render(<Tag className="custom-tag">Python</Tag>);
    expect(screen.getByText('Python')).toHaveClass(
      'rounded-full', 'border', 'px-2.5', 'py-0.5', 'text-xs', 'font-medium', 'custom-tag',
    );
  });
});
