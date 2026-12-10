import { afterEach, describe, expect, test } from '@rstest/core';
import {
  SPARK_DISTANCE,
  SPARK_GAP_MS,
  hasFinePointer,
  shouldSpark,
  sparkDrift,
  sparksAllowed,
} from '../../src/lib/sparks';

const originalMatchMedia = window.matchMedia;

/** matchMedia that matches exactly the given queries. */
function stubMedia(matching: string[]) {
  window.matchMedia = ((query: string) => ({
    matches: matching.includes(query),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

describe('shouldSpark', () => {
  test('the first move always sparks', () => {
    expect(shouldSpark(null, { x: 0, y: 0, t: 0 })).toBe(true);
  });

  test('needs both a pause and some distance since the last spark', () => {
    const last = { x: 0, y: 0, t: 0 };
    expect(shouldSpark(last, { x: 100, y: 0, t: SPARK_GAP_MS - 1 })).toBe(false);
    expect(shouldSpark(last, { x: SPARK_DISTANCE - 1, y: 0, t: 1000 })).toBe(false);
    expect(shouldSpark(last, { x: SPARK_DISTANCE, y: 0, t: SPARK_GAP_MS })).toBe(true);
  });
});

describe('sparkDrift', () => {
  test('is a short hop, the same for the same random numbers', () => {
    for (const value of [0, 0.25, 0.5, 0.75, 0.999]) {
      const { dx, dy } = sparkDrift(() => value);
      expect(Math.abs(dx)).toBeLessThanOrEqual(16);
      expect(dy).toBeGreaterThanOrEqual(-10);
      expect(dy).toBeLessThanOrEqual(22);
      expect(sparkDrift(() => value)).toEqual({ dx, dy });
    }
  });
});

describe('sparksAllowed', () => {
  test('is off without matchMedia', () => {
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(hasFinePointer()).toBe(false);
    expect(sparksAllowed()).toBe(false);
  });

  test('needs a fine pointer', () => {
    stubMedia([]);
    expect(sparksAllowed()).toBe(false);
    stubMedia(['(pointer: fine)']);
    expect(sparksAllowed()).toBe(true);
  });

  test('is off under reduced motion', () => {
    stubMedia(['(pointer: fine)', '(prefers-reduced-motion: reduce)']);
    expect(sparksAllowed()).toBe(false);
  });
});
