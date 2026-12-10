import { describe, expect, test } from '@rstest/core';
import {
  CIRCUIT,
  GEARS,
  HERO_ENTER,
  HERO_STAGGER_MS,
  MOTIF_HEIGHT,
  MOTIF_WIDTH,
  RASTER,
  SERVO,
  arcPath,
  fadeIn,
  gearPath,
  heroEnterAfter,
  heroStep,
  heroTurn,
  polar,
  polylinePath,
  radialTicks,
  rasterDelay,
  rasterRowY,
  rasterTicks,
  type Point,
} from '../../src/lib/page-hero';

/** The coordinate pairs of a path made of M, L and Z only. */
function pointsOf(d: string): Point[] {
  const numbers = d.split(/[^0-9.-]+/).filter(Boolean).map(Number);
  const points: Point[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) points.push([numbers[index], numbers[index + 1]]);
  return points;
}

function inViewBox([x, y]: Point, margin = 0): boolean {
  return x >= margin && x <= MOTIF_WIDTH - margin && y >= margin && y <= MOTIF_HEIGHT - margin;
}

describe('header entrance', () => {
  test('is a motion-safe animation', () => {
    expect(HERO_ENTER).toBe('motion-safe:animate-hero-in');
  });

  test('heroEnterAfter delays by whole, non-negative milliseconds', () => {
    expect(heroEnterAfter(150)).toEqual({ animationDelay: '150ms' });
    expect(heroEnterAfter(12.4)).toEqual({ animationDelay: '12ms' });
    expect(heroEnterAfter(-5)).toEqual({ animationDelay: '0ms' });
  });

  test('heroStep puts each part one beat after the one before', () => {
    expect(heroStep(0)).toEqual({ animationDelay: '0ms' });
    expect(heroStep(3)).toEqual({ animationDelay: `${3 * HERO_STAGGER_MS}ms` });
  });

  test('heroTurn sets the start angle and the delay', () => {
    expect(heroTurn(-60, 150)).toEqual({ '--hero-turn': '-60deg', animationDelay: '150ms' });
  });

  test('fadeIn hides a shape before it is shown only under motion-safe', () => {
    const hidden = fadeIn(false).split(' ');
    expect(hidden).toContain('motion-safe:opacity-0');
    expect(hidden).not.toContain('opacity-0');
    const shown = fadeIn(true).split(' ');
    expect(shown).toContain('opacity-100');
    expect(shown).not.toContain('motion-safe:opacity-0');
    for (const token of [...hidden, ...shown].filter((name) => /transition|duration/.test(name))) {
      expect(token.startsWith('motion-safe:')).toBe(true);
    }
  });
});

describe('geometry', () => {
  test('polar measures angles from the right, clockwise on screen, to two decimals', () => {
    expect(polar(10, 20, 5, 0)).toEqual([15, 20]);
    expect(polar(0, 0, 10, 90)).toEqual([0, 10]);
    expect(polar(0, 0, 10, 180)).toEqual([-10, 0]);
    expect(polar(0, 0, 10, 270)).toEqual([0, -10]);
    expect(polar(0, 0, 1, 45)).toEqual([0.71, 0.71]);
  });

  test('polylinePath joins points with straight segments', () => {
    expect(polylinePath([[0, 0], [10, 5], [10.123, 7]])).toBe('M0 0 L10 5 L10.12 7');
    expect(() => polylinePath([[0, 0]])).toThrow(RangeError);
  });

  test('gearPath draws four corners per tooth between the root and the tips', () => {
    const d = gearPath(50, 50, 12, 44, 36);
    expect(d.startsWith('M')).toBe(true);
    expect(d.endsWith(' Z')).toBe(true);
    const points = pointsOf(d);
    expect(points).toHaveLength(48);
    const radii = points.map(([x, y]) => Math.hypot(x - 50, y - 50));
    for (const radius of radii) {
      expect(radius).toBeGreaterThan(35.9);
      expect(radius).toBeLessThan(44.1);
    }
    expect(radii.filter((radius) => radius > 43.9)).toHaveLength(24);
  });

  test('gearPath centres the first tooth on the phase', () => {
    // A tooth centred on 0 degrees has its two tip corners mirrored across the x axis.
    const [, tipA, tipB] = pointsOf(gearPath(0, 0, 8, 30, 22, 0));
    expect(tipA[0]).toBeCloseTo(tipB[0], 1);
    expect(tipA[1]).toBeCloseTo(-tipB[1], 1);
    expect(gearPath(0, 0, 8, 30, 22, 22.5)).not.toBe(gearPath(0, 0, 8, 30, 22, 0));
  });

  test('gearPath refuses gears that cannot be drawn', () => {
    expect(() => gearPath(0, 0, 2, 30, 22)).toThrow(RangeError);
    expect(() => gearPath(0, 0, 7.5, 30, 22)).toThrow(RangeError);
    expect(() => gearPath(0, 0, 8, 22, 30)).toThrow(RangeError);
    expect(() => gearPath(0, 0, 8, 30, 0)).toThrow(RangeError);
  });

  test('arcPath sets the large-arc and sweep flags', () => {
    expect(arcPath(0, 0, 10, 180, 360)).toBe('M-10 0 A10 10 0 0 1 10 0');
    expect(arcPath(0, 0, 10, 0, 270)).toBe('M10 0 A10 10 0 1 1 0 -10');
    expect(arcPath(0, 0, 10, 90, 0)).toBe('M0 10 A10 10 0 0 0 10 0');
  });

  test('radialTicks draws one segment per angle', () => {
    expect(radialTicks(0, 0, 5, 10, [0, 90])).toBe('M5 0 L10 0 M0 5 L0 10');
  });
});

describe('circuit motif', () => {
  const { chip, traces } = CIRCUIT;

  test('every trace starts on the chip edge', () => {
    for (const [[x, y]] of traces) {
      const onSide = (x === chip.x || x === chip.x + chip.size) && y >= chip.y && y <= chip.y + chip.size;
      const onTopOrBottom = (y === chip.y || y === chip.y + chip.size) && x >= chip.x && x <= chip.x + chip.size;
      expect(onSide || onTopOrBottom).toBe(true);
    }
  });

  test('traces bend only at 45 or 90 degrees', () => {
    for (const points of traces) {
      for (let index = 1; index < points.length; index++) {
        const dx = Math.abs(points[index][0] - points[index - 1][0]);
        const dy = Math.abs(points[index][1] - points[index - 1][1]);
        expect(dx === 0 || dy === 0 || dx === dy).toBe(true);
      }
    }
  });

  test('pads sit inside the view box and apart from each other', () => {
    const pads = traces.map((points) => points[points.length - 1]);
    for (const pad of pads) expect(inViewBox(pad, 5)).toBe(true);
    for (let a = 0; a < pads.length; a++) {
      for (let b = a + 1; b < pads.length; b++) {
        expect(Math.hypot(pads[a][0] - pads[b][0], pads[a][1] - pads[b][1])).toBeGreaterThan(10);
      }
    }
  });
});

describe('gears motif', () => {
  const [large, small] = GEARS;

  test('the gears mesh: the tips of each reach the root of the other', () => {
    const distance = Math.hypot(small.cx - large.cx, small.cy - large.cy);
    expect(distance).toBe(large.outer + small.root);
    expect(distance).toBe(large.root + small.outer);
  });

  test('a tooth of the large gear sits in a gap of the small gear on the line between them', () => {
    // Where `angle` falls on a gear, in pitches past its nearest tooth centre (0 is a tooth, 0.5 a gap).
    const pitchOffset = (gear: typeof large, angle: number) =>
      ((((angle - gear.phase) / (360 / gear.teeth)) % 1) + 1) % 1;
    expect(small.cy).toBe(large.cy);
    expect(small.cx).toBeGreaterThan(large.cx);
    expect(pitchOffset(large, 0)).toBe(0);
    expect(pitchOffset(small, 180)).toBe(0.5);
  });

  test('they turn in opposite directions, in the inverse ratio of their teeth', () => {
    expect(large.turn * large.teeth + small.turn * small.teeth).toBe(0);
    expect(Math.sign(large.turn)).toBe(-Math.sign(small.turn));
  });

  test('the gears and the servo stay inside the view box', () => {
    for (const gear of GEARS) {
      expect(inViewBox([gear.cx - gear.outer, gear.cy - gear.outer])).toBe(true);
      expect(inViewBox([gear.cx + gear.outer, gear.cy + gear.outer])).toBe(true);
    }
    const { cx, cy, r, from, to, rest, horn, ticks } = SERVO;
    expect(rest).toBeGreaterThanOrEqual(from);
    expect(rest).toBeLessThanOrEqual(to);
    for (const angle of [from, to, rest, ...ticks]) {
      expect(inViewBox(polar(cx, cy, r, angle))).toBe(true);
      expect(inViewBox(polar(cx, cy, horn, angle))).toBe(true);
    }
  });
});

describe('raster motif', () => {
  const ticks = rasterTicks(RASTER.seed, RASTER);

  test('is deterministic in the seed', () => {
    expect(rasterTicks(RASTER.seed, RASTER)).toEqual(ticks);
    expect(rasterTicks('another seed', RASTER)).not.toEqual(ticks);
  });

  test('every row spikes in the burst column, under the spike of the trace', () => {
    const peak = RASTER.trace.reduce((top, point) => (point[1] < top[1] ? point : top));
    expect(peak[0]).toBe(RASTER.burstX);
    for (let row = 0; row < RASTER.rows; row++) {
      expect(ticks.filter((tick) => tick.row === row && tick.burst).map((tick) => tick.x)).toEqual([RASTER.burstX]);
    }
  });

  test('each row is sorted, within range, spaced and never over-full', () => {
    for (let row = 0; row < RASTER.rows; row++) {
      const xs = ticks.filter((tick) => tick.row === row).map((tick) => tick.x);
      expect(xs.length).toBeGreaterThan(1);
      expect(xs.length).toBeLessThanOrEqual(RASTER.perRow + 1);
      expect([...xs].sort((a, b) => a - b)).toEqual(xs);
      for (let index = 0; index < xs.length; index++) {
        expect(xs[index]).toBeGreaterThanOrEqual(RASTER.from);
        expect(xs[index]).toBeLessThanOrEqual(RASTER.to);
        if (index > 0) expect(xs[index] - xs[index - 1]).toBeGreaterThanOrEqual(RASTER.minGap);
      }
    }
  });

  test('works without a burst column', () => {
    const plain = rasterTicks('plain', { rows: 2, perRow: 3, from: 0, to: 100, minGap: 5 });
    expect(plain.some((tick) => tick.burst)).toBe(false);
    expect(plain.filter((tick) => tick.row === 0).length).toBeLessThanOrEqual(3);
  });

  test('rows and trace stay inside the view box', () => {
    expect(inViewBox([0, rasterRowY(0) - RASTER.tickHalf])).toBe(true);
    expect(inViewBox([0, rasterRowY(RASTER.rows - 1) + RASTER.tickHalf])).toBe(true);
    for (const point of RASTER.trace) expect(inViewBox(point)).toBe(true);
  });

  test('ticks appear left to right', () => {
    expect(rasterDelay(0)).toBe(300);
    expect(rasterDelay(MOTIF_WIDTH)).toBe(1200);
    expect(rasterDelay(100)).toBeLessThan(rasterDelay(200));
  });
});
