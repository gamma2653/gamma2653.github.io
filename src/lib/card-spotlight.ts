// The spotlight on project cards (Card with `spotlight`): where the light sits
// and how far the card tilts toward it. The CSS block at the end of
// src/styles.css decides whether either shows, so nothing here checks motion
// preferences: it only writes numbers into custom properties.

/** The furthest a card tilts, in degrees, with the pointer on its edge. */
export const CARD_TILT_MAX_DEG = 3;

/**
 * Cards larger than this (in px, on their longer side) tilt proportionally
 * less, so the edges of a wide card move no further than a small card's.
 */
export const CARD_TILT_REFERENCE_PX = 360;

/** The custom properties `applyCardSpotlight` writes on the card. */
export const CARD_SPOTLIGHT_VARS = {
  x: '--card-spot-x',
  y: '--card-spot-y',
  tiltX: '--card-tilt-x',
  tiltY: '--card-tilt-y',
} as const;

export type CardRect = { left: number; top: number; width: number; height: number };

export type CardSpotlight = {
  /** Light position across the card, 0 to 100 (%). */
  x: number;
  /** Light position down the card, 0 to 100 (%). */
  y: number;
  /** rotateX in degrees: positive dips the top edge away (the point is near the top). */
  tiltX: number;
  /** rotateY in degrees: positive dips the right edge away (the point is near the right). */
  tiltY: number;
};

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** Two decimals, and never -0 (which would be written as "-0deg"). */
function round(value: number): number {
  return Math.round(value * 100) / 100 || 0;
}

/**
 * The light and tilt for a point (in client coordinates) on a card. The point
 * is clamped to the card, and the card dips toward it as if pressed there.
 * Null when the card has no size.
 */
export function cardSpotlight(rect: CardRect, clientX: number, clientY: number): CardSpotlight | null {
  if (!(rect.width > 0 && rect.height > 0)) return null;
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const px = clamp01((clientX - rect.left) / rect.width);
  const py = clamp01((clientY - rect.top) / rect.height);
  const max = CARD_TILT_MAX_DEG * Math.min(1, CARD_TILT_REFERENCE_PX / Math.max(rect.width, rect.height));
  return {
    x: round(px * 100),
    y: round(py * 100),
    tiltX: round((0.5 - py) * 2 * max),
    tiltY: round((px - 0.5) * 2 * max),
  };
}

/** Writes a spotlight onto a card, or clears it with null. */
export function applyCardSpotlight(card: HTMLElement, spot: CardSpotlight | null): void {
  const { style } = card;
  if (!spot) {
    for (const name of Object.values(CARD_SPOTLIGHT_VARS)) style.removeProperty(name);
    return;
  }
  style.setProperty(CARD_SPOTLIGHT_VARS.x, `${spot.x}%`);
  style.setProperty(CARD_SPOTLIGHT_VARS.y, `${spot.y}%`);
  style.setProperty(CARD_SPOTLIGHT_VARS.tiltX, `${spot.tiltX}deg`);
  style.setProperty(CARD_SPOTLIGHT_VARS.tiltY, `${spot.tiltY}deg`);
}

/** True when the element shows keyboard focus. False where the browser cannot tell. */
export function isFocusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    return false;
  }
}

/** Points the light at the pointer. Touch is ignored: there is no hover to follow. */
export function spotlightAtPointer(card: HTMLElement, pointerType: string, clientX: number, clientY: number): void {
  if (pointerType === 'touch') return;
  applyCardSpotlight(card, cardSpotlight(card.getBoundingClientRect(), clientX, clientY));
}

/**
 * The keyboard equivalent: points the light at the centre of the element that
 * just got focus inside the card, when that focus is visible (not a click).
 */
export function spotlightAtFocus(card: HTMLElement, focused: Element): void {
  if (!isFocusVisible(focused)) return;
  const box = focused.getBoundingClientRect();
  applyCardSpotlight(
    card,
    cardSpotlight(card.getBoundingClientRect(), box.left + box.width / 2, box.top + box.height / 2),
  );
}

/**
 * When the pointer leaves the card or focus moves out of it: back to whatever
 * still has visible focus inside, or cleared. Without this, a later hover with
 * no pointer movement (the page scrolling under a still pointer) would show the
 * light and tilt at a stale point.
 */
export function settleCardSpotlight(card: HTMLElement): void {
  const focused = card.ownerDocument.activeElement;
  if (focused && focused !== card && card.contains(focused) && isFocusVisible(focused)) {
    spotlightAtFocus(card, focused);
    return;
  }
  applyCardSpotlight(card, null);
}
