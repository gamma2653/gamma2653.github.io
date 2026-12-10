import { describe, expect, test } from '@rstest/core';
import {
  applyCardSpotlight,
  CARD_SPOTLIGHT_VARS,
  CARD_TILT_MAX_DEG,
  CARD_TILT_REFERENCE_PX,
  cardSpotlight,
  isFocusVisible,
  spotlightAtFocus,
  spotlightAtPointer,
  type CardRect,
} from '../../src/lib/card-spotlight';

const card: CardRect = { left: 100, top: 50, width: 300, height: 200 };

/** A detached element whose box is `rect`, as jsdom lays nothing out. */
function elementAt(rect: CardRect): HTMLElement {
  const element = document.createElement('div');
  element.getBoundingClientRect = () =>
    ({
      ...rect,
      x: rect.left,
      y: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      toJSON: () => rect,
    }) as DOMRect;
  return element;
}

function written(element: HTMLElement) {
  return Object.fromEntries(
    Object.entries(CARD_SPOTLIGHT_VARS).map(([key, name]) => [key, element.style.getPropertyValue(name)]),
  );
}

describe('cardSpotlight', () => {
  test('the centre lights the middle and does not tilt', () => {
    expect(cardSpotlight(card, 250, 150)).toEqual({ x: 50, y: 50, tiltX: 0, tiltY: 0 });
  });

  test('a corner lights that corner and dips the card toward it at the full tilt', () => {
    expect(cardSpotlight(card, 100, 50)).toEqual({ x: 0, y: 0, tiltX: CARD_TILT_MAX_DEG, tiltY: -CARD_TILT_MAX_DEG });
    expect(cardSpotlight(card, 400, 250)).toEqual({ x: 100, y: 100, tiltX: -CARD_TILT_MAX_DEG, tiltY: CARD_TILT_MAX_DEG });
  });

  test('a point outside the card is clamped to its edge', () => {
    expect(cardSpotlight(card, 0, 1000)).toEqual({ x: 0, y: 100, tiltX: -CARD_TILT_MAX_DEG, tiltY: -CARD_TILT_MAX_DEG });
  });

  test('a card larger than the reference tilts proportionally less', () => {
    const wide = { left: 0, top: 0, width: CARD_TILT_REFERENCE_PX * 2.5, height: 300 };
    const spot = cardSpotlight(wide, wide.width, 0);
    expect(spot?.tiltY).toBeCloseTo(CARD_TILT_MAX_DEG / 2.5, 2);
    expect(spot?.tiltX).toBeCloseTo(CARD_TILT_MAX_DEG / 2.5, 2);
  });

  test('rounds to two decimals and never returns negative zero', () => {
    const spot = cardSpotlight(card, 101, 150);
    expect(spot).toEqual({ x: 0.33, y: 50, tiltX: 0, tiltY: -2.98 });
    expect(Object.is(spot?.tiltX, -0)).toBe(false);
  });

  test('has nothing for a card without a size or a point that is not a number', () => {
    expect(cardSpotlight({ ...card, width: 0 }, 150, 100)).toBeNull();
    expect(cardSpotlight({ ...card, height: 0 }, 150, 100)).toBeNull();
    expect(cardSpotlight(card, Number.NaN, 100)).toBeNull();
  });
});

describe('applyCardSpotlight', () => {
  test('writes the light position in % and the tilt in degrees, and clears them with null', () => {
    const element = document.createElement('div');
    applyCardSpotlight(element, { x: 25, y: 75, tiltX: 1.5, tiltY: -1.5 });
    expect(written(element)).toEqual({ x: '25%', y: '75%', tiltX: '1.5deg', tiltY: '-1.5deg' });

    applyCardSpotlight(element, null);
    expect(written(element)).toEqual({ x: '', y: '', tiltX: '', tiltY: '' });
  });
});

describe('spotlightAtPointer', () => {
  test('follows a mouse or a pen', () => {
    for (const pointerType of ['mouse', 'pen']) {
      const element = elementAt(card);
      spotlightAtPointer(element, pointerType, 175, 100);
      expect(written(element)).toEqual({ x: '25%', y: '25%', tiltX: '1.5deg', tiltY: '-1.5deg' });
    }
  });

  test('ignores touch', () => {
    const element = elementAt(card);
    spotlightAtPointer(element, 'touch', 175, 100);
    expect(written(element)).toEqual({ x: '', y: '', tiltX: '', tiltY: '' });
  });

  test('clears the light on a card with no size', () => {
    const element = elementAt({ ...card, width: 0 });
    applyCardSpotlight(element, { x: 10, y: 10, tiltX: 1, tiltY: 1 });
    spotlightAtPointer(element, 'mouse', 175, 100);
    expect(written(element)).toEqual({ x: '', y: '', tiltX: '', tiltY: '' });
  });
});

describe('spotlightAtFocus', () => {
  test('does nothing for an element without visible focus', () => {
    const element = elementAt(card);
    const link = elementAt({ left: 150, top: 200, width: 100, height: 20 });
    expect(isFocusVisible(link)).toBe(false);
    spotlightAtFocus(element, link);
    expect(written(element)).toEqual({ x: '', y: '', tiltX: '', tiltY: '' });
  });
});
