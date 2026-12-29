/** Geometry of the image zoom (pinch, move, double tap), kept apart to be tested. */

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
export const DOUBLE_TAP_SCALE = 2.5;
export const DOUBLE_TAP_MS = 280;

type Touch = { pageX: number; pageY: number };

export function distance(a: Touch, b: Touch): number {
  return Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
}

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/**
 * Keeps the enlarged image over the screen: it can move by half of what it exceeds on each side,
 * no further (no empty border); at scale 1 it stays centred.
 */
export function clampOffset(offset: number, scale: number, size: number): number {
  const limit = Math.max(0, (size * scale - size) / 2);
  return Math.min(limit, Math.max(-limit, offset));
}
