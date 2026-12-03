// The mall's geometry (mall3d.ts), built cheap: everything that stands still is added to a Merger under a material
// key with its colour baked into the vertices, then merged — the whole mall is a few dozen draw calls on a phone.
// Builders here: palms in planters, benches, a shop's goods by trade, the escalators, the seven Haft-sin things.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ESC_RUN, FLOOR_H, type Escalator, type HaftSinId } from "@/lib/mall";

const KEEP = ["position", "normal", "uv", "color"];

/** Collects geometry per material key, colour baked in (`k` > 1 makes it glow past white for the bloom). */
export class Merger {
  private parts = new Map<string, THREE.BufferGeometry[]>();
  add(key: string, geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, m?: THREE.Matrix4, k = 1) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    for (const n of Object.keys(g.attributes)) if (!KEEP.includes(n)) g.deleteAttribute(n);
    const n = g.attributes.position.count;
    if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    const c = new THREE.Color(color).multiplyScalar(k), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) (col[i * 3] = c.r), (col[i * 3 + 1] = c.g), (col[i * 3 + 2] = c.b);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    (this.parts.get(key) ?? this.parts.set(key, []).get(key)!).push(g);
  }
  /** The merged geometry for a key (null when nothing was added); the pieces are let go. */
  take(key: string): THREE.BufferGeometry | null {
    const list = this.parts.get(key);
    if (!list?.length) return null;
    const out = mergeGeometries(list, false);
    for (const g of list) g.dispose();
    this.parts.delete(key);
    return out;
  }
  keys() {
    return [...this.parts.keys()];
  }
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
/** Place, turn (y, then x, z) and size a unit shape. */
export const at = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) =>
  new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, "YXZ")), _s.set(sx, sy, sz));

/** Unit shapes, shared (disposed with the mall). */
export class Shapes {
  readonly box = new THREE.BoxGeometry(1, 1, 1);
  readonly cyl8 = new THREE.CylinderGeometry(0.5, 0.5, 1, 8);
  readonly cyl16 = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
  readonly cone = new THREE.ConeGeometry(0.5, 1, 10);
  readonly ball = new THREE.SphereGeometry(0.5, 12, 8);
  readonly plane = new THREE.PlaneGeometry(1, 1);
  dispose() {
    for (const g of [this.box, this.cyl8, this.cyl16, this.cone, this.ball, this.plane]) g.dispose();
  }
}

/** A box from its centre and size (and a turn about y). */
export const boxAt = (M: Merger, S: Shapes, key: string, color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, ry = 0, k = 1) =>
  M.add(key, S.box, color, at(x, y, z, ry, w, h, d), k);

/** A date palm in a round stone planter. */
export function palm(M: Merger, S: Shapes, x: number, z: number, r: number, seed: number, lite: boolean) {
  M.add("solid", S.cyl16, 0xd8cbb0, at(x, 0.35, z, 0, r * 2, 0.7, r * 2));
  M.add("solid", S.cyl16, 0x3d2b1c, at(x, 0.71, z, 0, r * 1.8, 0.03, r * 1.8));
  const h = 3.2 + (seed % 5) * 0.25, segs = lite ? 5 : 8;
  for (let i = 0; i < segs; i++) {
    const t = i / segs, rr = 0.2 - t * 0.06;
    M.add("solid", S.cyl8, i % 2 ? 0x6b5236 : 0x7a5f3f, at(x + Math.sin(t * 1.2) * 0.12, 0.7 + (t + 0.5 / segs) * h, z, i * 0.4, rr * 2, h / segs, rr * 2));
  }
  const top = new THREE.Vector3(x + Math.sin(1.2) * 0.12, 0.7 + h, z);
  const fronds = lite ? 7 : 11;
  for (let f = 0; f < fronds; f++) M.add("leaf", frond(2.1 + ((seed + f) % 3) * 0.25, lite), f % 3 ? 0x3f7d34 : 0x4f9140, at(top.x, top.y, top.z, (f / fronds) * Math.PI * 2 + seed));
}

/** One palm frond: a strip that arches out and droops, narrowing to its tip (along +x). */
function frond(len: number, lite: boolean) {
  const n = lite ? 4 : 7, pos: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = t * len, y = Math.sin(t * Math.PI * 0.8) * 0.5 - t * t * 1.1, w = 0.32 * Math.sin(Math.min(1, t * 1.3 + 0.15) * Math.PI) + 0.02;
    pos.push(x, y, -w, x, y - 0.05, w);
    uv.push(t, 0, t, 1);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** A bench: wooden slats on steel legs (hx, hz: half its size; long along the bigger one). */
export function bench(M: Merger, S: Shapes, x: number, z: number, hx: number, hz: number) {
  const along = hx > hz, L = 2 * Math.max(hx, hz), D = 2 * Math.min(hx, hz), ry = along ? 0 : Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * (D / 4);
    M.add("solid", S.box, 0x9a6b3f, at(x + (along ? 0 : o), 0.45, z + (along ? o : 0), ry, L, 0.05, D / 5));
  }
  for (const s of [-1, 1]) M.add("metal", S.box, 0x2b2e33, at(x + (along ? s * (L / 2 - 0.15) : 0), 0.22, z + (along ? 0 : s * (L / 2 - 0.15)), ry, 0.06, 0.44, D));
}

/** What a shop shows by its trade, inside its box (local: x across the front, z into the shop, y up; w wide, d deep). */
export function shopGoods(M: Merger, S: Shapes, cls: string, color: string, w: number, d: number, place: THREE.Matrix4, seed: number) {
  const add = (key: string, geo: THREE.BufferGeometry, col: THREE.ColorRepresentation, m: THREE.Matrix4, k = 1) => M.add(key, geo, col, place.clone().multiply(m), k);
  const B = (key: string, col: THREE.ColorRepresentation, x: number, y: number, z: number, bw: number, bh: number, bd: number, k = 1) => add(key, S.box, col, at(x, y, z, 0, bw, bh, bd), k);
  const tint = new THREE.Color(color), r = (i: number) => ((seed * 9301 + i * 49297) % 233280) / 233280;
  const palette = [tint.getHex(), 0xf2efe8, 0x2b2b2b, 0xc9a26b, 0x7d8ea3, 0xb04a5a];
  const shelves = (n: number, item: (x: number, y: number, i: number) => void) => {
    for (let s = 0; s < 4; s++) B("solid", 0xe9e4da, 0, 0.35 + s * 0.55, d - 0.35, w - 1, 0.04, 0.5);
    for (let s = 0; s < 4; s++) for (let i = 0; i < n; i++) item(-w / 2 + 0.8 + ((w - 1.6) * (i + 0.5)) / n, 0.37 + s * 0.55, s * n + i);
  };
  const g = cls;
  if (/clothes|fashion|bag|sports|shoes/.test(g) && g !== "shoes") {
    for (const sx of [-1, 1]) {
      B("metal", 0xb8b8b8, sx * w * 0.22, 1.5, d * 0.55, 1.6, 0.03, 0.03);
      for (let i = 0; i < 7; i++) B("solid", palette[(i + seed) % palette.length], sx * w * 0.22 - 0.7 + i * 0.23, 1.05, d * 0.55, 0.06, 0.85, 0.42);
    }
    for (const sx of [-1, 1]) {
      // A mannequin in the window.
      add("solid", S.cyl8, 0xf1e9df, at(sx * w * 0.3, 0.9, 0.7, 0, 0.32, 1.1, 0.22));
      add("solid", S.ball, 0xf1e9df, at(sx * w * 0.3, 1.62, 0.7, 0, 0.22, 0.26, 0.22));
      add("solid", S.cyl8, palette[(seed + (sx > 0 ? 1 : 3)) % palette.length], at(sx * w * 0.3, 1.0, 0.7, 0, 0.4, 0.7, 0.3));
      B("solid", 0x2b2b2b, sx * w * 0.3, 0.05, 0.7, 0.5, 0.1, 0.5);
    }
    B("solid", 0xc9a26b, 0, 0.45, d * 0.35, 1.4, 0.9, 0.8);
  } else if (g === "shoes")
    shelves(6, (x, y, i) => {
      B("solid", palette[(i + seed) % palette.length], x - 0.06, y + 0.06, d - 0.35, 0.11, 0.1, 0.26);
      B("solid", palette[(i + seed) % palette.length], x + 0.07, y + 0.06, d - 0.35, 0.11, 0.1, 0.26);
    });
  else if (/mobile_phone|electronics|watches|optician|jewelry/.test(g)) {
    for (const sx of [-1, 1]) {
      B("solid", 0xf4f4f4, sx * w * 0.22, 0.45, d * 0.45, 1.8, 0.9, 0.6);
      B("glass", 0xffffff, sx * w * 0.22, 1.05, d * 0.45, 1.8, 0.3, 0.6);
      for (let i = 0; i < 5; i++) B("glow", g === "jewelry" ? 0xffd27a : 0xdfefff, sx * w * 0.22 - 0.7 + i * 0.35, 0.93, d * 0.45, 0.12, 0.02, 0.16, g === "jewelry" ? 2.2 : 1.6);
    }
    for (let i = 0; i < 4; i++) B("glow", i % 2 ? 0x6fc3ff : tint.getHex(), -w / 2 + 1.2 + i * ((w - 2.4) / 3), 1.9, d - 0.06, 1.1, 0.7, 0.03, 1.4);
  } else if (/carpet|handicraft/.test(g)) {
    for (let i = 0; i < 3; i++) B("carpet", 0xffffff, -w / 2 + 1.5 + i * ((w - 3) / 2), 1.75, d - 0.08, 1.5, 2.3, 0.03);
    for (let i = 0; i < 6; i++) B("solid", [0x8e1b1f, 0x1c2b5a, 0xa8742a][i % 3], -0.4 + (i % 2) * 0.8, 0.08 + Math.floor(i / 2) * 0.12, d * 0.4, 0.75, 0.11, 1.1);
    if (g === "handicraft") for (let i = 0; i < 4; i++) add("solid", S.ball, [0x1fa7b5, 0x173a8a, 0xc9a26b][i % 3], at(-w * 0.3 + i * 0.5, 1.05, 0.9, 0, 0.3, 0.42, 0.3));
  } else if (/cafe|ice_cream|confectionery|fast_food/.test(g)) {
    B("solid", 0x6b4a2f, 0, 0.55, d - 1.2, w - 1.6, 1.1, 0.7);
    B("solid", 0xd9c7a8, 0, 1.12, d - 1.2, w - 1.5, 0.05, 0.8);
    B("glow", 0xfff0d0, 0, 2.6, d - 0.05, w * 0.6, 0.9, 0.03, 1.5);
    if (g === "ice_cream" || g === "confectionery")
      for (let i = 0; i < 8; i++) B("glow", [0xff9ec4, 0xfff2b0, 0x9ee8c4, 0xc99a6b][i % 4], -w * 0.3 + i * (w * 0.6) / 7, 1.18, d - 1.2, 0.3, 0.06, 0.3, 1.2);
    for (let i = 0; i < 2; i++) {
      add("solid", S.cyl16, 0xf2efe8, at(-w * 0.2 + i * w * 0.4, 0.75, d * 0.3, 0, 0.7, 0.04, 0.7));
      add("metal", S.cyl8, 0x2b2e33, at(-w * 0.2 + i * w * 0.4, 0.38, d * 0.3, 0, 0.06, 0.75, 0.06));
    }
  } else if (/perfumery/.test(g))
    shelves(8, (x, y, i) => add("glass", S.cyl8, 0xffffff, at(x, y + 0.1, d - 0.35, 0, 0.08, 0.2, 0.08)));
  else
    shelves(5, (x, y, i) => B("solid", palette[Math.floor(r(i) * palette.length)], x, y + 0.14, d - 0.35, 0.3, 0.24 + r(i + 7) * 0.08, 0.3));
}

/** An escalator: the truss, a moving belt of steps (its own mesh), glass sides, black handrails over a lit strip. */
export function escalator(M: Merger, S: Shapes, e: Escalator): THREE.BufferGeometry {
  const W = 1.1, flat = 1, run = ESC_RUN, slopeLen = Math.hypot(run - 2 * flat, FLOOR_H), ang = Math.atan2(FLOOR_H, run - 2 * flat);
  const zBottom = e.z0, mid = (e.z0 + e.z1) / 2;
  // The truss under the slope: one long slanted box, brushed steel. (Going +z climbs: the slope tilts up towards +z.)
  M.add("metal", S.box, 0xc4c9d0, at(e.x, FLOOR_H / 2 - 0.55, mid, 0, W + 0.3, 0.9, slopeLen, -ang));
  for (const s of [-1, 1]) {
    // Glass sides and handrails, along the slope and the flat ends.
    M.add("glass", S.box, 0xffffff, at(e.x + s * (W / 2 + 0.08), FLOOR_H / 2 + 0.5, mid, 0, 0.03, 0.9, slopeLen, -ang));
    M.add("solid", S.box, 0x111111, at(e.x + s * (W / 2 + 0.08), FLOOR_H / 2 + 0.98, mid, 0, 0.08, 0.06, slopeLen + 0.2, -ang));
    M.add("glow", S.box, 0xcfe8ff, at(e.x + s * (W / 2 + 0.04), FLOOR_H / 2 + 0.06, mid, 0, 0.02, 0.03, slopeLen, -ang), 1.8);
    for (const [z, y] of [[zBottom + flat / 2, 0], [e.z1 - flat / 2, FLOOR_H]] as const) {
      M.add("glass", S.box, 0xffffff, at(e.x + s * (W / 2 + 0.08), y + 0.5, z, 0, 0.03, 0.9, flat));
      M.add("solid", S.box, 0x111111, at(e.x + s * (W / 2 + 0.08), y + 0.98, z, 0, 0.08, 0.06, flat));
    }
  }
  M.add("metal", S.box, 0xb5bac2, at(e.x, 0.01, zBottom - 0.4, 0, W + 0.3, 0.02, 0.8));
  // The belt of steps: flat, slope, flat (UVs in metres so the step texture repeats once per step, 0.4 m).
  const pts: [number, number][] = [[zBottom - 0.2, 0.02], [zBottom + flat, 0.02], [e.z1 - flat, FLOOR_H + 0.02], [e.z1 + 0.2, FLOOR_H + 0.02]];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  let along = 0;
  pts.forEach(([z, y], i) => {
    if (i) along += Math.hypot(z - pts[i - 1][0], y - pts[i - 1][1]);
    pos.push(e.x - W / 2, y, z, e.x + W / 2, y, z);
    uv.push(0, along / 0.4, 1, along / 0.4);
    if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
  });
  const belt = new THREE.BufferGeometry();
  belt.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  belt.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  belt.setIndex(idx);
  belt.computeVertexNormals();
  return belt;
}

/** One of the seven Haft-sin things, small (about 0.3 m), its base at y 0. */
export function haftsinThing(M: Merger, S: Shapes, key: string, id: HaftSinId, m: THREE.Matrix4) {
  const A = (geo: THREE.BufferGeometry, col: number, l: THREE.Matrix4, k = 1) => M.add(key, geo, col, m.clone().multiply(l), k);
  const bowl = (col: number) => (A(S.cyl16, 0xf7f3ea, at(0, 0.05, 0, 0, 0.26, 0.1, 0.26)), A(S.cyl16, col, at(0, 0.1, 0, 0, 0.22, 0.02, 0.22)));
  switch (id) {
    case "sabzeh":
      A(S.cyl16, 0xf7f3ea, at(0, 0.03, 0, 0, 0.3, 0.06, 0.3));
      for (let i = 0; i < 18; i++) {
        const a = i * 2.4, rr = 0.03 + (i % 5) * 0.022;
        A(S.cone, i % 2 ? 0x6fcf4a : 0x4caf50, at(Math.cos(a) * rr, 0.16, Math.sin(a) * rr, 0, 0.035, 0.22 + (i % 3) * 0.04, 0.035));
      }
      A(S.cyl16, 0xd81b2c, at(0, 0.1, 0, 0, 0.27, 0.025, 0.27));
      break;
    case "samanu":
      bowl(0x7a4a22);
      for (let i = 0; i < 4; i++) A(S.ball, 0xc9a26b, at(Math.cos(i * 1.6) * 0.05, 0.115, Math.sin(i * 1.6) * 0.05, 0, 0.03, 0.02, 0.03));
      break;
    case "senjed":
      bowl(0xb5652f);
      for (let i = 0; i < 7; i++) A(S.ball, 0xc8783a, at(Math.cos(i) * 0.06, 0.13, Math.sin(i) * 0.06, 0, 0.045, 0.035, 0.045));
      break;
    case "sir":
      A(S.ball, 0xf3efe2, at(0, 0.1, 0, 0, 0.2, 0.18, 0.2));
      for (let i = 0; i < 6; i++) A(S.ball, 0xe8e0cc, at(Math.cos(i) * 0.06, 0.1, Math.sin(i) * 0.06, 0, 0.09, 0.17, 0.09));
      A(S.cone, 0xd8ccb0, at(0, 0.23, 0, 0, 0.05, 0.1, 0.05));
      break;
    case "sib":
      A(S.ball, 0xd32030, at(0, 0.1, 0, 0, 0.2, 0.18, 0.2));
      A(S.cyl8, 0x5a3a1a, at(0, 0.21, 0, 0, 0.012, 0.05, 0.012));
      A(S.box, 0x4caf50, at(0.03, 0.22, 0, 0.5, 0.06, 0.008, 0.03));
      break;
    case "somagh":
      bowl(0x7b1e2e);
      A(S.cone, 0x8e2436, at(0, 0.13, 0, 0, 0.18, 0.05, 0.18));
      break;
    case "serkeh":
      A(S.cyl16, 0xb87a22, at(0, 0.09, 0, 0, 0.12, 0.18, 0.12), 1.1);
      A(S.cone, 0xb87a22, at(0, 0.21, 0, 0, 0.12, 0.08, 0.12));
      A(S.cyl8, 0x3b2a1a, at(0, 0.27, 0, 0, 0.04, 0.05, 0.04));
      break;
  }
}
