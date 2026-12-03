// A shopping mall in 3D (components/drive/mall3d.ts draws it, MallScreen.tsx is its HUD), worked out here, pure
// (tests/mall.test.ts):
// • the building: a long atrium two floors high under a glass roof, shopfronts down both sides on both floors, an
//   escalator up and one down, a fountain under a mirror-work dome, palms in planters, benches;
// • which store is in which front: the real stores round the mall first (nearest first, each once), then the usual
//   mall trades for the fronts left — their signs say only the trade («Shoes»), never a made-up brand;
// • walking: where you can stand on each floor (sliding along walls and railings), riding the escalators;
// • the Haft-sin hunt: the seven things of the Nowruz table are hidden round the mall — find them all, the table by
//   the fountain fills up as you do.
// Coordinates: metres, x across the mall (+ right as you walk in), z along it (0 at the doors, the far end at −len),
// floor 0 or 1. Facing `yaw` looks along (−sin yaw, −cos yaw): yaw 0 looks into the mall.
import { rng } from "./geo";
import { msg } from "./i18n";
import type { StoreKind } from "./storeKinds";

/** Shopfront width, the entrance hall's and the far end's depth, half the width between the fronts (m). */
export const FRONT_W = 8, END = 10, HALF = 12;
/** Storey height, upper gallery width, how far you keep from walls and railings (m). */
export const FLOOR_H = 5.6, GALLERY = 4.4, EDGE = 0.55;
/** The escalators' run (horizontal, m) and how long a ride takes (s). */
export const ESC_RUN = 10, ESC_TIME = 6;
/** The atrium's open middle on the upper floor reaches across to here (|x| <). */
export const VOID_X = HALF - GALLERY;
/** Fronts per side per floor: at least 4, at most 7. */
export const FRONTS = { min: 4, max: 7 } as const;

export type MallStoreIn = { id: string; name: string; cls?: string; emoji?: string; color?: string; lat: number; lng: number; dist?: number };
/** A shop in a front. Not `real`: one of the usual mall trades, its `name` an English key the HUD translates. */
export type MallShop = { id: string; name: string; cls: string; emoji: string; color: string; real: boolean; lat: number; lng: number };
export type Front = { i: number; floor: 0 | 1; side: -1 | 1; z: number; shop: MallShop };
/** Runs along z at `x`: its floor-0 end at z0, its floor-1 end at z1 (z1 > z0: going up is walking towards the doors). */
export type Escalator = { up: boolean; x: number; z0: number; z1: number };
export type Pos = { x: number; z: number; floor: 0 | 1 };
export type Circle = { x: number; z: number; r: number };
export type Box = { x: number; z: number; hx: number; hz: number };
export type MallLayout = {
  n: number;
  len: number;
  fronts: Front[];
  esc: [Escalator, Escalator];
  fountain: Circle;
  planters: Circle[];
  benches: Box[];
  /** The Haft-sin table in front of the fountain (it fills up as the hunt goes on). */
  table: Box;
  /** The columns along the open middle, holding up the roof (on both floors). */
  columns: Circle[];
  /** The open middle on the upper floor (z range: far, near). */
  voidZ: [number, number];
  spawn: Pos & { yaw: number };
};

/** The usual trades of an Iranian mall — the ones a real store didn't take. */
export const MALL_TRADES: { cls: string; label: string; emoji: string; color: string }[] = [
  { cls: "clothes", label: msg("Clothes"), emoji: "👗", color: "#8e44ad" },
  { cls: "shoes", label: msg("Shoes"), emoji: "👟", color: "#2c3e50" },
  { cls: "mobile_phone", label: msg("Phones"), emoji: "📱", color: "#1565c0" },
  { cls: "carpet", label: msg("Persian carpets"), emoji: "🧶", color: "#8d1c1c" },
  { cls: "cafe", label: msg("Café"), emoji: "☕", color: "#6b4a2f" },
  { cls: "jewelry", label: msg("Jewellery"), emoji: "💍", color: "#b8860b" },
  { cls: "confectionery", label: msg("Gaz and sweets"), emoji: "🍬", color: "#d84315" },
  { cls: "toys", label: msg("Toys"), emoji: "🧸", color: "#e65100" },
  { cls: "perfumery", label: msg("Perfume"), emoji: "🌸", color: "#c2185b" },
  { cls: "handicraft", label: msg("Handicrafts"), emoji: "🏺", color: "#00897b" },
  { cls: "sports", label: msg("Sportswear"), emoji: "⚽", color: "#2e7d32" },
  { cls: "ice_cream", label: msg("Ice cream"), emoji: "🍦", color: "#ec407a" },
  { cls: "books", label: msg("Books"), emoji: "📚", color: "#5d4037" },
  { cls: "electronics", label: msg("Electronics"), emoji: "🎧", color: "#00838f" },
  { cls: "bag", label: msg("Bags"), emoji: "👜", color: "#6d4c41" },
  { cls: "optician", label: msg("Glasses"), emoji: "👓", color: "#455a64" },
  { cls: "watches", label: msg("Watches"), emoji: "⌚", color: "#37474f" },
  { cls: "fast_food", label: msg("Food court"), emoji: "🍔", color: "#e8a200" },
];

/** How many fronts a side of a floor gets for this many real stores (a few trades always round it out). */
export const frontsFor = (real: number) => Math.min(FRONTS.max, Math.max(FRONTS.min, Math.ceil((real + 6) / 4)));

/** The shops for `slots` fronts: real ones nearest first (a name once), then the usual trades. */
export function mallShops(real: MallStoreIn[], slots: number, at: { lat: number; lng: number }): MallShop[] {
  const out: MallShop[] = [], seen = new Set<string>();
  for (const s of [...real].sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0))) {
    if (out.length >= slots) break;
    const key = s.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ id: s.id, name: s.name.trim(), cls: s.cls ?? "", emoji: s.emoji ?? "🛍️", color: s.color ?? "#5e35b1", real: true, lat: s.lat, lng: s.lng });
  }
  for (let i = 0; out.length < slots; i++) {
    const tr = MALL_TRADES[i % MALL_TRADES.length]!;
    out.push({ id: `mall-${tr.cls}-${i}`, name: tr.label, cls: tr.cls, emoji: tr.emoji, color: tr.color, real: false, lat: at.lat, lng: at.lng });
  }
  return out;
}

export function mallLayout(real: MallStoreIn[], at: { lat: number; lng: number }, seed = 1): MallLayout {
  const n = frontsFor(real.length), len = 2 * END + n * FRONT_W;
  const shops = mallShops(real, n * 4, at);
  // The best spots first: the ground floor, left and right in turn from the doors in, then the upper floor.
  const fronts: Front[] = [];
  for (const floor of [0, 1] as const)
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1] as const) fronts.push({ i: fronts.length, floor, side, z: -END - FRONT_W / 2 - i * FRONT_W, shop: shops[fronts.length]! });
  const z1 = -END - 3.8, z0 = z1 - ESC_RUN;
  const esc: [Escalator, Escalator] = [
    { up: true, x: -1.4, z0, z1 },
    { up: false, x: 1.4, z0, z1 },
  ];
  const far = -len + GALLERY;
  const fountain = { x: 0, z: (z0 + far) / 2, r: 3.2 };
  const r = rng(seed);
  const planters: Circle[] = [], benches: Box[] = [];
  for (let z = z0 - 3; z > -len + 5; z -= 11) {
    if (Math.abs(z - fountain.z) < 6.5) continue;
    for (const side of [-1, 1]) planters.push({ x: side * 5.4, z: z - r() * 0.6, r: 0.75 });
  }
  for (const side of [-1, 1]) benches.push({ x: side * 6.2, z: fountain.z, hx: 0.35, hz: 1.2 });
  benches.push({ x: -5.5, z: -5.5, hx: 1.2, hz: 0.35 }, { x: 5.5, z: -5.5, hx: 1.2, hz: 0.35 });
  const table = { x: 0, z: fountain.z + fountain.r + 2.2, hx: 1.1, hz: 0.55 };
  const columns: Circle[] = [];
  for (let k = 0; k <= n; k++) for (const side of [-1, 1]) columns.push({ x: side * VOID_X, z: -END - k * FRONT_W, r: 0.32 });
  return { n, len, fronts, esc, fountain, planters, benches, table, columns, voidZ: [far, z1], spawn: { x: 0, z: -2.2, floor: 0, yaw: 0 } };
}

const inBox = (b: Box, x: number, z: number, m = 0) => Math.abs(x - b.x) < b.hx + m && Math.abs(z - b.z) < b.hz + m;
const inCircle = (c: Circle, x: number, z: number, m = 0) => Math.hypot(x - c.x, z - c.z) < c.r + m;
/** The escalators' block on the ground floor (both side by side, rails included). */
export const escBlock = (l: MallLayout): Box => ({ x: 0, z: (l.esc[0].z0 + l.esc[0].z1) / 2, hx: 2.5, hz: ESC_RUN / 2 });

/** Can you stand here? */
export function walkable(l: MallLayout, p: Pos): boolean {
  const { x, z } = p;
  if (Math.abs(x) > HALF - EDGE || z > -EDGE || z < -l.len + EDGE) return false;
  if (l.columns.some((c) => inCircle(c, x, z, 0.3))) return false;
  if (p.floor === 0) {
    if (inBox(escBlock(l), x, z, 0.2)) return false;
    if (inCircle(l.fountain, x, z, 0.45)) return false;
    if (l.planters.some((c) => inCircle(c, x, z, 0.3))) return false;
    if (inBox(l.table, x, z, 0.25)) return false;
    return !l.benches.some((b) => inBox(b, x, z, 0.2));
  }
  // Upstairs there's floor from the end of the entrance hall in, round the open middle (behind its glass rail).
  if (z > -END) return false;
  return !(Math.abs(x) < VOID_X + EDGE && z < l.voidZ[1] - EDGE && z > l.voidZ[0] + EDGE);
}

/** Walk by (dx, dz): straight if you can, else sliding along whatever's in the way. */
export function moveIn(l: MallLayout, p: Pos, dx: number, dz: number): Pos {
  const tries: Pos[] = [
    { ...p, x: p.x + dx, z: p.z + dz },
    { ...p, x: p.x + dx },
    { ...p, z: p.z + dz },
  ];
  return tries.find((q) => walkable(l, q)) ?? p;
}

/** Turns tried, in order, when the way straight ahead is blocked (rad): the side that worked last time first. */
const TURNS = [0.4, 0.8, 1.2, 1.6, 2.0, 2.4];

/**
 * One step of `step` m towards `goal` on the same floor, going round whatever's in the way (the fountain, the
 * escalators, planters): straight if it can, else turned a little more each try, to the side that worked last
 * (`side`, so it doesn't dither left and right). `stuck`: nothing worked.
 */
export function steerTo(l: MallLayout, p: Pos, goal: { x: number; z: number }, step: number, side: 1 | -1 = 1): { p: Pos; side: 1 | -1; stuck: boolean } {
  const dx = goal.x - p.x, dz = goal.z - p.z, d = Math.hypot(dx, dz);
  if (d < 1e-6) return { p, side, stuck: false };
  const s = Math.min(step, d), a0 = Math.atan2(dz, dx);
  const at = (a: number): Pos => ({ ...p, x: p.x + Math.cos(a) * s, z: p.z + Math.sin(a) * s });
  const straight = at(a0);
  if (walkable(l, straight)) return { p: straight, side, stuck: false };
  // Every turn on the side that worked last before any on the other: at a wall square ahead, trying both sides
  // turn by turn flipped sides every few steps and never got round it.
  for (const sd of [side, -side as 1 | -1])
    for (const t of TURNS) {
      const q = at(a0 + t * sd);
      if (walkable(l, q)) return { p: q, side: sd, stuck: false };
    }
  return { p, side, stuck: true };
}

/** Where to head for to reach `goal`: itself on the same floor, else the foot (or head) of the escalator that goes there. */
export function waypoint(l: MallLayout, p: Pos, goal: Pos): Pos {
  if (goal.floor === p.floor) return goal;
  const e = l.esc.find((x) => x.up === goal.floor > p.floor)!;
  return e.up ? { x: e.x, z: e.z0 - 0.9, floor: 0 } : { x: e.x, z: e.z1 + 0.6, floor: 1 };
}

/** Somewhere to stand on a floor, at random (a shopper's next stop). */
export function randomSpot(l: MallLayout, floor: 0 | 1, r: () => number): Pos {
  for (let i = 0; i < 40; i++) {
    const p: Pos = { x: (r() * 2 - 1) * (HALF - 1.2), z: -END * (floor ? 1.1 : 0.4) - r() * (l.len - END * (floor ? 1.3 : 0.6)), floor };
    if (walkable(l, p)) return p;
  }
  return floor ? { x: HALF - 2, z: -END - 2, floor } : { ...l.spawn };
}

/** The hunt's hint: the nearest of the seven not found yet (same floor first, then any), or null. */
export function nearestLeft(items: HuntItem[], h: HuntState, p: Pos): HuntItem | null {
  let best: HuntItem | null = null, bd = Infinity;
  items.forEach((it, i) => {
    if (h.found[i]) return;
    const d = Math.hypot(it.x - p.x, it.z - p.z) + (it.floor === p.floor ? 0 : 1000);
    if (d < bd) (bd = d), (best = it);
  });
  return best;
}
/** Hints a hunt gives, and how long each shows the way (s). */
export const HINTS = { n: 3, show: 6 } as const;

/** A store on the map that is a mall (walking into it opens the mall, not a single shop's room). */
export function isMallStore(cls = "", name = ""): boolean {
  if (/^(mall|department_store|shopping_centre|shopping_center)$/.test(cls)) return true;
  return /\b(mall|shopping (centre|center)|city ?cent(er|re))\b|مرکز خرید|پاساژ|مجتمع تجاری|(^|\s)مال(\s|$)|سیتی ?سنتر/i.test(name);
}

/** Stepping onto an escalator: at its foot (going up) or its head (going down), walking its way. */
export function escalatorAt(l: MallLayout, p: Pos, dz: number): Escalator | null {
  for (const e of l.esc) {
    if (Math.abs(p.x - e.x) > 0.85) continue;
    if (e.up && p.floor === 0 && dz > 0 && p.z > e.z0 - 1.6 && p.z <= e.z0 + 0.4) return e;
    if (!e.up && p.floor === 1 && dz < 0 && p.z < e.z1 + 1.4 && p.z >= e.z1 - 0.4) return e;
  }
  return null;
}

/** Where a ride is after `u` (0…1): on the steps, and where you step off at the end. */
export function rideAt(e: Escalator, u: number): { x: number; y: number; z: number; floor: 0 | 1 } {
  const k = Math.min(1, Math.max(0, u)), from = e.up ? 0 : 1;
  const s = e.up ? k : 1 - k; // 0 at the bottom … 1 at the top
  const z = e.z0 + (e.z1 - e.z0) * s;
  if (k >= 1) return e.up ? { x: e.x, y: FLOOR_H, z: e.z1 + 1.3, floor: 1 } : { x: e.x, y: 0, z: e.z0 - 1.3, floor: 0 };
  // Flat for the first and last metre (the comb plates), the slope in between.
  const run = ESC_RUN, d = s * run, h = d < 1 ? 0 : d > run - 1 ? 1 : (d - 1) / (run - 2);
  return { x: e.x, y: h * FLOOR_H, z, floor: from };
}

/** The front you're at (by its door, within `reach` m, same floor), if any. */
export function frontAt(l: MallLayout, p: Pos, reach = 2.6): Front | null {
  let best: Front | null = null, bd = reach;
  for (const f of l.fronts) {
    if (f.floor !== p.floor) continue;
    const d = Math.hypot(p.x - f.side * (HALF - 0.3), p.z - f.z);
    if (d < bd) (bd = d), (best = f);
  }
  return best;
}

// ---- the Haft-sin hunt

export type HaftSinId = "sabzeh" | "samanu" | "senjed" | "sir" | "sib" | "somagh" | "serkeh";
/** The seven things of the Nowruz table, each with what it stands for. */
export const HAFTSIN: { id: HaftSinId; emoji: string; label: string }[] = [
  { id: "sabzeh", emoji: "🌱", label: msg("Sabzeh — sprouts, for new life") },
  { id: "samanu", emoji: "🍮", label: msg("Samanu — wheat pudding, for strength") },
  { id: "senjed", emoji: "🫒", label: msg("Senjed — dried oleaster, for love") },
  { id: "sir", emoji: "🧄", label: msg("Sir — garlic, for health") },
  { id: "sib", emoji: "🍎", label: msg("Sib — an apple, for beauty") },
  { id: "somagh", emoji: "🌶️", label: msg("Somagh — sumac, for the sunrise") },
  { id: "serkeh", emoji: "🍶", label: msg("Serkeh — vinegar, for patience") },
];
/** How close you must come to pick one up (m), how long the hunt lasts (s), and the times for three and two stars. */
export const HUNT = { reach: 1.8, time: 300, three: 150, two: 230, apart: 7 } as const;
export type HuntItem = { id: HaftSinId; x: number; z: number; floor: 0 | 1 };
export type HuntState = { t: number; found: boolean[]; done: null | "all" | "time"; last: null | { i: number; t: number } };

/** Hiding places: by the shop windows, by the planters and the fountain, in the corners, along the galleries. */
export function huntSpots(l: MallLayout): Pos[] {
  const out: Pos[] = [];
  for (const f of l.fronts) for (const dz of [-2.4, 2.4]) out.push({ x: f.side * (HALF - 1.5), z: f.z + dz, floor: f.floor });
  for (const c of l.planters) out.push({ x: c.x + Math.sign(c.x) * -1.25, z: c.z, floor: 0 });
  for (let a = 0; a < 6; a++) out.push({ x: Math.cos((a * Math.PI) / 3) * (l.fountain.r + 1.3), z: l.fountain.z + Math.sin((a * Math.PI) / 3) * (l.fountain.r + 1.3), floor: 0 });
  out.push({ x: -9.5, z: -3.5, floor: 0 }, { x: 9.5, z: -3.5, floor: 0 }, { x: -6, z: -l.len + 2.5, floor: 0 }, { x: 6, z: -l.len + 2.5, floor: 0 });
  out.push({ x: -5, z: -l.len + 2.2, floor: 1 }, { x: 5, z: -l.len + 2.2, floor: 1 }, { x: -6.5, z: -END - 1.9, floor: 1 }, { x: 6.5, z: -END - 1.9, floor: 1 });
  return out.filter((p) => walkable(l, p));
}

/** Where the seven are hidden this time (the same seed, the same places): spread out, at least two upstairs. */
export function hideHaftSin(l: MallLayout, seed: number): HuntItem[] {
  const r = rng(seed * 7 + 3), spots = huntSpots(l);
  for (let i = spots.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [spots[i], spots[j]] = [spots[j]!, spots[i]!];
  }
  const up = spots.filter((p) => p.floor === 1), down = spots.filter((p) => p.floor === 0);
  const picked: Pos[] = [];
  const far = (p: Pos) => picked.every((q) => q.floor !== p.floor || Math.hypot(q.x - p.x, q.z - p.z) >= HUNT.apart);
  for (const p of up) if (picked.length < 2 && far(p)) picked.push(p);
  for (const p of down) if (picked.length < HAFTSIN.length && far(p)) picked.push(p);
  for (const p of up) if (picked.length < HAFTSIN.length && far(p) && !picked.includes(p)) picked.push(p);
  // A tiny mall: let them sit closer rather than leave one out.
  for (const p of spots) if (picked.length < HAFTSIN.length && !picked.includes(p)) picked.push(p);
  return picked.slice(0, HAFTSIN.length).map((p, i) => ({ id: HAFTSIN[i]!.id, x: p.x, z: p.z, floor: p.floor }));
}

export const startHunt = (): HuntState => ({ t: 0, found: HAFTSIN.map(() => false), done: null, last: null });

/** Time goes on; anything within reach on your floor is picked up. */
export function stepHunt(h: HuntState, items: HuntItem[], p: Pos, dt: number): HuntState {
  if (h.done) return h;
  const t = h.t + dt;
  let found = h.found, last = h.last;
  items.forEach((it, i) => {
    if (found[i] || it.floor !== p.floor || Math.hypot(it.x - p.x, it.z - p.z) > HUNT.reach) return;
    found = found.map((f, j) => f || j === i);
    last = { i, t };
  });
  const all = found.every(Boolean);
  return { t, found, last, done: all ? "all" : t >= HUNT.time ? "time" : null };
}

export const huntCount = (h: HuntState) => h.found.filter(Boolean).length;
/** All seven: three stars inside HUNT.three s, two inside HUNT.two, else one. Out of time: one star for five or six. */
export function huntStars(h: HuntState): 0 | 1 | 2 | 3 {
  if (h.done === "all") return h.t <= HUNT.three ? 3 : h.t <= HUNT.two ? 2 : 1;
  return huntCount(h) >= 5 ? 1 : 0;
}
export const huntBestKey = (mallId: string) => `sq.mall.best.${mallId}`;

/** What the mall is dressed for: Yalda (the longest night, 21 Dec) through December, Nowruz from March to its 13th day. */
export type MallSeason = "yalda" | "nowruz" | "plain";
export function mallSeason(d: Date): MallSeason {
  const m = d.getMonth() + 1, day = d.getDate();
  if (m === 12 && day <= 22) return "yalda";
  if (m === 3 || (m === 4 && day <= 2)) return "nowruz";
  return "plain";
}

/** What a real store's window shows in the mall (components/drive/mall/props.ts shopGoods), from its map class and kind. */
export function mallTrade(cls: string | undefined, kind: StoreKind): string {
  if (cls && MALL_TRADES.some((t) => t.cls === cls)) return cls;
  const BY_KIND: Partial<Record<StoreKind, string>> = { fashion: "clothes", tech: "electronics", cafe: "cafe", fastfood: "fast_food", restaurant: "fast_food", sweets: "confectionery", bakery: "confectionery", pharmacy: "perfumery" };
  return BY_KIND[kind] ?? cls ?? "";
}
