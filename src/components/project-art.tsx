import clsx from 'clsx';
import { useMemo } from 'react';
import type { ProjectCategory } from '../data/projects';
import { ART_HEIGHT, ART_WIDTH, projectArt, type ArtShape, type ArtTone } from '../lib/project-art';

type ProjectArtProps = {
  /** What the art is generated from. Use the project's id so its art never changes. */
  seed: string;
  category: ProjectCategory;
  /** `thumbnail` fills a 16:9 slot; `glyph` is a small inline mark without the background texture. */
  variant?: 'thumbnail' | 'glyph';
  className?: string;
  testId?: string;
};

const TONE_OPACITY: Record<ArtTone, number> = { faint: 0.3, soft: 0.6, strong: 1 };

// The panel and the outlined shapes share one surface colour, so an outlined
// node hides the lines behind it. Under forced colours the panel becomes
// Canvas, so the outlines do too; every line is currentColor, which becomes
// CanvasText, so the art stays legible.
const SURFACE = 'bg-accent-50 dark:bg-gray-900';
const OUTLINE_FILL = 'fill-accent-50 dark:fill-gray-900 forced-colors:fill-[Canvas]';
const INK = 'text-accent-700 dark:text-accent-300';
// Motion only on hover of the surrounding `group`, and only when motion is allowed.
const PULSE = 'motion-safe:group-hover:animate-pulse';
const DRIFT =
  'motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out motion-safe:group-hover:scale-105';

/**
 * The glyph is drawn at about a fifth of the thumbnail's size. Fills shrink with
 * it but strokes do not (they are non-scaling), so background lines would weigh
 * as much as the focal ones: the glyph leaves out what the generator marks as
 * `texture` (the raster's threshold line, the circuit's background traces with
 * their pads). It keeps the other faint shapes (the software family's code
 * outline, the raster's burst band) so it keeps its composition, and draws them
 * at the soft tone so they stay visible that small.
 */
const inGlyph = (shape: ArtShape) => !shape.texture;

function Shape({ shape, glyph = false }: { shape: ArtShape; glyph?: boolean }) {
  const opacity = TONE_OPACITY[glyph && shape.tone === 'faint' ? 'soft' : shape.tone];
  const paint =
    shape.paint === 'fill'
      ? { fill: 'currentColor', fillOpacity: opacity }
      : {
          fill: shape.paint === 'stroke' ? 'none' : undefined,
          stroke: 'currentColor',
          strokeOpacity: opacity,
          strokeWidth: shape.tone === 'strong' ? 1.5 : 1,
          strokeLinecap: 'round' as const,
          strokeLinejoin: 'round' as const,
          vectorEffect: 'non-scaling-stroke',
        };
  const className = clsx(shape.paint === 'outline' && OUTLINE_FILL, shape.pulse && PULSE) || undefined;

  switch (shape.kind) {
    case 'path':
      return <path d={shape.d} className={className} {...paint} />;
    case 'circle':
      return <circle cx={shape.cx} cy={shape.cy} r={shape.r} className={className} {...paint} />;
    case 'rect':
      return (
        <rect
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={Math.min(1.5, shape.height / 2)}
          className={className}
          {...paint}
        />
      );
  }
}

/**
 * Generated, decorative art for a project without screenshots (see
 * `src/lib/project-art.ts`). Always hidden from assistive technology; drawn in
 * currentColor with accent and gray tokens only, so it follows the theme.
 */
export default function ProjectArt({ seed, category, variant = 'thumbnail', className, testId }: ProjectArtProps) {
  const art = useMemo(() => projectArt(seed, category), [seed, category]);
  const glyph = variant === 'glyph';
  const shapes = glyph ? art.shapes.filter(inGlyph) : art.shapes;
  const drawing = shapes.map((shape, index) => <Shape key={index} shape={shape} glyph={glyph} />);
  const viewBox = `0 0 ${ART_WIDTH} ${ART_HEIGHT}`;

  if (glyph) {
    return (
      <svg
        viewBox={viewBox}
        aria-hidden="true"
        focusable="false"
        data-testid={testId}
        data-family={art.family}
        className={clsx('h-5 w-9 shrink-0 rounded-sm', SURFACE, INK, className)}
      >
        {drawing}
      </svg>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-testid={testId}
      data-family={art.family}
      className={clsx('aspect-video w-full overflow-hidden rounded-lg', SURFACE, INK, className)}
    >
      <svg viewBox={viewBox} focusable="false" className={clsx('block h-full w-full', DRIFT)}>
        {drawing}
      </svg>
    </div>
  );
}
