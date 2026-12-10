import clsx from 'clsx';
import type { CSSProperties } from 'react';
import { createRandom, hashSeed } from './project-art';

/**
 * Page hero touches: the staggered entrance every page header shares, and the
 * line-art motif drawn beside the heading on the project pages (circuit traces
 * for Software, meshing gears and a servo for Robotics, a spike raster for
 * Academics). Everything here is pure; `HeroMotif` and `PageHeader` draw it.
 */

/** The entrance each part of a header plays (keyframes `hero-in` in src/styles.css). Motion-safe only. */
export const HERO_ENTER = 'motion-safe:animate-hero-in';

/** The beat between two parts of a page header's entrance. */
export const HERO_STAGGER_MS = 80;

/** Starts a part's entrance `ms` after the page appears. */
export function heroEnterAfter(ms: number): CSSProperties {
  return { animationDelay: `${Math.max(0, Math.round(ms))}ms` };
}

/** The entrance delay of a header's `step`-th part (0 enters first). */
export function heroStep(step: number): CSSProperties {
  return heroEnterAfter(step * HERO_STAGGER_MS);
}

/** Starts the one-off `hero-turn` (src/page-hero.css) `degrees` away from rest, after `delayMs`. */
export function heroTurn(degrees: number, delayMs: number): CSSProperties {
  return { '--hero-turn': `${degrees}deg`, animationDelay: `${delayMs}ms` } as CSSProperties;
}

/** Delays a stroke's draw-in or a shape's fade-in (both are transitions). */
export function drawDelay(ms: number): CSSProperties {
  return { transitionDelay: `${ms}ms` };
}

/**
 * Classes for a shape that fades in once `shown` is true. It is hidden until
 * then only under `motion-safe:`, so under reduced motion it is always there.
 */
export function fadeIn(shown: boolean): string {
  return clsx(
    'motion-safe:transition-opacity motion-safe:duration-500',
    shown ? 'opacity-100' : 'motion-safe:opacity-0',
  );
}

export const HERO_MOTIFS = ['circuit', 'gears', 'raster'] as const;
export type HeroMotifName = (typeof HERO_MOTIFS)[number];

/** Every motif is drawn in this view box. */
export const MOTIF_WIDTH = 240;
export const MOTIF_HEIGHT = 160;

export type Point = [number, number];

/** Two decimals, and never -0, so paths stay short and stable. */
function round(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 ? 0 : rounded;
}

/** The point `r` from (cx, cy) at `degrees` (0 is to the right, clockwise on screen). */
export function polar(cx: number, cy: number, r: number, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  return [round(cx + r * Math.cos(radians)), round(cy + r * Math.sin(radians))];
}

/** Straight segments through `points`: `M x y L x y ...`. */
export function polylinePath(points: readonly Point[]): string {
  if (points.length < 2) throw new RangeError('A path needs at least two points.');
  return points.map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${round(x)} ${round(y)}`).join(' ');
}

/**
 * A closed gear outline around (cx, cy): `teeth` flat-topped teeth reaching
 * `outer`, with the root circle at `root`. The first tooth is centred on
 * `phaseDegrees`.
 */
export function gearPath(
  cx: number,
  cy: number,
  teeth: number,
  outer: number,
  root: number,
  phaseDegrees = 0,
): string {
  if (!Number.isInteger(teeth) || teeth < 3) throw new RangeError('A gear needs at least three whole teeth.');
  if (!(root > 0 && root < outer)) throw new RangeError('The root circle must lie inside the tips.');
  const pitch = 360 / teeth;
  const points: Point[] = [];
  for (let tooth = 0; tooth < teeth; tooth++) {
    const centre = phaseDegrees + tooth * pitch;
    points.push(
      polar(cx, cy, root, centre - 0.3 * pitch),
      polar(cx, cy, outer, centre - 0.15 * pitch),
      polar(cx, cy, outer, centre + 0.15 * pitch),
      polar(cx, cy, root, centre + 0.3 * pitch),
    );
  }
  return `${polylinePath(points)} Z`;
}

/** A circular arc from `fromDegrees` to `toDegrees` (clockwise on screen when `to` is larger). */
export function arcPath(cx: number, cy: number, r: number, fromDegrees: number, toDegrees: number): string {
  const [sx, sy] = polar(cx, cy, r, fromDegrees);
  const [ex, ey] = polar(cx, cy, r, toDegrees);
  const large = Math.abs(toDegrees - fromDegrees) > 180 ? 1 : 0;
  const sweep = toDegrees > fromDegrees ? 1 : 0;
  return `M${sx} ${sy} A${r} ${r} 0 ${large} ${sweep} ${ex} ${ey}`;
}

/** One short radial line per angle, between `inner` and `outer`, as a single path. */
export function radialTicks(cx: number, cy: number, inner: number, outer: number, angles: readonly number[]): string {
  return angles.map((angle) => polylinePath([polar(cx, cy, inner, angle), polar(cx, cy, outer, angle)])).join(' ');
}

// --- Software: circuit traces running out from a chip ---------------------

export type CircuitMotif = {
  /** The chip, a square with its top-left corner at (x, y). */
  chip: { x: number; y: number; size: number };
  /** `</>` drawn on the chip. */
  glyph: string;
  /** Each trace starts on the chip's edge, bends only at 45 or 90 degrees and ends in a pad. */
  traces: Point[][];
};

export const CIRCUIT: CircuitMotif = {
  chip: { x: 96, y: 56, size: 48 },
  glyph: 'M112 72 L104 80 L112 88 M128 72 L136 80 L128 88 M123 70 L117 90',
  traces: [
    [[96, 68], [70, 68], [54, 52], [20, 52]],
    [[96, 80], [30, 80]],
    [[96, 92], [76, 92], [60, 108], [60, 140]],
    [[108, 56], [108, 40], [92, 24], [48, 24]],
    [[120, 56], [120, 36], [136, 20], [176, 20]],
    [[144, 68], [168, 68], [184, 52], [222, 52]],
    [[144, 92], [172, 92], [188, 108], [224, 108]],
    [[132, 104], [132, 128], [148, 144], [200, 144]],
  ],
};

// --- Robotics: two meshing gears and a servo dial -------------------------

export type Gear = {
  cx: number;
  cy: number;
  teeth: number;
  outer: number;
  root: number;
  /** Where the first tooth is centred, in degrees. */
  phase: number;
  /** Radius of the hub ring. */
  hub: number;
  /** Degrees away from rest that the gear starts its one turn from. */
  turn: number;
};

/**
 * The large gear's tooth at 0 degrees sits in the small gear's gap at 180
 * degrees. Their turns are in the inverse ratio of their teeth and in
 * opposite directions, so they stay meshed while they turn.
 */
export const GEARS: Gear[] = [
  { cx: 84, cy: 96, teeth: 12, outer: 44, root: 36, phase: 0, hub: 10, turn: -60 },
  { cx: 150, cy: 96, teeth: 8, outer: 30, root: 22, phase: 22.5, hub: 7, turn: 90 },
];

/** A servo: a dial from `from` to `to` degrees whose horn sweeps once from `from` to `rest`. */
export const SERVO = {
  cx: 204,
  cy: 52,
  r: 26,
  from: 200,
  to: 340,
  rest: 305,
  horn: 20,
  ticks: [200, 235, 270, 305, 340],
};

// --- Academics: a spike raster under one neuron's membrane trace ----------

export const RASTER = {
  seed: 'academics-hero',
  rows: 5,
  /** Random spikes per row, besides the burst. */
  perRow: 6,
  from: 16,
  to: 224,
  minGap: 10,
  /** Every row fires here, under the trace's spike. */
  burstX: 150,
  firstRowY: 62,
  rowGap: 20,
  /** Half the height of one spike tick. */
  tickHalf: 7,
  /** The membrane potential: at rest, then one action potential at `burstX`. */
  trace: [[12, 34], [140, 34], [145, 30], [150, 10], [156, 46], [161, 34], [228, 34]] as Point[],
};

export type RasterOptions = {
  rows: number;
  perRow: number;
  from: number;
  to: number;
  minGap: number;
  /** A column where every row spikes. */
  burstX?: number;
};

export type RasterTick = { row: number; x: number; burst: boolean };

/**
 * Spike times for a raster, deterministic in `seed`: up to `perRow` ticks per
 * row in [from, to], at least `minGap` apart, plus the burst column when
 * given. Each row comes back sorted by x.
 */
export function rasterTicks(seed: string, options: RasterOptions): RasterTick[] {
  const { rows, perRow, from, to, minGap, burstX } = options;
  const random = createRandom(hashSeed(seed));
  const ticks: RasterTick[] = [];
  for (let row = 0; row < rows; row++) {
    const xs: number[] = burstX === undefined ? [] : [burstX];
    const wanted = xs.length + perRow;
    for (let attempt = 0; xs.length < wanted && attempt < perRow * 20; attempt++) {
      const x = Math.round(from + random() * (to - from));
      if (xs.every((other) => Math.abs(other - x) >= minGap)) xs.push(x);
    }
    xs.sort((a, b) => a - b);
    for (const x of xs) ticks.push({ row, x, burst: x === burstX });
  }
  return ticks;
}

/** The y of a raster row's centre line. */
export function rasterRowY(row: number): number {
  return RASTER.firstRowY + row * RASTER.rowGap;
}

/** Ticks appear left to right, as if the raster were being recorded. */
export function rasterDelay(x: number): number {
  return Math.round(300 + (x / MOTIF_WIDTH) * 900);
}
