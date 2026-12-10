import clsx from 'clsx';
import { drawIn } from '../lib/about';
import {
  CIRCUIT,
  GEARS,
  MOTIF_HEIGHT,
  MOTIF_WIDTH,
  RASTER,
  SERVO,
  arcPath,
  drawDelay,
  fadeIn,
  gearPath,
  heroTurn,
  polar,
  polylinePath,
  radialTicks,
  rasterDelay,
  rasterRowY,
  rasterTicks,
  type HeroMotifName,
} from '../lib/page-hero';
import { useInView } from '../lib/use-in-view';

type HeroMotifProps = {
  motif: HeroMotifName;
  className?: string;
};

type PartProps = { drawn: boolean };

const LINE = { stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** The pale fill of closed shapes, as on the About page's neuron emblem. */
const PANEL = 'fill-accent-100 dark:fill-accent-900';
const DOT = 'fill-accent-500 dark:fill-accent-300';
const STRONG = 'text-accent-700 dark:text-accent-300';

const RASTER_TICKS = rasterTicks(RASTER.seed, RASTER);

/** Software: traces draw out from a chip one after another, then their pads light up. */
function Circuit({ drawn }: PartProps) {
  const { chip, glyph, traces } = CIRCUIT;
  return (
    <>
      {traces.map((points, index) => (
        <path
          key={polylinePath(points)}
          d={polylinePath(points)}
          pathLength={1}
          {...LINE}
          strokeWidth={2.5}
          className={drawIn(drawn)}
          style={drawDelay(index * 90)}
        />
      ))}
      {traces.map((points, index) => {
        const [cx, cy] = points[points.length - 1];
        return (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={4.5}
            stroke="currentColor"
            strokeWidth={2}
            className={clsx(PANEL, fadeIn(drawn))}
            style={drawDelay(800 + index * 60)}
          />
        );
      })}
      <rect x={chip.x} y={chip.y} width={chip.size} height={chip.size} rx={6} {...LINE} strokeWidth={3} className={PANEL} />
      <path d={glyph} {...LINE} strokeWidth={3} className={STRONG} />
    </>
  );
}

/** Robotics: two gears draw in and turn once, meshed; a servo horn sweeps once to rest. */
function Gears({ drawn }: PartProps) {
  const { cx, cy, r, from, to, rest, horn, ticks } = SERVO;
  return (
    <>
      {GEARS.map((gear, index) => (
        <g
          key={`${gear.cx}-${gear.cy}`}
          data-part="gear"
          className="origin-center [transform-box:fill-box] motion-safe:animate-hero-turn"
          style={heroTurn(gear.turn, 150)}
        >
          <path
            d={gearPath(gear.cx, gear.cy, gear.teeth, gear.outer, gear.root, gear.phase)}
            pathLength={1}
            {...LINE}
            strokeWidth={2.5}
            className={clsx(PANEL, drawIn(drawn))}
            style={drawDelay(index * 150)}
          />
          <circle cx={gear.cx} cy={gear.cy} r={gear.hub} stroke="currentColor" strokeWidth={2.5} />
          <circle cx={gear.cx} cy={gear.cy} r={3} className={DOT} />
        </g>
      ))}
      <rect x={cx - 14} y={cy} width={28} height={18} rx={3} {...LINE} strokeWidth={2.5} className={PANEL} />
      <path
        d={arcPath(cx, cy, r, from, to)}
        pathLength={1}
        {...LINE}
        strokeWidth={2}
        className={drawIn(drawn)}
        style={drawDelay(300)}
      />
      <path d={radialTicks(cx, cy, r - 6, r, ticks)} {...LINE} strokeWidth={2} className={fadeIn(drawn)} style={drawDelay(700)} />
      {/* The horn turns about the dial's centre, in view-box units. */}
      <g
        data-part="servo-horn"
        className="[transform-box:view-box] motion-safe:animate-hero-turn"
        style={{ ...heroTurn(from - rest, 450), transformOrigin: `${cx}px ${cy}px` }}
      >
        <path d={polylinePath([[cx, cy], polar(cx, cy, horn, rest)])} {...LINE} strokeWidth={4} className={STRONG} />
      </g>
      <circle cx={cx} cy={cy} r={4} className={DOT} />
    </>
  );
}

/** Academics: a membrane trace fires once while the raster below fills in left to right. */
function Raster({ drawn }: PartProps) {
  const rows = Array.from({ length: RASTER.rows }, (_, row) => rasterRowY(row));
  return (
    <>
      <path
        d={rows.map((y) => `M${RASTER.from - 4} ${y} H${RASTER.to + 4}`).join(' ')}
        stroke="currentColor"
        strokeWidth={1}
        strokeOpacity={0.3}
      />
      <path d={polylinePath(RASTER.trace)} pathLength={1} {...LINE} strokeWidth={2.5} className={drawIn(drawn)} />
      {RASTER_TICKS.map((tick) => {
        const y = rasterRowY(tick.row);
        return (
          <path
            key={`${tick.row}-${tick.x}`}
            data-part="tick"
            d={`M${tick.x} ${y - RASTER.tickHalf} V${y + RASTER.tickHalf}`}
            {...LINE}
            strokeWidth={tick.burst ? 3 : 2.5}
            className={clsx(tick.burst && STRONG, fadeIn(drawn))}
            style={drawDelay(rasterDelay(tick.x))}
          />
        );
      })}
    </>
  );
}

/**
 * The line-art motif beside a project page's heading: circuit traces
 * (Software), meshing gears and a servo (Robotics) or a spike raster
 * (Academics). On first sight its strokes draw in and the gears turn once,
 * all `motion-safe:`; under reduced motion or without IntersectionObserver it
 * is drawn at once and never moves. Decorative (`aria-hidden`), click-through,
 * and hidden in print and forced-colors mode by `.hero-motif` (src/page-hero.css).
 */
export default function HeroMotif({ motif, className }: HeroMotifProps) {
  const [ref, drawn] = useInView<SVGSVGElement>();

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      data-motif={motif}
      data-drawn={drawn ? 'true' : 'false'}
      viewBox={`0 0 ${MOTIF_WIDTH} ${MOTIF_HEIGHT}`}
      width={MOTIF_WIDTH}
      height={MOTIF_HEIGHT}
      fill="none"
      className={clsx('hero-motif text-accent-600 dark:text-accent-400', className)}
    >
      {motif === 'circuit' && <Circuit drawn={drawn} />}
      {motif === 'gears' && <Gears drawn={drawn} />}
      {motif === 'raster' && <Raster drawn={drawn} />}
    </svg>
  );
}
