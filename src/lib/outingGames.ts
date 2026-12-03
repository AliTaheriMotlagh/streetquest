// Rules of the 3D outings that aren't parasail or diving (pure; tests/outingGames.test.ts). Drawn by
// components/drive/outing/*.ts, chosen per real outing in lib/outings3d.ts.
//  - ride: steer a jet ski / boat / banana tow / mangrove boat through the buoy gates in order, pick up what floats
//    on the way (dolphins to photograph, fish under a glass boat, birds in the mangroves); the stick's up is throttle.
//  - cable: a cable car climbs on its own; look round and take photos of the sights (Milad tower, Damavand, an
//    eagle…) — the closer to the middle of the frame, the more points; 12 shots.
//  - slope: a mountain sled on rails (Tochal, Eynali) or a snow tube: gravity does the work, you brake — too fast
//    into a bend and the safety brake grabs you; riding close to the limit scores.
//  - dunes: a buggy or a jeep over the dunes (Yazd's sand sea at dusk, the Kaluts' giant ridges): reach every flag
//    before time's up, jumps off the crests score.
// Units: metres, seconds; y up; yaw 0 looks along −z, a positive yaw turns left (as in the city).
import { rng } from "./geo";
import { msg } from "./i18n";
import { axes, seaStars, type SeaInput, type V3 } from "./seaFun";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const G = 9.81;
export type P2 = { x: number; z: number };
type Last<H extends string> = null | { t: number; how: H; pts?: number };

// ------------------------------------------------------------------------------------------------ ride
export type RideVariant = "jetski" | "boat" | "banana" | "mangrove" | "dolphin" | "glass";
/**
 * max/accel: m/s, m/s²; turn: rad/s at speed; grip: how fast the hull's drift catches up with where it points (1/s);
 * gateW: gate width; channel: half-width of a mangrove channel (0 = open water); radius: size of the loop; bonus:
 * how many things to pick up and how close (bonusR); boost: the jet ski's boost button.
 */
export type RideSpec = { max: number; accel: number; turn: number; grip: number; gateW: number; channel: number; gates: number; radius: number; bonus: number; bonusR: number; boost: boolean };
export const RIDE: Record<RideVariant, RideSpec> = {
  jetski: { max: 24, accel: 9, turn: 2.1, grip: 2, gateW: 14, channel: 0, gates: 12, radius: 260, bonus: 10, bonusR: 4, boost: true },
  boat: { max: 15, accel: 5, turn: 1.15, grip: 2.8, gateW: 18, channel: 0, gates: 10, radius: 260, bonus: 8, bonusR: 5, boost: false },
  banana: { max: 13, accel: 5, turn: 1.2, grip: 2.8, gateW: 20, channel: 0, gates: 10, radius: 230, bonus: 8, bonusR: 5, boost: false },
  mangrove: { max: 6.5, accel: 3, turn: 1.35, grip: 4, gateW: 10, channel: 9, gates: 12, radius: 170, bonus: 10, bonusR: 4.5, boost: false },
  dolphin: { max: 12, accel: 5, turn: 1.25, grip: 3, gateW: 20, channel: 0, gates: 8, radius: 240, bonus: 12, bonusR: 7, boost: false },
  glass: { max: 6, accel: 2.5, turn: 0.95, grip: 4, gateW: 16, channel: 0, gates: 8, radius: 150, bonus: 12, bonusR: 6, boost: false },
};
/** A gate: its middle, the way through it (unit tangent) and its width. */
export type Gate = P2 & { tx: number; tz: number; w: number };
/** pts: the course line (a closed loop, ~3 m apart); par: a good time (s); limit: when time's up. */
export type RideCourse = { pts: P2[]; cum: number[]; len: number; gates: Gate[]; bonus: V3[]; par: number; limit: number };

/** A closed Catmull-Rom loop through k points round the middle, sampled ~3 m apart. */
function loopLine(r: () => number, radius: number, k: number): P2[] {
  const ctrl = Array.from({ length: k }, (_, i) => {
    const a = (i / k) * Math.PI * 2, rr = radius * (0.65 + 0.5 * r());
    return { x: Math.cos(a) * rr, z: Math.sin(a) * rr * 0.8 };
  });
  const at = (i: number) => ctrl[((i % k) + k) % k]!;
  const out: P2[] = [];
  for (let i = 0; i < k; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    const steps = Math.max(4, Math.round(Math.hypot(p2.x - p1.x, p2.z - p1.z) / 3));
    for (let j = 0; j < steps; j++) {
      const u = j / steps, u2 = u * u, u3 = u2 * u;
      const cr = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
      out.push({ x: cr(p0.x, p1.x, p2.x, p3.x), z: cr(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  return out;
}
/** Where the line is `s` metres along it, and which way it goes there. */
export function alongLine(pts: P2[], cum: number[], s: number): P2 & { tx: number; tz: number } {
  const len = cum[cum.length - 1]!;
  s = ((s % len) + len) % len;
  let i = 0;
  while (i < cum.length - 2 && cum[i + 1]! < s) i++;
  const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
  const seg = cum[i + 1]! - cum[i]! || 1, u = (s - cum[i]!) / seg;
  const dx = b.x - a.x, dz = b.z - a.z, n = Math.hypot(dx, dz) || 1;
  return { x: a.x + dx * u, z: a.z + dz * u, tx: dx / n, tz: dz / n };
}
/** The nearest point of a closed line to (x, z), and how far it is. */
export function nearestOnLine(pts: P2[], x: number, z: number): P2 & { d: number } {
  let best = { x: pts[0]!.x, z: pts[0]!.z, d: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]!, b = pts[(i + 1) % pts.length]!;
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const u = clamp(((x - a.x) * dx + (z - a.z) * dz) / l2, 0, 1);
    const px = a.x + dx * u, pz = a.z + dz * u, d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { x: px, z: pz, d };
  }
  return best;
}

export function rideCourse(seed: number, v: RideVariant): RideCourse {
  const spec = RIDE[v], r = rng(seed);
  const pts = loopLine(r, spec.radius, v === "mangrove" ? 9 : 7);
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i % pts.length]!.x - pts[i - 1]!.x, pts[i % pts.length]!.z - pts[i - 1]!.z));
  const len = cum[cum.length - 1]!;
  // The gates share the loop; the last is where you start (the finish line).
  const gates = Array.from({ length: spec.gates }, (_, i) => ({ ...alongLine(pts, cum, (len * (i + 1)) / spec.gates), w: spec.gateW }));
  const bonus = Array.from({ length: spec.bonus }, (_, j) => {
    const p = alongLine(pts, cum, (len * (j + 0.5)) / spec.bonus), off = (r() * 2 - 1) * Math.min(spec.gateW * 0.45, spec.channel || 99) * (v === "mangrove" ? 0.6 : 1);
    return { x: p.x - p.tz * off, y: 0, z: p.z + p.tx * off };
  });
  const par = len / (spec.max * 0.75);
  return { pts, cum, len, gates, bonus, par, limit: Math.round(par * 2 + 20) };
}

export type RideState = {
  t: number; x: number; z: number; yaw: number; speed: number; vx: number; vz: number;
  /** The gate to go through next (= gates passed). */
  next: number;
  got: boolean[]; points: number;
  /** The jet ski's boost left (0..1), mangrove bumps, and a short wait before the next bump counts. */
  boost: number; hits: number; bump: number;
  done: null | "finish" | "time";
  last: Last<"gate" | "bonus" | "bump">;
};
export function startRide(c: RideCourse): RideState {
  const p = c.pts[0]!, q = c.pts[1]!, n = Math.hypot(q.x - p.x, q.z - p.z) || 1;
  return { t: 0, x: p.x, z: p.z, yaw: Math.atan2(-(q.x - p.x) / n, -(q.z - p.z) / n), speed: 0, vx: 0, vz: 0, next: 0, got: c.bonus.map(() => false), points: 0, boost: 1, hits: 0, bump: 0, done: null, last: null };
}
/** Did a move from (x0,z0) to (x1,z1) go through the gate, the right way and between its buoys? */
export function throughGate(x0: number, z0: number, x1: number, z1: number, g: Gate): boolean {
  const before = (x0 - g.x) * g.tx + (z0 - g.z) * g.tz, after = (x1 - g.x) * g.tx + (z1 - g.z) * g.tz;
  if (!(before < 0 && after >= 0)) return false;
  const u = before / (before - after);
  const cx = x0 + (x1 - x0) * u, cz = z0 + (z1 - z0) * u;
  return Math.abs((cx - g.x) * -g.tz + (cz - g.z) * g.tx) <= g.w / 2;
}

export function stepRide(s: RideState, input: SeaInput, dt: number, c: RideCourse, spec: RideSpec): RideState {
  if (s.done) return s;
  const a = axes(input), t = s.t + dt;
  const boosting = spec.boost && input.act && s.boost > 0.02 && a.y >= 0;
  const boost = clamp(s.boost + (boosting ? -0.35 : 0.08) * dt, 0, 1);
  const top = spec.max * (boosting ? 1.35 : 1);
  let speed = s.speed + (a.y >= 0 ? a.y * spec.accel * (boosting ? 1.6 : 1) : a.y * spec.accel * 1.5) * dt;
  speed -= speed * 0.18 * dt; // the water holds you back; let go and you coast to a stop
  if (speed > top) speed = Math.max(top, speed - spec.accel * 2 * dt);
  speed = Math.max(-2.5, speed);
  // Steering bites with speed; the hull drifts until the water catches it (grip).
  const bite = clamp(Math.abs(speed) / 6, 0.25, 1);
  const yaw = s.yaw - a.x * spec.turn * bite * dt * (speed >= 0 ? 1 : -1);
  const hx = -Math.sin(yaw), hz = -Math.cos(yaw), k = Math.min(1, spec.grip * dt);
  let vx = s.vx + (hx * speed - s.vx) * k, vz = s.vz + (hz * speed - s.vz) * k;
  let x = s.x + vx * dt, z = s.z + vz * dt;
  let { hits, points, last } = s;
  let bump = Math.max(0, s.bump - dt);
  if (spec.channel > 0) {
    const near = nearestOnLine(c.pts, x, z);
    if (near.d > spec.channel) {
      const over = near.d - spec.channel;
      x -= ((x - near.x) / near.d) * over;
      z -= ((z - near.z) / near.d) * over;
      if (bump <= 0) {
        hits++;
        bump = 1;
        speed *= 0.5;
        vx *= 0.5;
        vz *= 0.5;
        points = Math.max(0, points - 20);
        last = { t, how: "bump" };
      }
    }
  }
  const r = Math.hypot(x, z), lim = spec.radius * 1.9;
  if (r > lim) (x *= lim / r), (z *= lim / r);
  let next = s.next;
  const g = c.gates[next];
  if (g && throughGate(s.x, s.z, x, z, g)) (next++, (points += 100), (last = { t, how: "gate", pts: 100 }));
  const got = s.got.map((done, i) => {
    if (done) return true;
    const b = c.bonus[i]!;
    if (Math.hypot(b.x - x, b.z - z) > spec.bonusR) return false;
    points += 50;
    last = { t, how: "bonus", pts: 50 };
    return true;
  });
  let done: RideState["done"] = null;
  if (next >= c.gates.length) (done = "finish"), (points += Math.max(0, Math.round((c.limit - t) * 10)));
  else if (t >= c.limit) done = "time";
  return { t, x, z, yaw, speed, vx, vz, next, got, points, boost, hits, bump, done, last };
}
export function rideStars(s: RideState, c: RideCourse): number {
  if (s.done !== "finish") return s.next > 0 ? 1 : 0;
  const share = s.got.filter(Boolean).length / Math.max(1, c.bonus.length);
  return share >= 0.6 && s.t <= c.par * 1.3 && s.hits <= 2 ? 3 : 2;
}

// ------------------------------------------------------------------------------------------------ cable car
export type CableTheme = "alborz" | "caspian" | "kish";
/** len: how far it runs (m, uphill along −z); rise: how much higher the top is; dur: the ride (s); tower height. */
export type CableSpec = { len: number; rise: number; towers: number; dur: number; sag: number; towerH: number };
export const CABLE: Record<CableTheme, CableSpec> = {
  alborz: { len: 2600, rise: 950, towers: 6, dur: 80, sag: 22, towerH: 45 },
  caspian: { len: 1700, rise: 520, towers: 5, dur: 70, sag: 18, towerH: 40 },
  kish: { len: 1000, rise: 30, towers: 5, dur: 60, sag: 5, towerH: 30 },
};
export const cableTheme = (theme: string): CableTheme => (theme === "caspian" || theme === "kish" ? theme : "alborz");
/** The ground under the line (u = 0 at the bottom station … 1 at the top). */
export const cableGround = (spec: CableSpec, u: number) => spec.rise * (0.85 * u + 0.15 * u * u);
/** The cable's height `d` metres along: straight between the tower tops, sagging in each span. */
export function cableY(spec: CableSpec, d: number): number {
  const u = clamp(d / spec.len, 0, 1), span = 1 / spec.towers;
  const i = Math.min(spec.towers - 1, Math.floor(u / span)), w = (u - i * span) / span;
  const top = (j: number) => cableGround(spec, j * span) + (j === 0 || j === spec.towers ? 12 : spec.towerH);
  const sag = spec.sag * (i === 0 || i === spec.towers - 1 ? 0.5 : 1); // the spans off the stations are short-towered
  return top(i) + (top(i + 1) - top(i)) * w - sag * 4 * w * (1 - w);
}
/** The cabin at time t: slow off the bottom station, slow into the top (a cycloid ease). */
export function cabinAt(spec: CableSpec, t: number): V3 & { u: number } {
  const s = clamp(t / spec.dur, 0, 1), e = s - Math.sin(2 * Math.PI * s) / (2 * Math.PI), d = e * spec.len;
  return { x: 0, y: cableY(spec, d) - 4, z: d ? -d : 0, u: e };
}
/** A sight to photograph: label (msg(): t() at the HUD), how big it is (m) and its points; `move` ones fly. */
export type Sight = { id: string; label: string; emoji: string; look: "tower" | "arch" | "peak" | "bird" | "fall" | "ship" | "palace" | "sea" | "boat" | "village"; at: V3; r: number; pts: number; move?: boolean };
export const SIGHTS: Record<CableTheme, Sight[]> = {
  alborz: [
    { id: "milad", label: msg("Milad Tower"), emoji: "🗼", look: "tower", at: { x: -2500, y: -700, z: 11000 }, r: 220, pts: 120 },
    { id: "azadi", label: msg("Azadi Tower"), emoji: "🏛️", look: "arch", at: { x: -7000, y: -800, z: 14000 }, r: 60, pts: 220 },
    { id: "damavand", label: msg("Mount Damavand"), emoji: "🏔️", look: "peak", at: { x: 52000, y: 3700, z: -9000 }, r: 2600, pts: 100 },
    { id: "tochal", label: msg("Tochal peak"), emoji: "⛰️", look: "peak", at: { x: 400, y: 1450, z: -3600 }, r: 300, pts: 80 },
    { id: "eagle", label: msg("A golden eagle"), emoji: "🦅", look: "bird", at: { x: 0, y: 0, z: 0 }, r: 3, pts: 250, move: true },
  ],
  caspian: [
    { id: "sea", label: msg("The Caspian Sea"), emoji: "🌊", look: "sea", at: { x: 0, y: -40, z: 5000 }, r: 1500, pts: 70 },
    { id: "palace", label: msg("The old Ramsar hotel"), emoji: "🏨", look: "palace", at: { x: 360, y: -30, z: 700 }, r: 40, pts: 160 },
    { id: "falls", label: msg("A forest waterfall"), emoji: "💧", look: "fall", at: { x: -280, y: 0, z: -1000 }, r: 25, pts: 180 },
    { id: "village", label: msg("A village of tea gardens"), emoji: "🍵", look: "village", at: { x: 420, y: 0, z: -1350 }, r: 60, pts: 130 },
    { id: "eagle", label: msg("A golden eagle"), emoji: "🦅", look: "bird", at: { x: 0, y: 0, z: 0 }, r: 3, pts: 250, move: true },
  ],
  kish: [
    { id: "greek", label: msg("The Greek ship"), emoji: "🚢", look: "ship", at: { x: 650, y: 0, z: 260 }, r: 45, pts: 160 },
    { id: "palace", label: msg("Mariam palace"), emoji: "🕌", look: "palace", at: { x: -520, y: 0, z: -650 }, r: 40, pts: 130 },
    { id: "dhow", label: msg("A sailing dhow"), emoji: "⛵", look: "boat", at: { x: 420, y: 0, z: -300 }, r: 12, pts: 200, move: true },
    { id: "sea", label: msg("Turquoise water"), emoji: "🏝️", look: "sea", at: { x: 2500, y: 0, z: -400 }, r: 900, pts: 60 },
    { id: "gull", label: msg("A gull"), emoji: "🕊️", look: "bird", at: { x: 0, y: 0, z: 0 }, r: 1.5, pts: 250, move: true },
  ],
};
/** Where a sight is at time t (the bird circles near the line, the dhow sails). */
export function sightAt(theme: CableTheme, sg: Sight, t: number): V3 {
  if (!sg.move) return sg.at;
  const spec = CABLE[theme];
  if (sg.look === "boat") return { x: sg.at.x + Math.sin(t * 0.05) * 220, y: 0, z: sg.at.z + Math.cos(t * 0.05) * 160 };
  const mid = -spec.len * 0.5;
  return { x: 70 + Math.cos(t * 0.22) * 130, y: cableGround(spec, 0.5) + 70 + Math.sin(t * 0.5) * 18 + (theme === "kish" ? 0 : 60), z: mid + Math.sin(t * 0.22) * 150 + spec.len * 0.25 * Math.sin(t * 0.03) };
}
/** Film in the camera, and the half-angle (rad) a sight must be within to count. */
export const FILM = 12, SNAP_HALF = (11 * Math.PI) / 180;
export type CableState = { t: number; yaw: number; pitch: number; film: number; best: number[]; points: number; done: null | "end"; last: null | { t: number; how: "shot" | "miss"; pts?: number; i?: number } };
/** Where the cabin first looks: up the line at the cabins, towers and the peak from Tochal's bottom station (the city
 * is behind — turn round as you climb), out to sea at Ramsar, at the Greek ship over Kish's water. */
const START_LOOK: Record<CableTheme, { yaw: number; pitch: number }> = {
  alborz: { yaw: 0, pitch: 0.12 },
  caspian: { yaw: Math.PI, pitch: -0.1 },
  kish: { yaw: Math.atan2(-650, -260), pitch: -0.12 },
};
export const startCable = (theme: CableTheme): CableState => ({ t: 0, ...START_LOOK[theme], film: FILM, best: SIGHTS[theme].map(() => 0), points: 0, done: null, last: null });
/** The way the camera looks for a yaw and pitch. */
export const lookDir = (yaw: number, pitch: number): V3 => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
export function stepCable(s: CableState, input: SeaInput, dt: number, theme: CableTheme): CableState {
  if (s.done) return s;
  const a = axes(input), t = s.t + dt;
  return { ...s, t, yaw: s.yaw - a.x * 1.2 * dt, pitch: clamp(s.pitch + a.y * 0.9 * dt, -1.2, 0.7), done: t >= CABLE[theme].dur ? "end" : null };
}
/** Drag to look: turn the camera by this much (rad). */
export const lookCable = (s: CableState, dyaw: number, dpitch: number): CableState => ({ ...s, yaw: s.yaw + dyaw, pitch: clamp(s.pitch + dpitch, -1.2, 0.7) });
/**
 * Take a photo: the sight nearest the middle of the frame (within SNAP_HALF, or within its own size when it's big),
 * scored by how well it's framed; a better photo of the same sight replaces the old one.
 */
export function snapCable(s: CableState, theme: CableTheme): CableState {
  if (s.done || s.film <= 0) return s;
  const cab = cabinAt(CABLE[theme], s.t), d = lookDir(s.yaw, s.pitch);
  let pick = -1, score = 0;
  SIGHTS[theme].forEach((sg, i) => {
    const p = sightAt(theme, sg, s.t), vx = p.x - cab.x, vy = p.y - cab.y, vz = p.z - cab.z, n = Math.hypot(vx, vy, vz) || 1;
    const ang = Math.acos(clamp((vx * d.x + vy * d.y + vz * d.z) / n, -1, 1));
    const half = Math.max(SNAP_HALF, Math.min(0.5, Math.atan(sg.r / n)));
    if (ang > half) return;
    const sc = Math.round(sg.pts * (0.5 + 0.5 * (1 - ang / half)));
    if (sc > score) (score = sc), (pick = i);
  });
  const best = s.best.slice();
  let gained = 0;
  if (pick >= 0 && score > best[pick]!) (gained = score - best[pick]!), (best[pick] = score);
  return { ...s, film: s.film - 1, best, points: s.points + gained, last: pick >= 0 ? { t: s.t, how: "shot", pts: score, i: pick } : { t: s.t, how: "miss" } };
}
export const cableStars = (s: CableState) => seaStars(s.best.filter((b) => b > 0).length, s.best.length);

// ------------------------------------------------------------------------------------------------ slope
export type SlopeVariant = "coaster" | "tube";
/** len: track length (m); lat: the most sideways g a bend takes; brake: m/s²; drag: air (per v²); grade range. */
export type SlopeSpec = { len: number; lat: number; brake: number; drag: number; grade: [number, number]; radius: [number, number]; top: number };
export const SLOPE: Record<SlopeVariant, SlopeSpec> = {
  coaster: { len: 1000, lat: 1.6, brake: 7, drag: 0.006, grade: [0.1, 0.24], radius: [14, 30], top: 200 },
  tube: { len: 560, lat: 1.3, brake: 5, drag: 0.008, grade: [0.08, 0.18], radius: [16, 34], top: 90 },
};
/** A metre of track: where, which way (yaw), its bend (1/m, + = left) and how steep (drop per metre). */
export type TrackPt = V3 & { yaw: number; k: number; grade: number; s: number };
export function slopeTrack(seed: number, v: SlopeVariant): TrackPt[] {
  const spec = SLOPE[v], r = rng(seed);
  const pts: TrackPt[] = [];
  let x = 0, y = spec.top, z = 0, yaw = 0, s = 0;
  const step = (k: number, grade: number) => {
    yaw += k;
    x -= Math.sin(yaw);
    z -= Math.cos(yaw);
    y -= grade;
    s += 1;
    pts.push({ x, y, z, yaw, k, grade, s });
  };
  pts.push({ x, y, z, yaw, k: 0, grade: spec.grade[0], s: 0 });
  // A gentle start, then straights and bends — each bend turns back towards the fall line when it has wandered.
  for (let i = 0; i < 25; i++) step(0, spec.grade[0]);
  while (s < spec.len) {
    const g = spec.grade[0] + r() * (spec.grade[1] - spec.grade[0]);
    const straight = Math.round(18 + r() * 40);
    for (let i = 0; i < straight && s < spec.len; i++) step(0, g);
    let sign = Math.abs(yaw) > 0.9 ? -Math.sign(yaw) : r() < 0.5 ? -1 : 1;
    let room = sign * yaw < 0 ? Math.abs(yaw) + 2 : 2 - Math.abs(yaw);
    if (room < 0.6) (sign = -sign), (room = Math.abs(yaw) + 2);
    const R = spec.radius[0] + r() * (spec.radius[1] - spec.radius[0]), ang = Math.min(room, 0.7 + r() * 1.9);
    const n = Math.round(ang * R);
    for (let i = 0; i < n && s < spec.len; i++) step(sign / R, g * 0.8);
  }
  for (let i = 0; i < 30; i++) step(0, 0.02); // the run-out into the bottom station
  return pts;
}
/** The tightest bend in the next `ahead` metres, as the fastest safe speed there (m/s; Infinity on a straight). */
export function safeAhead(track: TrackPt[], s: number, spec: SlopeSpec, ahead = 45): number {
  let k = 0;
  for (let i = Math.max(0, Math.floor(s)); i < Math.min(track.length, s + ahead); i++) k = Math.max(k, Math.abs(track[i]!.k));
  return k > 0 ? Math.sqrt((spec.lat * G) / k) : Infinity;
}
export type SlopeState = { t: number; s: number; v: number; latG: number; over: number; crashes: number; points: number; close: number; done: null | "finish"; last: Last<"crash" | "close"> };
/** Let go at the top already rolling (the lift brings you up and lets you off at walking-and-a-bit pace). */
export const startSlope = (): SlopeState => ({ t: 0, s: 0, v: 3.5, latG: 0, over: 0, crashes: 0, points: 0, close: 0, done: null, last: null });
/** A good time for the track (s). */
export const slopePar = (track: TrackPt[], v: SlopeVariant) => track.length / (v === "coaster" ? 10.5 : 8);
export function stepSlope(st: SlopeState, input: SeaInput, dt: number, track: TrackPt[], v: SlopeVariant): SlopeState {
  if (st.done) return st;
  const spec = SLOPE[v], a = axes(input), t = st.t + dt;
  const p = track[Math.min(track.length - 1, Math.floor(st.s))]!;
  const brake = Math.max(0, -a.y) * spec.brake;
  const push = st.v < 3 && a.y > 0 ? 1.5 * a.y : 0; // push off from the top
  let vv = st.v + ((G * p.grade) / Math.sqrt(1 + p.grade * p.grade) - spec.drag * st.v * st.v - 0.25 - brake + push) * dt;
  vv = Math.max(0, vv);
  const s = st.s + vv * dt;
  const latG = (vv * vv * Math.abs(p.k)) / G;
  let { over, crashes, points, close, last } = st;
  if (latG > spec.lat) over += dt;
  else over = Math.max(0, over - dt * 2);
  if (over > 0.35) {
    // Too fast for the bend: the safety brake grabs (a jolt, slow, points lost).
    over = 0;
    vv = 3;
    crashes++;
    points = Math.max(0, points - 150);
    last = { t, how: "crash" };
  } else if (latG > spec.lat * 0.8 && latG <= spec.lat) {
    points += 80 * dt;
    if (close < 0.001 || !last || t - last.t > 2) last = { t, how: "close" };
    close += dt;
  }
  let done: SlopeState["done"] = null;
  if (s >= track.length - 1) (done = "finish"), (points += Math.max(0, Math.round((slopePar(track, v) * 1.4 - t) * 40)) + (crashes === 0 ? 200 : 0));
  return { t, s: Math.min(s, track.length - 1), v: vv, latG, over, crashes, points: Math.round(points * 100) / 100, close, done, last };
}
export function slopeStars(st: SlopeState, track: TrackPt[], v: SlopeVariant): number {
  if (!st.done) return 0;
  if (st.crashes === 0 && st.t <= slopePar(track, v) * 1.15) return 3;
  return st.crashes <= 1 ? 2 : 1;
}

// ------------------------------------------------------------------------------------------------ dunes
export type DuneVariant = "buggy" | "jeep";
export type DuneTheme = "desert" | "kaluts";
export type DuneSpec = { max: number; accel: number; turn: number; flags: number; radius: number; limit: number };
export const DUNES: Record<DuneVariant, DuneSpec> = {
  buggy: { max: 22, accel: 8, turn: 1.7, flags: 8, radius: 380, limit: 150 },
  jeep: { max: 17, accel: 6, turn: 1.25, flags: 7, radius: 340, limit: 150 },
};
/** Sand height: Yazd's big rolling dunes, or the Kaluts' flat pan between the ridges. */
export function duneY(x: number, z: number, theme: DuneTheme): number {
  if (theme === "kaluts") return 1.2 * Math.sin(x * 0.02) * Math.cos(z * 0.025) + 0.3 * Math.sin(x * 0.15 + z * 0.1);
  // Each dune: a long gentle back up to a sharp crest (the slip face) — what throws a car in the air.
  const crest = (p: number) => Math.pow(1 - Math.abs(Math.sin(p)), 1.5);
  return 9 * crest(x * 0.014 + 0.8 * Math.sin(z * 0.009)) + 3 * crest((x * 0.6 + z * 0.8) * 0.035) + 0.25 * Math.sin(x * 0.2 + z * 0.17);
}
/** A Kalut ridge: an ellipse on the ground (half-length a along `rot`, half-width b) standing h metres tall. */
export type Ridge = P2 & { a: number; b: number; h: number; rot: number };
export function kalutRidges(seed: number, radius: number): Ridge[] {
  const r = rng(seed), out: Ridge[] = [];
  for (let i = 0; out.length < 34 && i < 400; i++) {
    const ang = r() * Math.PI * 2, d = 40 + Math.sqrt(r()) * radius * 1.1;
    const rg = { x: Math.cos(ang) * d, z: Math.sin(ang) * d, a: 22 + r() * 40, b: 7 + r() * 9, h: 12 + r() * 22, rot: 2.8 + (r() - 0.5) * 0.3 };
    if (out.every((o) => Math.hypot(o.x - rg.x, o.z - rg.z) > o.a + rg.a + 12)) out.push(rg);
  }
  return out;
}
/** How far inside a ridge a point is (≥ 1 = outside), in the ellipse's own units. */
export function ridgeRho(rg: Ridge, x: number, z: number): number {
  const dx = x - rg.x, dz = z - rg.z, c = Math.cos(rg.rot), s = Math.sin(rg.rot);
  const u = (dx * c + dz * s) / rg.a, w = (-dx * s + dz * c) / rg.b;
  return Math.hypot(u, w);
}
export function duneFlags(seed: number, v: DuneVariant, ridges: Ridge[], theme: DuneTheme): V3[] {
  const spec = DUNES[v], r = rng(seed ^ 0x5bd1e995), out: V3[] = [];
  for (let i = 0; out.length < spec.flags && i < 500; i++) {
    const ang = (out.length / spec.flags) * Math.PI * 2 + r() * 0.7, d = 70 + r() * (spec.radius - 90);
    const x = Math.cos(ang) * d, z = Math.sin(ang) * d;
    if (ridges.some((rg) => ridgeRho({ ...rg, a: rg.a + 10, b: rg.b + 10 }, x, z) < 1)) continue;
    out.push({ x, y: duneY(x, z, theme), z });
  }
  return out;
}
export const FLAG_R = 7;
export type DuneState = { t: number; x: number; y: number; z: number; yaw: number; speed: number; vy: number; air: number; got: boolean[]; points: number; hits: number; done: null | "all" | "time"; last: Last<"flag" | "jump" | "hit" | "land"> };
export const startDunes = (flags: V3[], theme: DuneTheme): DuneState => ({ t: 0, x: 0, y: duneY(0, 0, theme), z: 0, yaw: 0, speed: 0, vy: 0, air: 0, got: flags.map(() => false), points: 0, hits: 0, done: null, last: null });
export function stepDunes(s: DuneState, input: SeaInput, dt: number, flags: V3[], ridges: Ridge[], theme: DuneTheme, spec: DuneSpec): DuneState {
  if (s.done) return s;
  const a = axes(input), t = s.t + dt;
  const flying = s.y > duneY(s.x, s.z, theme) + 0.05;
  const hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw);
  let speed = s.speed;
  if (!flying) {
    const grade = duneY(s.x + hx, s.z + hz, theme) - duneY(s.x, s.z, theme);
    speed += (a.y * spec.accel * (a.y < 0 ? 1.4 : 1) - G * grade * 0.7) * dt;
    speed -= speed * 0.22 * dt; // sand drags
  }
  speed = clamp(speed, -4, spec.max);
  const yaw = s.yaw - a.x * spec.turn * clamp(Math.abs(speed) / 5, 0.3, 1) * (flying ? 0.3 : 1) * dt * (speed >= 0 ? 1 : -1);
  let x = s.x - Math.sin(yaw) * speed * dt, z = s.z - Math.cos(yaw) * speed * dt;
  let { hits, points, last, air } = s;
  const r = Math.hypot(x, z), lim = spec.radius * 1.25;
  if (r > lim) (x *= lim / r), (z *= lim / r), (speed *= 0.9);
  for (const rg of ridges) {
    const rho = ridgeRho(rg, x, z);
    if (rho >= 1) continue;
    // Pushed back out to the ridge's edge (along the line from its middle), slowed down hard.
    if (rho < 0.05) (x = rg.x - Math.sin(rg.rot) * rg.b), (z = rg.z + Math.cos(rg.rot) * rg.b); // dead centre: out the side
    else (x = rg.x + (x - rg.x) / rho), (z = rg.z + (z - rg.z) / rho);
    speed *= 0.4;
    hits++;
    last = { t, how: "hit" };
  }
  const ground = duneY(x, z, theme);
  let y: number, vy: number;
  if (flying) {
    vy = s.vy - G * dt;
    y = s.y + vy * dt;
    air += dt;
    if (y <= ground) {
      if (air > 0.5) (points += Math.round(air * 120)), (last = { t, how: "jump", pts: Math.round(air * 120) });
      if (vy < -11) (speed *= 0.55), (last = { t, how: "land" });
      y = ground;
      vy = 0;
      air = 0;
    }
  } else {
    const follow = (ground - s.y) / dt;
    if (speed > 6 && s.vy > 1 && follow < s.vy - G * dt) {
      // Over a crest faster than the sand falls away: airborne.
      vy = s.vy - G * dt;
      y = Math.max(ground + 0.06, s.y + vy * dt);
      air = dt;
    } else (y = ground), (vy = follow);
  }
  const got = s.got.map((done, i) => {
    if (done) return true;
    const f = flags[i]!;
    if (Math.hypot(f.x - x, f.z - z) > FLAG_R) return false;
    points += 150;
    last = { t, how: "flag", pts: 150 };
    return true;
  });
  let done: DuneState["done"] = null;
  if (got.every(Boolean)) (done = "all"), (points += Math.max(0, Math.round((spec.limit - t) * 8)));
  else if (t >= spec.limit) done = "time";
  return { t, x, y, z, yaw, speed, vy, air, got, points, hits, done, last };
}
export function duneStars(s: DuneState): number {
  const n = s.got.filter(Boolean).length;
  return s.done === "all" ? 3 : Math.min(2, seaStars(n, s.got.length));
}
