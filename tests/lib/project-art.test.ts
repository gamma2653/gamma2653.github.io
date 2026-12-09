import { expect, test, describe } from '@rstest/core';
import { projects, type ProjectCategory } from '../../src/data/projects';
import {
  ART_FAMILIES,
  ART_HEIGHT,
  ART_WIDTH,
  FALLBACK_FAMILY,
  MAX_SHAPES,
  createRandom,
  hashSeed,
  projectArt,
  type ArtShape,
} from '../../src/lib/project-art';

const CATEGORIES: ProjectCategory[] = ['software', 'robotics', 'academics'];
const SEEDS = Array.from({ length: 150 }, (_, index) => `seed-${index}`);

/**
 * The x and y coordinates of a path, read command by command. Only the absolute
 * commands the generator writes are understood; anything else returns null.
 */
function pathCoordinates(d: string): { xs: number[]; ys: number[] } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  let command = '';
  let pair: number[] = [];
  for (const token of d.match(/[A-Za-z]|-?\d+(?:\.\d+)?/g) ?? []) {
    if (/^[A-Za-z]$/.test(token)) {
      if (!'MLCHV'.includes(token) || pair.length > 0) return null;
      command = token;
      continue;
    }
    const value = Number(token);
    if (command === 'H') xs.push(value);
    else if (command === 'V') ys.push(value);
    else if (command === '') return null;
    else {
      pair.push(value);
      if (pair.length === 2) {
        xs.push(pair[0]);
        ys.push(pair[1]);
        pair = [];
      }
    }
  }
  return pair.length === 0 ? { xs, ys } : null;
}

/** The generator's own rounding to one decimal place. */
const round = (value: number) => Math.round(value * 10) / 10;
const FEW_SEEDS = SEEDS.slice(0, 20);

function inBounds(shape: ArtShape): boolean {
  switch (shape.kind) {
    case 'path': {
      const coordinates = pathCoordinates(shape.d);
      return (
        coordinates !== null &&
        coordinates.xs.every((x) => x >= 0 && x <= ART_WIDTH) &&
        coordinates.ys.every((y) => y >= 0 && y <= ART_HEIGHT)
      );
    }
    case 'circle':
      return (
        shape.cx - shape.r >= 0 &&
        shape.cx + shape.r <= ART_WIDTH &&
        shape.cy - shape.r >= 0 &&
        shape.cy + shape.r <= ART_HEIGHT
      );
    case 'rect':
      return shape.x >= 0 && shape.y >= 0 && shape.x + shape.width <= ART_WIDTH && shape.y + shape.height <= ART_HEIGHT;
  }
}

describe('hashSeed', () => {
  test('is a stable unsigned 32-bit hash', () => {
    expect(hashSeed('campaign-master')).toBe(hashSeed('campaign-master'));
    expect(hashSeed('a')).not.toBe(hashSeed('b'));
    // FNV-1a 32-bit test vectors: a change to the hash would change every project's art.
    expect(hashSeed('')).toBe(0x811c9dc5);
    expect(hashSeed('a')).toBe(0xe40c292c);
    for (const seed of SEEDS) {
      const hash = hashSeed(seed);
      expect(Number.isInteger(hash)).toBe(true);
      expect(hash).toBeGreaterThanOrEqual(0);
      expect(hash).toBeLessThan(2 ** 32);
    }
  });
});

describe('createRandom', () => {
  test('repeats its sequence for a seed and stays in [0, 1)', () => {
    const first = createRandom(42);
    const second = createRandom(42);
    const values = Array.from({ length: 50 }, () => first());
    expect(Array.from({ length: 50 }, () => second())).toEqual(values);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
    expect(createRandom(43)()).not.toBe(createRandom(42)());
  });

  test('is mulberry32: pinned first output for seed 1', () => {
    expect(createRandom(1)()).toBe(0xa087eaf3 / 2 ** 32);
  });
});

describe('projectArt', () => {
  test('gives each category its own family', () => {
    expect(ART_FAMILIES).toEqual({ academics: 'raster', robotics: 'circuit', software: 'graph' });
    for (const category of CATEGORIES) {
      expect(projectArt('sample', category).family).toBe(ART_FAMILIES[category]);
    }
  });

  test('is deterministic', () => {
    for (const category of CATEGORIES) {
      expect(projectArt('sample', category)).toEqual(projectArt('sample', category));
    }
  });

  test('is seeded from "<family>:<seed>" and keeps its draw order (a change here would redraw every project)', () => {
    for (const seed of FEW_SEEDS) {
      // Raster: the first draw places the burst band.
      const raster = createRandom(hashSeed(`raster:${seed}`));
      const burst = 50 + raster() * (120 - 50);
      expect(projectArt(seed, 'academics').shapes[0]).toMatchObject({ kind: 'rect', x: round(burst - 5) });

      // Graph: the first draw is the number of lines in the code outline.
      const graph = createRandom(hashSeed(`graph:${seed}`));
      const lines = 6 + Math.floor(graph() * 3);
      expect(projectArt(seed, 'software').shapes.filter((shape) => shape.kind === 'rect')).toHaveLength(lines);

      // Circuit: nine draws shuffle the lanes, the next is the trace count, the next the first trace's start.
      const circuit = createRandom(hashSeed(`circuit:${seed}`));
      const lanes = Array.from({ length: 10 }, (_, index) => (index + 1) * 8);
      for (let index = lanes.length - 1; index > 0; index--) {
        const other = Math.floor(circuit() * (index + 1));
        [lanes[index], lanes[other]] = [lanes[other], lanes[index]];
      }
      const traces = 5 + Math.floor(circuit() * 3);
      const startX = 4 + circuit() * (20 - 4);
      const { shapes } = projectArt(seed, 'robotics');
      const paths = shapes.filter((shape) => shape.kind === 'path');
      // Every trace is a path, plus one for the arm.
      expect(paths).toHaveLength(traces + 1);
      expect(shapes[0].kind === 'path' && shapes[0].d.startsWith(`M${round(startX)} ${lanes[0]}H`)).toBe(true);
    }
  });

  test('draws the fallback family for a category without art of its own', () => {
    const unknown = 'games' as ProjectCategory;
    const art = projectArt('sample', unknown);
    expect(art.family).toBe(FALLBACK_FAMILY);
    expect(art.shapes.length).toBeGreaterThan(0);
    expect(projectArt('sample', unknown)).toEqual(art);
  });

  test('different seeds give different art', () => {
    for (const category of CATEGORIES) {
      const drawn = new Set(SEEDS.map((seed) => JSON.stringify(projectArt(seed, category).shapes)));
      expect(drawn.size).toBe(SEEDS.length);
    }
  });

  test('every project on the site gets art of its own', () => {
    const drawn = new Set(projects.map((project) => JSON.stringify(projectArt(project.id, project.category).shapes)));
    expect(drawn.size).toBe(projects.length);
  });

  test('stays inside the view box and under the element cap, with a focal motif and a pulse', () => {
    for (const category of CATEGORIES) {
      for (const seed of SEEDS) {
        const { shapes } = projectArt(seed, category);
        expect(shapes.length).toBeGreaterThan(0);
        expect(shapes.length).toBeLessThanOrEqual(MAX_SHAPES);
        expect(shapes.filter((shape) => !inBounds(shape))).toEqual([]);
        expect(shapes.some((shape) => shape.tone === 'strong')).toBe(true);
        expect(shapes.some((shape) => shape.pulse)).toBe(true);
        expect(shapes.filter((shape) => shape.kind === 'path' && shape.d === '')).toEqual([]);
      }
    }
  });

  test('texture is background only: faint or soft, never focal, never pulsing', () => {
    for (const category of CATEGORIES) {
      for (const seed of SEEDS) {
        for (const shape of projectArt(seed, category).shapes.filter((each) => each.texture)) {
          expect(shape.tone).not.toBe('strong');
          expect(shape.pulse).toBeFalsy();
        }
      }
    }
  });

  test('texture is the threshold line, the background traces with their pads, and nothing in the graph', () => {
    for (const seed of SEEDS) {
      const raster = projectArt(seed, 'academics').shapes.filter((shape) => shape.texture);
      expect(raster).toEqual([expect.objectContaining({ kind: 'path', d: expect.stringMatching(/^M8 16H/) })]);

      const circuit = projectArt(seed, 'robotics').shapes;
      const traces = circuit.filter((shape) => shape.kind === 'path' && shape.tone !== 'strong').length;
      const texture = circuit.filter((shape) => shape.texture);
      // Every trace but the live one, each with its two pads.
      expect(texture).toHaveLength((traces - 1) * 3);
      expect(texture.filter((shape) => shape.kind === 'path').every((shape) => shape.tone === 'faint')).toBe(true);

      expect(projectArt(seed, 'software').shapes.filter((shape) => shape.texture)).toEqual([]);
    }
  });

  test('academics draws a spike raster: one neuron per row and spike ticks', () => {
    for (const seed of SEEDS) {
      const { shapes } = projectArt(seed, 'academics');
      const somata = shapes.filter((shape) => shape.kind === 'circle');
      expect(somata).toHaveLength(5);
      expect(somata.every((shape) => shape.kind === 'circle' && shape.cx === 8)).toBe(true);
      const ticks = shapes.filter((shape) => shape.kind === 'path' && shape.tone === 'strong');
      expect(ticks).toHaveLength(1);
      expect(ticks[0].kind === 'path' && /^M[\d. ]+V/.test(ticks[0].d)).toBe(true);
    }
  });

  test('robotics draws circuit traces and one arm on a base', () => {
    for (const seed of SEEDS) {
      const { shapes } = projectArt(seed, 'robotics');
      expect(shapes.filter((shape) => shape.kind === 'rect')).toHaveLength(1);
      expect(shapes.filter((shape) => shape.kind === 'path' && shape.tone === 'strong')).toHaveLength(1);
      const joints = shapes.filter((shape) => shape.kind === 'circle' && shape.tone === 'strong');
      expect(joints).toHaveLength(3);
      const traces = shapes.filter((shape) => shape.kind === 'path' && shape.tone !== 'strong');
      expect(traces.length).toBeGreaterThanOrEqual(5);
      expect(traces.length).toBeLessThanOrEqual(7);
    }
  });

  test('software draws a code outline left of a dependency graph', () => {
    for (const seed of SEEDS) {
      const { shapes } = projectArt(seed, 'software');
      const lines = shapes.filter((shape) => shape.kind === 'rect');
      expect(lines.length).toBeGreaterThanOrEqual(6);
      expect(lines.length).toBeLessThanOrEqual(8);
      expect(lines.every((shape) => shape.kind === 'rect' && shape.x + shape.width < 80)).toBe(true);
      const nodes = shapes.filter((shape) => shape.kind === 'circle');
      expect(nodes.length).toBeGreaterThanOrEqual(6);
      expect(nodes.every((shape) => shape.kind === 'circle' && shape.cx >= 76)).toBe(true);
      // The highlighted path runs root to leaf: one node per layer.
      expect(nodes.filter((shape) => shape.tone === 'strong')).toHaveLength(4);
    }
  });
});
