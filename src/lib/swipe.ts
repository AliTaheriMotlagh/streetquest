// Swipe-to-dismiss rules (pure; tests/swipe.test.ts) shared by the top banners (Toasts.tsx) and the inbox rows
// (Inbox.tsx). The card follows the finger 1:1 the way it may go (sideways, and up for a banner), resists the way it
// can't (a rubber band), fades as it leaves, and goes when it's far enough out — or flicked fast, however short.

/** "x": rows in a list (sideways only). "up": banners at the top (sideways or up). */
export type SwipeAxis = "x" | "up";

/** How far (px) a press must move before it counts as a drag and not a tap. */
export const SWIPE_SLOP = 8;
/** Out by distance: this share of the card's width sideways, or this many px up. */
export const SWIPE_OUT = { share: 0.35, up: 34 } as const;
/** Out by a flick: faster than this (px/ms) in a direction it may go. */
export const SWIPE_FLING = 0.5;

/** A drag the wrong way moves only a little, slower and slower (iOS-like rubber band). */
export const rubber = (d: number, limit = 24) => (d === 0 ? 0 : Math.sign(d) * limit * (1 - 1 / (1 + Math.abs(d) / limit)));

/** Has the press become a drag? Sideways always; up only for banners (a list row going up/down is a scroll). */
export function isDrag(dx: number, dy: number, axis: SwipeAxis): boolean {
  if (axis === "x") return Math.abs(dx) > SWIPE_SLOP && Math.abs(dx) > Math.abs(dy) * 1.2;
  return Math.abs(dx) > SWIPE_SLOP || dy < -SWIPE_SLOP;
}

/** Where the card is drawn for a finger offset, and how visible it still is (1 → 0.35). */
export function swipeOffset(dx: number, dy: number, axis: SwipeAxis, width: number): { x: number; y: number; opacity: number } {
  const x = dx;
  const y = axis === "x" ? 0 : dy < 0 ? dy : rubber(dy);
  const w = Math.max(120, width);
  const far = Math.min(1, Math.max(Math.abs(x) / w, axis === "up" ? Math.max(0, -y) / 120 : 0));
  return { x, y, opacity: 1 - far * 0.65 };
}

/**
 * Let go: "out" (and which way it flies) or "back" to its place. `vx`/`vy` are the finger's speed in px/ms over the
 * last few moves (a flick), `width` the card's width.
 */
export function swipeEnd(dx: number, dy: number, vx: number, vy: number, axis: SwipeAxis, width: number): { out: false } | { out: true; dir: "left" | "right" | "up" } {
  const w = Math.max(120, width);
  const side = Math.abs(dx) >= w * SWIPE_OUT.share || (Math.abs(vx) > SWIPE_FLING && Math.sign(vx) === Math.sign(dx) && Math.abs(dx) > SWIPE_SLOP);
  const up = axis === "up" && (dy <= -SWIPE_OUT.up || (vy < -SWIPE_FLING && dy < -SWIPE_SLOP));
  if (up && (!side || -dy > Math.abs(dx))) return { out: true, dir: "up" };
  if (side) return { out: true, dir: dx < 0 ? "left" : "right" };
  return { out: false };
}

/** A finger's speed (px/ms) from its last moves: the newest sample against one ~80 ms older. */
export function velocity(samples: { x: number; y: number; t: number }[]): { vx: number; vy: number } {
  const n = samples.length;
  if (n < 2) return { vx: 0, vy: 0 };
  const b = samples[n - 1]!;
  let a = samples[0]!;
  for (let i = n - 2; i >= 0; i--) {
    a = samples[i]!;
    if (b.t - a.t >= 80) break;
  }
  const dt = Math.max(1, b.t - a.t);
  return { vx: (b.x - a.x) / dt, vy: (b.y - a.y) / dt };
}
