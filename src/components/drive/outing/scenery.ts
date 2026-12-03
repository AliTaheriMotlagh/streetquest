// Scenery the outings share: Kish island (beach, turquoise shallows, hotels along the shore, palms, a pier, the
// Greek ship rusting on the west coast, boats at anchor), a desert town's wind towers, and building facades with
// windows. Positions in metres; the island is an ellipse round `c` with half-axes `rx` × `rz`.
import * as THREE from "three";
import { dhow, speedboat } from "./models";
import { grainTexture, makeTrees } from "./atmos";
import type { Kit } from "./kit";

/** A facade: wall, rows of windows (some lit, some with the sky in them), a balcony line under each floor. */
export function windowTex(k: Kit, wall: string, glass: string) {
  return k.canvasTex(
    128,
    64,
    (g, w, h) => {
      g.fillStyle = wall;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2; i++) {
        const x = 8 + i * 64;
        const gr = g.createLinearGradient(0, 10, 0, 50);
        gr.addColorStop(0, glass);
        gr.addColorStop(1, "#16324a");
        g.fillStyle = gr;
        g.fillRect(x, 12, 48, 34);
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.fillRect(x + 4, 14, 10, 30);
      }
      g.fillStyle = "rgba(0,0,0,0.25)";
      g.fillRect(0, 50, w, 5);
      g.fillStyle = "rgba(255,255,255,0.6)";
      g.fillRect(0, 48, w, 2);
    },
    true,
  );
}

/** A box building whose window texture repeats one bay per 8 m across and one floor per 3.2 m up. */
export function building(k: Kit, w: number, h: number, d: number, tex: THREE.Texture, roof = 0xdedad2) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  // Faces in order +x, −x, +y, −y, +z, −z, four corners each.
  const sizes: [number, number][] = [[d, h], [d, h], [0, 0], [0, 0], [w, h], [w, h]];
  sizes.forEach(([a, b], f) => {
    for (let i = 0; i < 4; i++) {
      const j = f * 4 + i;
      uv.setXY(j, a ? uv.getX(j) * (a / 8) : 0.02, b ? uv.getY(j) * (b / 3.2) : 0.02);
    }
  });
  let mats = MATS.get(tex)?.get(roof);
  if (!mats) {
    const side = k.mat(0xffffff, { map: tex, roughness: 0.55 }), top = k.mat(roof);
    mats = [side, side, top, top, side, side];
    if (!MATS.has(tex)) MATS.set(tex, new Map());
    MATS.get(tex)!.set(roof, mats);
  }
  return new THREE.Mesh(k.keep(geo), mats);
}
/** One set of materials per facade texture and roof colour (shared by every building that uses them). */
const MATS = new WeakMap<THREE.Texture, Map<number, THREE.Material[]>>();

/** Kish: returns the water's tint (shallows by the beach) and the island's ground height. */
export function kishIsland(k: Kit, c: { x: number; z: number }, rx: number, rz: number) {
  const S = k.scene, lite = k.lite;
  const isl = new THREE.Group();
  isl.position.set(c.x, 0, c.z);
  S.add(isl);
  const sandTex = grainTexture(k, { base: 0.92, spread: 0.12, repeat: 60 });
  const sand = k.mesh(new THREE.CylinderGeometry(1, 1.07, 2, 72), k.mat(0xf0dfb0, { map: sandTex, roughness: 1 }), isl);
  sand.scale.set(rx, 1, rz);
  sand.position.y = 0.1;
  const grassTex = grainTexture(k, { base: 0.8, spread: 0.3, repeat: 40 });
  const green = k.mesh(new THREE.CylinderGeometry(1, 1.03, 2.4, 64), k.mat(0x7aa35a, { map: grassTex, roughness: 1 }), isl);
  green.scale.set(rx * 0.86, 1, rz * 0.82);
  green.position.set(0, 0.5, -rz * 0.04);
  // Hotels along the shore, facing the sea; taller towards the middle.
  const texes = [windowTex(k, "#f3efe6", "#6fa3c4"), windowTex(k, "#e9dcc6", "#5d93b8"), windowTex(k, "#e8edf1", "#4f86ad")];
  const n = lite ? 12 : 22;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (0.12 + (i / (n - 1)) * 0.76), h = 12 + k.rand() * 26 + Math.sin(a) * 18, w = 18 + k.rand() * 24;
    const x = Math.cos(a) * rx * 0.8, z = Math.sin(a) * rz * 0.78;
    const b = building(k, w, h, 14, texes[i % texes.length]!);
    b.position.set(x, h / 2 + 1.4, z);
    b.lookAt(x * 2, h / 2 + 1.4, z * 2);
    isl.add(b);
  }
  // Palms all round the beach.
  const palms: { x: number; y: number; z: number; s: number }[] = [];
  for (let i = 0; i < (lite ? 50 : 130); i++) {
    const a = k.rand() * Math.PI * 2, d = 0.86 + k.rand() * 0.1;
    palms.push({ x: c.x + Math.cos(a) * rx * d, y: 1.1, z: c.z + Math.sin(a) * rz * d, s: 0.8 + k.rand() * 0.5 });
  }
  makeTrees(k, "palm", palms);
  // A pier into the sea, and the Greek ship on the west shore (rust, listing).
  const pier = k.mesh(new THREE.BoxGeometry(7, 1, 170), k.mat(0xa77d52, { roughness: 0.9 }), isl);
  pier.position.set(-rx * 0.25, 1.1, rz + 70);
  for (let i = 0; i < 10; i++) k.mesh(new THREE.CylinderGeometry(0.3, 0.3, 4, 6), k.mat(0x6d5236), isl).position.set(-rx * 0.25 + (i % 2 ? 3 : -3), -1, rz + i * 17);
  const ship = new THREE.Group();
  const rust = k.mat(0x8a4b2a, { roughness: 0.95 }), rust2 = k.mat(0x6b3a22, { roughness: 1 });
  k.mesh(new THREE.BoxGeometry(14, 9, 90), rust, ship).position.y = 2;
  k.mesh(new THREE.BoxGeometry(12, 8, 18), rust2, ship).position.set(0, 9, 20);
  k.mesh(new THREE.CylinderGeometry(1.6, 1.8, 10, 10), rust2, ship).position.set(0, 16, 22);
  ship.position.set(-rx - 60, 0, 30);
  ship.rotation.set(0.05, 0.7, 0.12);
  isl.add(ship);
  // Boats at anchor off the hotels.
  for (let i = 0; i < (lite ? 3 : 7); i++) {
    const b = i % 3 === 2 ? dhow(k).g : speedboat(k, { stripe: [0x00897b, 0xd81b60, 0x1565c0][i % 3] }).g;
    const a = Math.PI * (0.2 + k.rand() * 0.6);
    b.position.set(Math.cos(a) * rx * 1.25, 0.2, Math.sin(a) * rz * 1.3);
    b.rotation.y = k.rand() * Math.PI * 2;
    isl.add(b);
  }
  const shallow = new THREE.Color(0x48e0cf), mid = new THREE.Color(k.look.water), deep = new THREE.Color(k.look.deep);
  return {
    group: isl,
    /** Turquoise over the sand round the beach, the theme's water further out, deep blue far off. */
    tint(x: number, z: number, out: THREE.Color) {
      const e = Math.hypot((x - c.x) / rx, (z - c.z) / rz);
      if (e < 1.25) return void out.copy(shallow);
      if (e < 1.7) return void out.copy(shallow).lerp(mid, (e - 1.25) / 0.45);
      out.copy(mid).lerp(deep, Math.min(1, (e - 1.7) / 1.6));
    },
    groundY(x: number, z: number) {
      return Math.hypot((x - c.x) / rx, (z - c.z) / rz) < 1 ? 1.2 : 0;
    },
  };
}

/** A few mud-brick houses with wind towers (Yazd), round a point. */
export function windTowers(k: Kit, c: { x: number; y: number; z: number }, n: number) {
  const mud = k.mat(0xc8a06a, { roughness: 1 }), dark = k.mat(0x3e2a1a);
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    const w = 10 + k.rand() * 10, d = 10 + k.rand() * 8, h = 5 + k.rand() * 3;
    k.mesh(new THREE.BoxGeometry(w, h, d), mud, g).position.y = h / 2;
    const dome = k.mesh(new THREE.SphereGeometry(3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mud, g);
    dome.position.set(-w * 0.2, h, 0);
    if (i % 2 === 0) {
      const th = 6 + k.rand() * 5;
      k.mesh(new THREE.BoxGeometry(2.6, th, 2.6), mud, g).position.set(w * 0.25, h + th / 2, d * 0.2);
      for (const s of [-1, 1]) k.mesh(new THREE.BoxGeometry(0.3, th * 0.5, 2.62), dark, g).position.set(w * 0.25 + s * 0.6, h + th * 0.7, d * 0.2);
    }
    const a = (i / n) * Math.PI * 2 + k.rand() * 0.3, r = 30 + k.rand() * 40;
    g.position.set(c.x + Math.cos(a) * r, c.y, c.z + Math.sin(a) * r);
    g.rotation.y = k.rand() * Math.PI;
    k.scene.add(g);
  }
}
