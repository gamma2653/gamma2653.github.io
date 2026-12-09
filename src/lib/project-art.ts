import type { ProjectCategory } from '../data/projects';

/**
 * Generative card art for projects without screenshots.
 *
 * `projectArt(seed, category)` is pure and deterministic: the same seed and
 * category always give the same shapes, so a project keeps its look. Each
 * category has its own family, drawn in a 160x90 (16:9) box:
 *
 * - academics: a spike raster with the top neuron's membrane potential
 * - robotics: circuit traces behind a three-link robot arm
 * - software: an indented code outline beside a layered dependency graph
 *
 * Shapes carry a tone and a paint, never a colour; `ProjectArt` draws them
 * in currentColor so they follow the theme.
 */

export const ART_WIDTH = 160;
export const ART_HEIGHT = 90;
/** Hard cap on the elements one piece of art may draw. */
export const MAX_SHAPES = 40;

export type ArtFamily = 'raster' | 'circuit' | 'graph';

export const ART_FAMILIES: Record<ProjectCategory, ArtFamily> = {
  academics: 'raster',
  robotics: 'circuit',
  software: 'graph',
};

/** The family drawn for a category without one of its own, so an unknown category never breaks a page. */
export const FALLBACK_FAMILY: ArtFamily = 'graph';

/** faint: background texture; soft: structure; strong: the focal motif. */
export type ArtTone = 'faint' | 'soft' | 'strong';

/** stroke: a line; fill: a solid shape; outline: a stroked shape filled with the panel colour. */
export type ArtPaint = 'stroke' | 'fill' | 'outline';

type ShapeStyle = {
  tone: ArtTone;
  paint: ArtPaint;
  /** Pulses while the card is hovered (motion permitting). */
  pulse?: boolean;
  /**
   * Background detail, left out of the small glyph: strokes do not shrink with
   * the drawing, so at glyph size it would weigh as much as the focal motif.
   */
  texture?: boolean;
};

export type ArtShape =
  | (ShapeStyle & { kind: 'path'; d: string })
  | (ShapeStyle & { kind: 'circle'; cx: number; cy: number; r: number })
  | (ShapeStyle & { kind: 'rect'; x: number; y: number; width: number; height: number });

export type ProjectArt = {
  family: ArtFamily;
  shapes: ArtShape[];
};

type Random = () => number;

/** FNV-1a: a string to an unsigned 32-bit seed. */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: a small seeded PRNG returning numbers in [0, 1). */
export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const between = (random: Random, min: number, max: number) => min + random() * (max - min);
/** An integer in [min, max], both included. */
const intBetween = (random: Random, min: number, max: number) => min + Math.floor(random() * (max - min + 1));
/** One decimal place keeps the markup small. */
const round = (value: number) => Math.round(value * 10) / 10;
const pt = (x: number, y: number) => `${round(x)} ${round(y)}`;

function shuffle<T>(random: Random, items: T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

/** Sorted, keeping only times at least `gap` after the previous one kept. */
function spaced(times: number[], gap: number): number[] {
  const kept: number[] = [];
  for (const time of [...times].sort((a, b) => a - b)) {
    if (kept.length === 0 || time - kept[kept.length - 1] >= gap) kept.push(time);
  }
  return kept;
}

// --- Academics: spike raster ---------------------------------------------------

const RASTER_ROWS = 5;
const REST = 32;
const THRESHOLD = 16;
const PEAK = 6;

/**
 * The membrane potential of a neuron that fires at `spikes`: it charges from
 * rest toward threshold (fast, then slower), spikes, and resets. After the last
 * spike it charges toward a spike that would come past the right edge.
 */
function membrane(random: Random, spikes: number[]): string {
  const left = 8;
  const right = ART_WIDTH - 8;
  const step = 4;
  const full = 1 - Math.exp(-3);
  const points = [`M${pt(left, REST)}`];
  let start = left;
  for (const spike of [...spikes, right + 40]) {
    const end = Math.min(spike, right);
    for (let x = start + step; x < end; x += step) {
      const charge = (1 - Math.exp((-3 * (x - start)) / (spike - start))) / full;
      points.push(`L${pt(x, REST - charge * (REST - THRESHOLD) + between(random, -0.7, 0.7))}`);
    }
    if (spike > right) break;
    points.push(`L${pt(spike, THRESHOLD)}L${pt(spike, PEAK)}L${pt(spike + 1.2, REST + 2)}`);
    start = spike + 1.2;
  }
  return points.join('');
}

function raster(random: Random): ArtShape[] {
  const left = 14;
  const right = ART_WIDTH - 8;
  const top = 46;
  const rowGap = 8.5;
  const tick = 3;
  // A moment most of the population fires together.
  const burst = between(random, 50, 120);
  const shapes: ArtShape[] = [
    {
      kind: 'rect',
      x: round(burst - 5),
      y: top - 6,
      width: 10,
      height: (RASTER_ROWS - 1) * rowGap + 12,
      tone: 'faint',
      paint: 'fill',
      pulse: true,
    },
    { kind: 'path', d: `M8 ${THRESHOLD}H${right}`, tone: 'faint', paint: 'stroke', texture: true },
  ];

  let recorded: number[] = [];
  for (let row = 0; row < RASTER_ROWS; row++) {
    const y = top + row * rowGap;
    const meanGap = between(random, 8, 24);
    const times: number[] = [];
    for (let x = left + between(random, 0, meanGap); x < right; x += between(random, 0.4, 1.6) * meanGap) {
      times.push(x);
    }
    if (random() < 0.75) times.push(burst + between(random, -2.5, 2.5));
    const spikes = spaced(times, 4).slice(0, 10);
    const focal = row === 0;
    if (focal) recorded = spikes;

    shapes.push({
      kind: 'circle',
      cx: 8,
      cy: y,
      r: 1.8,
      tone: focal ? 'strong' : 'soft',
      paint: focal ? 'fill' : 'outline',
    });
    shapes.push({
      kind: 'path',
      d: spikes.map((x) => `M${pt(x, y - tick)}V${round(y + tick)}`).join(''),
      tone: focal ? 'strong' : 'soft',
      paint: 'stroke',
      pulse: focal,
    });
  }

  shapes.push({ kind: 'path', d: membrane(random, recorded), tone: 'soft', paint: 'stroke' });
  return shapes;
}

// --- Robotics: circuit traces and a linkage ------------------------------------

function circuit(random: Random): ArtShape[] {
  const shapes: ArtShape[] = [];
  const grid = 8;
  const lanes = shuffle(
    random,
    Array.from({ length: 10 }, (_, index) => (index + 1) * grid),
  );
  const traces = intBetween(random, 5, 7);

  for (let trace = 0; trace < traces; trace++) {
    let x = between(random, 4, 20);
    let y = lanes[trace];
    const startX = x;
    const startY = y;
    const end = between(random, 70, ART_WIDTH - 14);
    const d = [`M${pt(x, y)}`];
    while (x < end) {
      x = Math.min(end, x + between(random, 12, 40));
      d.push(`H${round(x)}`);
      if (x >= end) break;
      const down = y <= 2 * grid ? true : y >= ART_HEIGHT - 2 * grid ? false : random() < 0.5;
      x += grid;
      y += down ? grid : -grid;
      d.push(`L${pt(x, y)}`);
    }
    // The other traces are texture, and so are their pads: a pad without its trace is a stray dot.
    const live = trace === 0;
    const texture = !live;
    shapes.push({
      kind: 'path',
      d: d.join(''),
      tone: live ? 'soft' : 'faint',
      paint: 'stroke',
      pulse: live,
      texture,
    });
    shapes.push({ kind: 'circle', cx: round(startX), cy: startY, r: 1.4, tone: 'soft', paint: 'fill', texture });
    shapes.push({
      kind: 'circle',
      cx: round(x),
      cy: y,
      r: 2.4,
      tone: 'soft',
      paint: 'outline',
      pulse: live,
      texture,
    });
  }

  // A three-link arm: shoulder, elbow, wrist, and a gripper at the tip.
  const lengths = [between(random, 24, 32), between(random, 18, 26), between(random, 6, 9)];
  const first = between(random, -2.0, -1.15);
  const second = first + between(random, 0.6, 1.3);
  const third = second + between(random, 0.3, 0.9);
  const relative = [{ x: 0, y: 0 }];
  [first, second, third].forEach((angle, index) => {
    const previous = relative[index];
    relative.push({
      x: previous.x + lengths[index] * Math.cos(angle),
      y: previous.y + lengths[index] * Math.sin(angle),
    });
  });
  const xs = relative.map((point) => point.x);
  const baseX = between(random, Math.max(60, 10 - Math.min(...xs)), ART_WIDTH - 10 - Math.max(...xs));
  const baseY = ART_HEIGHT - 8;
  const [base, elbow, wrist, tip] = relative.map((point) => ({ x: baseX + point.x, y: baseY + point.y }));
  const jaw = (turn: number) => pt(tip.x + 5 * Math.cos(third + turn), tip.y + 5 * Math.sin(third + turn));

  shapes.push({ kind: 'rect', x: round(base.x - 8), y: baseY, width: 16, height: 4, tone: 'soft', paint: 'fill' });
  shapes.push({
    kind: 'path',
    d:
      `M${pt(base.x, base.y)}L${pt(elbow.x, elbow.y)}L${pt(wrist.x, wrist.y)}L${pt(tip.x, tip.y)}` +
      `M${jaw(-0.5)}L${pt(tip.x, tip.y)}L${jaw(0.5)}`,
    tone: 'strong',
    paint: 'stroke',
  });
  for (const joint of [base, elbow, wrist]) {
    shapes.push({
      kind: 'circle',
      cx: round(joint.x),
      cy: round(joint.y),
      r: 2.6,
      tone: 'strong',
      paint: 'outline',
      pulse: true,
    });
  }
  return shapes;
}

// --- Software: code outline and dependency graph --------------------------------

type GraphNode = { x: number; y: number; parents: number[] };

const GRAPH_LEFT = 80;
const GRAPH_WIDTH = 72;
const LAYER_Y = [14, 36, 58, 78];

function graph(random: Random): ArtShape[] {
  const shapes: ArtShape[] = [];

  // An indented outline, like an editor minimap.
  const lines = intBetween(random, 6, 8);
  let level = 0;
  for (let line = 0; line < lines; line++) {
    if (line > 0) level = Math.max(0, Math.min(3, level + intBetween(random, -1, 1)));
    shapes.push({
      kind: 'rect',
      x: 10 + level * 6,
      y: 10.5 + line * 9,
      width: round(between(random, 8, 48 - level * 6)),
      height: 3,
      tone: 'faint',
      paint: 'fill',
    });
  }

  const counts = [1, intBetween(random, 2, 3), intBetween(random, 2, 4), intBetween(random, 1, 3)];
  const layers: GraphNode[][] = counts.map((count, depth) =>
    Array.from({ length: count }, (_, index) => ({
      x: GRAPH_LEFT + ((index + 0.5) * GRAPH_WIDTH) / count + between(random, -3, 3),
      y: LAYER_Y[depth] + between(random, -2, 2),
      parents: [],
    })),
  );
  for (let depth = 1; depth < layers.length; depth++) {
    const above = layers[depth - 1].length;
    for (const node of layers[depth]) {
      const parent = Math.floor(random() * above);
      node.parents.push(parent);
      if (above > 1 && random() < 0.35) {
        node.parents.push((parent + 1 + Math.floor(random() * (above - 1))) % above);
      }
    }
  }

  const edge = (from: GraphNode, to: GraphNode) => {
    const middle = (from.y + to.y) / 2;
    return `M${pt(from.x, from.y)}C${pt(from.x, middle)} ${pt(to.x, middle)} ${pt(to.x, to.y)}`;
  };
  const edges = layers
    .slice(1)
    .flatMap((layer, index) => layer.flatMap((node) => node.parents.map((parent) => edge(layers[index][parent], node))));
  shapes.push({ kind: 'path', d: edges.join(''), tone: 'soft', paint: 'stroke' });

  // One highlighted path: from a leaf up through first parents to the root.
  let depth = layers.length - 1;
  let node = layers[depth][Math.floor(random() * layers[depth].length)];
  const chain = new Set<GraphNode>([node]);
  const highlighted: string[] = [];
  while (depth > 0) {
    const parent = layers[depth - 1][node.parents[0]];
    highlighted.unshift(edge(parent, node));
    node = parent;
    depth--;
    chain.add(node);
  }
  shapes.push({ kind: 'path', d: highlighted.join(''), tone: 'strong', paint: 'stroke', pulse: true });

  for (const layer of layers) {
    for (const each of layer) {
      const onPath = chain.has(each);
      shapes.push({
        kind: 'circle',
        cx: round(each.x),
        cy: round(each.y),
        r: 3.2,
        tone: onPath ? 'strong' : 'soft',
        paint: onPath ? 'fill' : 'outline',
        pulse: onPath,
      });
    }
  }
  return shapes;
}

const DRAW: Record<ArtFamily, (random: Random) => ArtShape[]> = { raster, circuit, graph };

/** The art for one project: deterministic in `seed` (use the project id) and `category`. */
export function projectArt(seed: string, category: ProjectCategory): ProjectArt {
  const family = (ART_FAMILIES as Partial<Record<string, ArtFamily>>)[category] ?? FALLBACK_FAMILY;
  const random = createRandom(hashSeed(`${family}:${seed}`));
  return { family, shapes: DRAW[family](random).slice(0, MAX_SHAPES) };
}
