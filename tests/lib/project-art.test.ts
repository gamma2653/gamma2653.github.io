import { expect, test, describe } from '@rstest/core';
import { projects, type ProjectCategory } from '../../src/data/projects';
import {
  ART_FAMILIES,
  ART_HEIGHT,
  ART_WIDTH,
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
