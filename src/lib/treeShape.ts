// How the city's trees grow: a trunk, limbs and twigs with a spray of leaves at each, worked out
// once per kind from a fixed seed. Pure — graphics/trees.ts turns a shape into geometry at three
// levels of detail, so the tree across the street is the same tree when you stand under it.

/** Plane tree (chenar, Tehran's street tree), a young street tree (ash, mulberry), the Eldar pine of its parks, the cypress. */
export const TREE_KINDS = ["plane", "young", "pine", "cypress"] as const;
export type TreeKind = (typeof TREE_KINDS)[number];
/** Set on a kind's number: the trunk is whitewashed to waist height, as along Iran's streets. */
export const WHITEWASHED = 4;

export type V3 = [number, number, number];
/** A tapering branch along `pts`, from radius r[0] to r[1]. level 0 the trunk, 1 limbs, 2 twigs. */
export type Limb = { pts: V3[]; r: [number, number]; level: 0 | 1 | 2 };
/** A spray of leaves at `p`, growing along `dir`. */
export type Spray = { p: V3; dir: V3; size: number };
export type TreeShape = {
  limbs: Limb[];
  sprays: Spray[];
  /** The crown as an ellipsoid: its middle's height, its radius across and up. */
  crown: { y: number; rx: number; ry: number };
  trunkR: number;
  /** Where the crown starts. */
  clear: number;
};

/** A repeatable random stream. */
export function stream(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const GOLDEN = 2.399963;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const along = (pts: V3[], t: number): { p: V3; d: V3 } => {
  const f = Math.min(pts.length - 1.0001, Math.max(0, t * (pts.length - 1))), i = Math.floor(f), k = f - i, a = pts[i], b = pts[i + 1];
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1;
  return { p: [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], d: [d[0] / l, d[1] / l, d[2] / l] };
};
const dirOf = (az: number, pitch: number): V3 => [Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch)];

/** A branch from `from`: `steps` straight pieces, the pitch going from p0 to p1, wandering a little. */
function branch(R: () => number, from: V3, az: number, p0: number, p1: number, len: number, steps: number, wander: number): V3[] {
  const pts: V3[] = [from];
  let [x, y, z] = from, a = az;
  for (let i = 0; i < steps; i++) {
    a += (R() - 0.5) * wander;
    const d = dirOf(a, lerp(p0, p1, (i + 0.5) / steps) + (R() - 0.5) * wander * 0.6), l = (len / steps) * (1.1 - (0.2 * i) / steps);
    (x += d[0] * l), (y += d[1] * l), (z += d[2] * l);
    pts.push([x, y, z]);
  }
  return pts;
}

/** A broadleaf: limbs leaving the trunk all round, each forking into leafy twigs. */
function broadleaf(o: { seed: number; r: number; clear: number; top: number; spread: number; limbs: number; forks: number; spray: number }): TreeShape {
  const R = stream(o.seed), limbs: Limb[] = [], sprays: Spray[] = [];
  const lean = R() * 6.28, leader = branch(R, [0, 0, 0], lean, 1.53, 1.36, o.top * 0.84, 7, 0.22);
  limbs.push({ pts: leader, r: [o.r, o.r * 0.16], level: 0 });
  const leaf = (p: V3, dir: V3, k = 1) => sprays.push({ p, dir, size: o.spray * k * (0.86 + 0.3 * R()) });
  for (let i = 0; i < o.limbs; i++) {
    // u: 0 the lowest limb … 1 the top one. The widest are a third of the way up.
    const u = (i + 0.2 + 0.5 * R()) / o.limbs, h = lerp(o.clear * 0.9, o.top * 0.76, u ** 0.9);
    const { p } = along(leader, h / (o.top * 0.84)), az = i * GOLDEN + (R() - 0.5) * 0.5;
    const len = o.spread * (0.55 + 0.6 * Math.sin(Math.PI * (0.22 + 0.72 * (1 - u)))) * (0.85 + 0.3 * R());
    const pts = branch(R, p, az, 0.72 + 0.35 * u, 0.12 + 0.5 * u, len, 4, 0.5), r0 = o.r * lerp(0.5, 0.26, u);
    limbs.push({ pts, r: [r0, r0 * 0.28], level: 1 });
    for (let k = 0; k < o.forks; k++) {
      const t = lerp(0.42, 1, k / (o.forks - 1)), at = along(pts, t), tip = k === o.forks - 1;
      const away = Math.atan2(at.d[2], at.d[0]) + (tip ? 0 : (k % 2 ? 1 : -1) * (0.6 + 0.4 * R()));
      const twig = branch(R, at.p, away, 0.15 + 0.6 * R(), -0.1 + 0.4 * R(), len * (0.3 + 0.16 * R()), 2, 0.6);
      limbs.push({ pts: twig, r: [r0 * 0.3, r0 * 0.1], level: 2 });
      for (const s of [0.2, 0.5, 0.78, 1]) {
        const q = along(twig, s);
        leaf([q.p[0] + (R() - 0.5) * 0.4, q.p[1] + (R() - 0.35) * 0.4, q.p[2] + (R() - 0.5) * 0.4], q.d);
      }
    }
    for (const s of [0.4, 0.62, 0.85]) {
      const q = along(pts, s);
      leaf([q.p[0], q.p[1] + 0.35 * R(), q.p[2]], [q.d[0], q.d[1] + 0.6, q.d[2]], 0.95);
    }
  }
  // The leader's own top.
  for (let k = 0; k < 7; k++) {
    const q = along(leader, 0.8 + 0.2 * (k / 6)), az = k * GOLDEN, out = 0.75 * (1 - k / 9);
    leaf([q.p[0] + Math.cos(az) * out, q.p[1] + 0.25 + 0.1 * k, q.p[2] + Math.sin(az) * out], dirOf(az, 0.8));
  }
  return finish(limbs, sprays, o.r, o.clear);
}

/** A conifer: whorls of short branches up a straight trunk. `column`: a cypress, its foliage held tight against it. */
function conifer(o: { seed: number; r: number; clear: number; top: number; spread: number; limbs: number; spray: number; column: boolean }): TreeShape {
  const R = stream(o.seed), limbs: Limb[] = [], sprays: Spray[] = [];
  const leader = branch(R, [0, 0, 0], R() * 6.28, 1.56, 1.52, o.top * 0.96, 6, o.column ? 0.05 : 0.16);
  limbs.push({ pts: leader, r: [o.r, o.r * 0.12], level: 0 });
  const leaf = (p: V3, dir: V3, k = 1) => sprays.push({ p, dir, size: o.spray * k * (0.86 + 0.28 * R()) });
  for (let i = 0; i < o.limbs; i++) {
    const u = (i + 0.5 * R()) / o.limbs, h = lerp(o.clear, o.top * 0.95, u), { p } = along(leader, h / (o.top * 0.96)), az = i * GOLDEN + (R() - 0.5) * 0.6;
    if (o.column) {
      // Widest a third up, a point at the top: sprays standing up along the outside.
      const rr = o.spread * Math.min(1, 0.55 + u * 2.4) * Math.max(0.05, 1 - Math.max(0, u - 0.3) / 0.74) ** 0.75;
      leaf([p[0] + Math.cos(az) * rr * 0.72, h, p[2] + Math.sin(az) * rr * 0.72], dirOf(az, 1.18), 0.75 + 0.35 * (1 - u));
      continue;
    }
    // Eldar pine: a broad, rather open crown, rounder with age.
    const len = o.spread * Math.sin(Math.PI * (0.2 + 0.7 * (1 - u) ** 0.8)) * (0.72 + 0.45 * R());
    const pts = branch(R, p, az, 0.1 + 0.55 * u, 0.42 + 0.4 * u, len, 3, 0.4), r0 = o.r * lerp(0.34, 0.12, u);
    limbs.push({ pts, r: [r0, r0 * 0.3], level: 1 });
    for (const s of [0.5, 0.78, 1]) {
      const q = along(pts, s), k = s === 1 ? 1 : 0.92;
      leaf([q.p[0], q.p[1] + 0.12, q.p[2]], [q.d[0], q.d[1] + 0.25, q.d[2]], k);
      if (s > 0.6) leaf([q.p[0] + (R() - 0.5) * 0.9, q.p[1] + 0.2 * R(), q.p[2] + (R() - 0.5) * 0.9], [q.d[0] + R() - 0.5, q.d[1] + 0.3, q.d[2] + R() - 0.5], 0.85);
    }
  }
  const top = leader[leader.length - 1];
  leaf([top[0], top[1] - 0.1, top[2]], [0.05, 1, 0.05], o.column ? 0.62 : 0.8);
  return finish(limbs, sprays, o.r, o.clear);
}

/** Turn the directions into unit vectors and measure the crown. */
function finish(limbs: Limb[], sprays: Spray[], trunkR: number, clear: number): TreeShape {
  let lo = Infinity, hi = -Infinity, rx = 0;
  for (const s of sprays) {
    const l = Math.hypot(...s.dir) || 1;
    s.dir = [s.dir[0] / l, s.dir[1] / l, s.dir[2] / l];
    (lo = Math.min(lo, s.p[1] - s.size * 0.3)), (hi = Math.max(hi, s.p[1] + s.size * 0.4)), (rx = Math.max(rx, Math.hypot(s.p[0], s.p[2]) + s.size * 0.35));
  }
  return { limbs, sprays, crown: { y: (lo + hi) / 2, rx, ry: (hi - lo) / 2 }, trunkR, clear };
}

const GROW: Record<TreeKind, () => TreeShape> = {
  plane: () => broadleaf({ seed: 11, r: 0.24, clear: 3.1, top: 9.2, spread: 2.75, limbs: 9, forks: 4, spray: 1.25 }),
  young: () => broadleaf({ seed: 23, r: 0.12, clear: 2.3, top: 6.2, spread: 1.7, limbs: 7, forks: 3, spray: 1.0 }),
  pine: () => conifer({ seed: 5, r: 0.21, clear: 2.4, top: 9.6, spread: 2.5, limbs: 21, spray: 1.25, column: false }),
  cypress: () => conifer({ seed: 7, r: 0.14, clear: 0.5, top: 9.4, spread: 0.92, limbs: 62, spray: 1.3, column: true }),
};
const grown = new Map<TreeKind, TreeShape>();
export function treeShape(kind: TreeKind): TreeShape {
  let s = grown.get(kind);
  if (!s) grown.set(kind, (s = GROW[kind]()));
  return s;
}

/** `n` of the shape's sprays spread evenly over the crown: each next one is the furthest from those already taken. */
export function spread(shape: TreeShape, n: number): Spray[] {
  const all = shape.sprays, { y, rx, ry } = shape.crown, at = all.map((s) => [s.p[0] / rx, (s.p[1] - y) / ry, s.p[2] / rx]);
  const taken = [0], near = at.map((p) => Math.hypot(p[0] - at[0][0], p[1] - at[0][1], p[2] - at[0][2]));
  while (taken.length < Math.min(n, all.length)) {
    let best = 0;
    for (let i = 1; i < all.length; i++) if (near[i] > near[best]) best = i;
    taken.push(best);
    for (let i = 0; i < all.length; i++) near[i] = Math.min(near[i], Math.hypot(at[i][0] - at[best][0], at[i][1] - at[best][1], at[i][2] - at[best][2]));
  }
  return taken.map((i) => all[i]);
}

/** A number in 0…1 that is always the same for the same spot. */
const spot = (x: number, z: number) => {
  const h = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return h - Math.floor(h);
};
/** Where a tree stands, which decides what grows there. */
export type TreePlace = "row" | "street" | "park" | "forest" | "cemetery";
/**
 * What kind of tree stands at (x, z): streets are planted with one kind for a few blocks (the odd
 * one out where a tree was replaced), parks are mixed, Tehran's forest parks are pine.
 */
export function treeKindAt(x: number, z: number, place: TreePlace, iran: boolean): number {
  const r = spot(x * 1.7, z * 1.3), block = spot(Math.floor(x / 130) + 0.5, Math.floor(z / 130) + 0.5);
  const kind = (k: TreeKind) => TREE_KINDS.indexOf(k);
  if (place === "forest") return kind(r < 0.72 ? "pine" : r < 0.86 ? "cypress" : "young");
  if (place === "cemetery") return kind(r < 0.45 ? "cypress" : r < 0.8 ? "pine" : "young");
  if (place === "park") return kind(r < 0.36 ? "plane" : r < 0.62 ? "young" : r < 0.85 ? "pine" : "cypress");
  const main: TreeKind = place === "row" ? (block < 0.72 ? "plane" : "young") : block < 0.4 ? "plane" : block < 0.88 ? "young" : "pine";
  const k = kind(r < 0.88 ? main : main === "young" ? "plane" : "young");
  // Whole streets are whitewashed at once.
  return iran && spot(Math.floor(x / 210) + 0.25, Math.floor(z / 210) + 0.75) < 0.5 && k !== kind("pine") ? k | WHITEWASHED : k;
}
