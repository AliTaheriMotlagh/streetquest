// Kish sea fun in 3D (pure; tests/seaFun.test.ts): the two sea outings the Kish guide sells, played as short scenes
// next to the city (components/drive/sea3d.ts draws them, SeaScreen.tsx is their HUD).
//  - Parasail: a speedboat tows you round a loop off the coast; let line out to climb, reel in to come down, lean
//    left/right to swing (a pendulum, pushed by gusts) — fly through the gold rings (the photo spots) before the boat
//    winches you back in; rings in a row multiply the points, through the middle is a «perfect».
//  - Dive: a reef under the boat — swim, rise and sink, pick up the pearls on the sand; air runs out faster the deeper
//    you are and fills up again at the surface.
// Units: metres, seconds; y is up (0 = the sea's surface), yaw 0 looks along −z (as in the city).
import { rng } from "./geo";

export type V3 = { x: number; y: number; z: number };
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const dist = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// ---------------------------------------------------------------- parasail
/** The boat's loop: an ellipse (m) it runs at about this speed (m/s). */
export const LOOP = { a: 420, b: 260, speed: 14 } as const;
/** Line out (m): on take-off, the least and the most you can let out. */
export const LINE = { start: 55, min: 25, max: 95, rate: 12, winch: 9 } as const;
/** Angle of the line above the water (the canopy holds it there). */
export const LINE_ELEV = (50 * Math.PI) / 180;
/** Gold rings: how many, how wide (radius, m), the first one's time and the gap between them (s). */
export const SAIL = { rings: 10, ringR: 8, first: 12, gap: 8 } as const;
/** The boat starts winching you in now (s). */
export const FLY_END = SAIL.first + SAIL.rings * SAIL.gap + 6;

const OMEGA = LOOP.speed / ((LOOP.a + LOOP.b) / 2);
/** Where the boat is at time t, and where it's heading (unit vector). */
export function boatAt(t: number): { x: number; z: number; hx: number; hz: number; yaw: number } {
  const th = OMEGA * t;
  const x = LOOP.a * Math.cos(th), z = LOOP.b * Math.sin(th);
  const dx = -LOOP.a * Math.sin(th), dz = LOOP.b * Math.cos(th);
  const n = Math.hypot(dx, dz) || 1;
  const hx = dx / n, hz = dz / n;
  return { x, z, hx, hz, yaw: Math.atan2(-hx, -hz) };
}
/** The rider: behind and above the boat on `line` metres of rope, `side` (−1..1) swung out to the right. */
export function riderAt(t: number, line: number, side: number): V3 {
  const b = boatAt(t);
  const back = line * Math.cos(LINE_ELEV), out = side * line * 0.45;
  return { x: b.x - b.hx * back + -b.hz * out, y: 1.5 + line * Math.sin(LINE_ELEV) * (1 - Math.abs(side) * 0.25), z: b.z - b.hz * back + b.hx * out };
}
export type Ring = V3 & { t: number };
/** The rings of a flight (the same seed, the same rings): each where the rider could be at its time. */
export function parasailRings(seed: number): Ring[] {
  const r = rng(seed);
  return Array.from({ length: SAIL.rings }, (_, i) => {
    const t = SAIL.first + i * SAIL.gap;
    return { t, ...riderAt(t, LINE.min + 10 + r() * (LINE.max - LINE.min - 15), (r() * 2 - 1) * 0.75) };
  });
}

export type SailPhase = "up" | "fly" | "down" | "done";
/** Points for a ring, a "perfect" (through its middle third) and the streak multiplier's step and cap. */
export const RING_PTS = { base: 100, perfect: 60, step: 0.25, cap: 3 } as const;
export type SailState = {
  t: number;
  line: number;
  side: number;
  phase: SailPhase;
  taken: boolean[];
  score: number;
  /** How fast the line pays out (m/s, eased — a winch, not a switch) and the sideways swing (side units/s). */
  lineV: number;
  sideV: number;
  /** Rings in a row without a miss, the best run, points, how many through the middle. */
  streak: number;
  best: number;
  points: number;
  perfect: number;
  /** The last ring that was flown through or missed (index, when, and how), for the HUD's flash. */
  last: null | { i: number; t: number; how: "ring" | "perfect" | "miss" };
};
/**
 * Input: buttons (keys, hold-buttons) and an analogue stick (`ax` right +, `ay` up +, −1..1) — the stick wins where
 * it's pushed further.
 */
export type SeaInput = { up: boolean; down: boolean; left: boolean; right: boolean; rise: boolean; sink: boolean; ax: number; ay: number; act: boolean };
export const NO_INPUT: SeaInput = { up: false, down: false, left: false, right: false, rise: false, sink: false, ax: 0, ay: 0, act: false };
/** The input as two axes (−1..1): x right, y up/forward. */
export function axes(i: SeaInput): { x: number; y: number } {
  const bx = (i.right ? 1 : 0) - (i.left ? 1 : 0), by = (i.up ? 1 : 0) - (i.down ? 1 : 0);
  const pick = (b: number, a: number) => clamp(Math.abs(a) > Math.abs(b) ? a : b, -1, 1);
  return { x: pick(bx, i.ax || 0), y: pick(by, i.ay || 0) };
}
/** The wind over the water: slow gusts that push the canopy sideways (−1..1), the same for everyone. */
export const gust = (t: number) => Math.sin(t * 0.37) * 0.55 + Math.sin(t * 1.13 + 1) * 0.3 + Math.sin(t * 2.9 + 4) * 0.15;

export const startSail = (rings: Ring[]): SailState => ({ t: 0, line: 0, side: 0, phase: "up", taken: rings.map(() => false), score: 0, lineV: 0, sideV: 0, streak: 0, best: 0, points: 0, perfect: 0, last: null });

export function stepSail(s: SailState, input: SeaInput, dt: number, rings: Ring[]): SailState {
  if (s.phase === "done") return s;
  const t = s.t + dt;
  let { line, side, lineV, sideV } = s;
  let phase: SailPhase = s.phase;
  const ax = axes(input);
  if (phase === "up") {
    line = Math.min(LINE.start, line + LINE.winch * dt);
    lineV = LINE.winch;
    if (line >= LINE.start) phase = "fly";
  } else if (phase === "fly") {
    // The winch eases to the speed asked for; the canopy swings like a pendulum (pushed by the lean and the wind,
    // pulled back under the line, damped) — so it carries on a little after you let go, like the real thing.
    lineV += (ax.y * LINE.rate - lineV) * Math.min(1, dt * 3);
    line = clamp(line + lineV * dt, LINE.min, LINE.max);
    if (line === LINE.min || line === LINE.max) lineV = 0;
    const acc = ax.x * 3.4 - side * 1.3 - sideV * 1.7 + gust(t) * 0.35;
    sideV += acc * dt;
    side += sideV * dt;
    if (Math.abs(side) > 1) (side = Math.sign(side)), (sideV = 0);
    if (t >= FLY_END) phase = "down";
  } else {
    line = Math.max(0, line - LINE.winch * dt);
    lineV = -LINE.winch;
    side *= Math.max(0, 1 - 2 * dt);
    sideV = 0;
    if (line <= 0) phase = "done";
  }
  const at = riderAt(t, line, side);
  let { streak, best, points, perfect, last } = s;
  const taken = s.taken.map((done, i) => {
    if (done) return true;
    const ring = rings[i]!;
    const d = dist(at, ring);
    if (phase !== "up" && d <= SAIL.ringR) {
      streak++;
      best = Math.max(best, streak);
      const mid = d <= SAIL.ringR * 0.35;
      if (mid) perfect++;
      points += Math.round((RING_PTS.base + (mid ? RING_PTS.perfect : 0)) * Math.min(RING_PTS.cap, 1 + RING_PTS.step * (streak - 1)));
      last = { i, t, how: mid ? "perfect" : "ring" };
      return true;
    }
    // Gone past it (a second and a half after its time): the run of rings breaks.
    if (s.t < ring.t + 1.5 && t >= ring.t + 1.5) (streak = 0), (last = { i, t, how: "miss" });
    return false;
  });
  return { t, line, side, phase, taken, score: taken.filter(Boolean).length, lineV, sideV, streak, best, points, perfect, last };
}

// ---------------------------------------------------------------- dive
/** The reef (m): how far you can swim from the boat, the deepest floor, the diver's speeds (m/s, rad/s). */
export const REEF = { half: 60, deep: 18, swim: 2.8, turn: 1.6, climb: 1.6 } as const;
/** Air: a full tank, what it costs a second at the surface and per metre of depth, and the refill at the top. */
export const AIR = { max: 100, base: 1.2, perM: 0.08, refill: 30 } as const;
/** Pearls on the sand, and how close you must swim to pick one up (m). */
export const PEARLS = 8, PEARL_R = 1.7;

/** The sea floor's height (negative: below the surface) — dunes, a deeper channel, shallows by the boat. */
export function floorY(x: number, z: number): number {
  const dunes = 1.4 * Math.sin(x * 0.09) * Math.cos(z * 0.07) + 0.6 * Math.sin((x + z) * 0.21);
  const bowl = Math.min(1, Math.hypot(x, z) / REEF.half);
  return -(7 + (REEF.deep - 9) * bowl) + dunes;
}
export function divePearls(seed: number): V3[] {
  const r = rng(seed);
  return Array.from({ length: PEARLS }, (_, i) => {
    const a = (i / PEARLS) * Math.PI * 2 + r() * 0.6, d = 14 + r() * (REEF.half - 22);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    return { x, y: floorY(x, z) + 0.35, z };
  });
}
export type DiveState = { t: number; x: number; y: number; z: number; yaw: number; air: number; taken: boolean[]; score: number; done: null | "air" | "all" };
export const startDive = (pearls: V3[]): DiveState => ({ t: 0, x: 0, y: -1.2, z: 0, yaw: 0, air: AIR.max, taken: pearls.map(() => false), score: 0, done: null });

export function stepDive(s: DiveState, input: SeaInput, dt: number, pearls: V3[]): DiveState {
  if (s.done) return s;
  const ax = axes(input);
  const yaw = s.yaw - ax.x * REEF.turn * dt;
  const go = (ax.y > 0 ? ax.y : ax.y * 0.6) * REEF.swim * (input.act ? 1.8 : 1) * dt;
  let x = s.x - Math.sin(yaw) * go, z = s.z - Math.cos(yaw) * go;
  const r = Math.hypot(x, z);
  if (r > REEF.half) (x *= REEF.half / r), (z *= REEF.half / r);
  const y = clamp(s.y + ((input.rise ? 1 : 0) - (input.sink ? 1 : 0)) * REEF.climb * dt, floorY(x, z) + 0.5, -0.4);
  const depth = -y;
  const air = depth < 0.8 ? Math.min(AIR.max, s.air + AIR.refill * dt) : Math.max(0, s.air - (AIR.base + AIR.perM * depth) * dt);
  const taken = s.taken.map((done, i) => done || dist({ x, y, z }, pearls[i]!) <= PEARL_R);
  const score = taken.filter(Boolean).length;
  return { t: s.t + dt, x, y, z, yaw, air, taken, score, done: air <= 0 ? "air" : score === pearls.length ? "all" : null };
}

/** Fish school `i`'s centre at time t: a slow loop over the reef (each school its own). */
export function schoolAt(i: number, t: number): V3 {
  const w = 0.05 + i * 0.013, ph = i * 1.7, R = 14 + (i % 3) * 9;
  const x = Math.cos(t * w + ph) * R + Math.sin(t * w * 2.3 + i) * 4;
  const z = Math.sin(t * w + ph) * R * 0.8;
  return { x, y: floorY(x, z) + 2.2 + (i % 4) * 1.1 + Math.sin(t * 0.4 + i) * 0.6, z };
}

/** 1 to 3 stars for a share of rings or pearls (0 of them: none). */
export const seaStars = (got: number, of: number) => (got <= 0 || of <= 0 ? 0 : got / of >= 0.9 ? 3 : got / of >= 0.5 ? 2 : 1);
