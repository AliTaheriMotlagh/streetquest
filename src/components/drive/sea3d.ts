// Kish sea fun in 3D (rules: lib/seaFun.ts; HUD: SeaScreen.tsx). Like a store's room (interior3d.ts) it is its own
// scene, drawn instead of the city while it's open (Drive's `sea` branch), so the city stands still and costs nothing.
//  - Parasail: a bright sea with lazy swell, a Kish-like shore (sand, palms, a row of hotels, a pier), the speedboat
//    and its wake, the tow rope, a striped canopy and the rider; gold rings to fly through. The camera rides behind.
//  - Dive: blue water with fog, a sandy floor in dunes, coral (brain, branches, fans), swaying seaweed, schools of
//    fish (instanced), sun shafts from the surface, the surface seen from below, bubbles, pearls in open shells.
// Everything is plain three.js primitives — no downloads; `lite` (weak phones) draws fewer fish, coral and waves.
import * as THREE from "three";
import { boatAt, divePearls, floorY, LINE_ELEV, NO_INPUT, parasailRings, REEF, riderAt, schoolAt, startDive, startSail, stepDive, stepSail, type DiveState, type Ring, type SailState, type SeaInput, type V3 } from "@/lib/seaFun";

export type SeaKind = "parasail" | "dive";
export type SeaView = { kind: SeaKind; score: number; total: number; t: number; alt: number; line: number; air: number; depth: number; phase: string; done: null | "end" | "air" | "all" | "quit" };

const sk = (s: number) => {
  let a = s >>> 0;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
};

export class Sea {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
  input: SeaInput = { ...NO_INPUT };
  onEnd: ((v: SeaView) => void) | null = null;
  private trash: { dispose(): void }[] = [];
  private tick: (dt: number) => void = () => {};
  private sail: SailState | null = null;
  private rings: Ring[] = [];
  private dive: DiveState | null = null;
  private pearls: V3[] = [];
  private ended = false;
  private time = 0;
  private aspect = 1;

  constructor(readonly kind: SeaKind, readonly lite: boolean, seed = Math.floor(Math.random() * 1e6)) {
    if (kind === "parasail") this.buildSail(seed);
    else this.buildDive(seed);
  }

  private keep<T extends { dispose(): void }>(x: T): T {
    this.trash.push(x);
    return x;
  }
  private mat(color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    return this.keep(new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
  }
  private mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = this.scene) {
    const m = new THREE.Mesh(this.keep(geo), mat);
    parent.add(m);
    return m;
  }

  // ------------------------------------------------------------------ parasail
  private buildSail(seed: number) {
    const S = this.scene, lite = this.lite;
    S.background = new THREE.Color(0x8fd3f4);
    S.fog = new THREE.Fog(0xbfe6f7, 600, 2600);
    S.add(new THREE.HemisphereLight(0xdff4ff, 0x2a7da0, 1.3));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
    sun.position.set(-300, 500, 200);
    S.add(sun);

    // The sea: a big plane with a slow swell (moved on the CPU — a few thousand vertices).
    const segs = lite ? 48 : 96;
    const seaGeo = new THREE.PlaneGeometry(3600, 3600, segs, segs);
    seaGeo.rotateX(-Math.PI / 2);
    const sea = this.mesh(seaGeo, this.keep(new THREE.MeshPhongMaterial({ color: 0x1b8fb5, specular: 0x2a5a70, shininess: 24, emissive: 0x04304a })));
    const pos = seaGeo.attributes.position as THREE.BufferAttribute;
    const base = Float32Array.from(pos.array as Float32Array);
    let wave = 0;
    // Shallows: a turquoise band round the island.
    const shallow = this.mesh(new THREE.CircleGeometry(520, 48), this.mat(0x3fd0c9, { transparent: true, opacity: 0.55, roughness: 0.3 }));
    shallow.rotation.x = -Math.PI / 2;
    shallow.position.set(0, 0.25, -760);
    shallow.scale.set(1.5, 1, 1);

    // Kish: sand, a green middle, palms, hotels along the shore, a pier into the sea.
    const island = new THREE.Group();
    island.position.set(0, 0, -760);
    S.add(island);
    const sand = this.mesh(new THREE.CylinderGeometry(400, 420, 3, 48), this.mat(0xe9d6a4), island);
    sand.scale.set(1.5, 1, 1);
    const green = this.mesh(new THREE.CylinderGeometry(330, 360, 5, 40), this.mat(0x6f9b4a), island);
    green.scale.set(1.45, 1, 0.9);
    green.position.set(0, 1, -40);
    const r = sk(seed);
    const hotelMats = [0xf3efe6, 0xe8d9c2, 0xdfe7ee, 0xf1e3cf].map((c) => this.mat(c, { roughness: 0.6 }));
    const glass = this.mat(0x5b8fb0, { roughness: 0.15, metalness: 0.4 });
    for (let i = 0; i < (lite ? 10 : 18); i++) {
      const a = Math.PI * (0.15 + (i / (lite ? 10 : 18)) * 0.7), h = 14 + r() * 40, w = 18 + r() * 20;
      const x = Math.cos(a) * 470, z = Math.sin(a) * 270;
      const b = this.mesh(new THREE.BoxGeometry(w, h, 14), hotelMats[i % hotelMats.length]!, island);
      b.position.set(x, h / 2 + 2, z - 40);
      b.lookAt(0, h / 2 + 2, -40);
      const g = this.mesh(new THREE.BoxGeometry(w * 0.9, h * 0.8, 14.4), glass, island);
      g.position.copy(b.position);
      g.rotation.copy(b.rotation);
    }
    const trunk = this.mat(0x8a6a44), frond = this.mat(0x3e8a3a, { side: THREE.DoubleSide });
    const trunkGeo = this.keep(new THREE.CylinderGeometry(0.5, 0.8, 12, 6)), frondGeo = this.keep(new THREE.ConeGeometry(5, 3, 7, 1, true));
    for (let i = 0; i < (lite ? 30 : 70); i++) {
      const a = Math.PI * (0.05 + r() * 0.9), d = 0.86 + r() * 0.1;
      const p = new THREE.Group();
      p.position.set(Math.cos(a) * 600 * d, 1, Math.sin(a) * 400 * d);
      const t1 = new THREE.Mesh(trunkGeo, trunk);
      t1.position.y = 6;
      t1.rotation.z = (r() - 0.5) * 0.3;
      const f = new THREE.Mesh(frondGeo, frond);
      f.position.y = 12.5;
      f.rotation.x = Math.PI;
      p.add(t1, f);
      island.add(p);
    }
    const pier = this.mesh(new THREE.BoxGeometry(8, 1.2, 160), this.mat(0xb08a5a), island);
    pier.position.set(-120, 1.2, 440);

    // The boat (white hull, blue stripe, a little cabin) and its wake.
    const boat = new THREE.Group();
    S.add(boat);
    this.mesh(new THREE.BoxGeometry(2.6, 1.2, 8), this.mat(0xfafafa, { roughness: 0.3 }), boat).position.y = 0.4;
    const bow = this.mesh(new THREE.ConeGeometry(1.3, 3, 4), this.mat(0xfafafa, { roughness: 0.3 }), boat);
    bow.rotation.x = -Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.4, -5.4);
    bow.scale.set(1.4, 1, 0.6);
    this.mesh(new THREE.BoxGeometry(2.7, 0.25, 8.1), this.mat(0x1565c0), boat).position.y = 0.6;
    this.mesh(new THREE.BoxGeometry(1.8, 1, 2), this.mat(0x263238, { roughness: 0.2 }), boat).position.set(0, 1.4, -0.5);
    const wakeMat = this.keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }));
    for (const s of [-1, 1]) {
      const w = this.mesh(new THREE.PlaneGeometry(1.4, 60), wakeMat, boat);
      w.rotation.x = -Math.PI / 2;
      w.rotation.z = s * 0.18;
      w.position.set(s * 5.5, 0.15, 34);
    }
    const foam = this.mesh(new THREE.PlaneGeometry(3, 40), wakeMat, boat);
    foam.rotation.x = -Math.PI / 2;
    foam.position.set(0, 0.16, 24);

    // The rope, the rider and the canopy (red/yellow/white stripes).
    const ropeGeo = this.keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]));
    const rope = new THREE.Line(ropeGeo, this.keep(new THREE.LineBasicMaterial({ color: 0x333333 })));
    S.add(rope);
    const rider = new THREE.Group();
    S.add(rider);
    this.mesh(new THREE.CapsuleGeometry(0.3, 0.9, 4, 8), this.mat(0xff7043), rider).position.y = -0.4;
    this.mesh(new THREE.SphereGeometry(0.24, 12, 8), this.mat(0xe0b089), rider).position.y = 0.4;
    const leg = this.keep(new THREE.CapsuleGeometry(0.11, 0.7, 3, 6)), legMat = this.mat(0x1e3a5f);
    const legs = [-0.14, 0.14].map((x) => {
      const l = new THREE.Mesh(leg, legMat);
      l.position.set(x, -1.3, 0);
      rider.add(l);
      return l;
    });
    const CAP = Math.PI / 3.2, RIM_Y = 7 * Math.cos(CAP), RIM_R = 7 * Math.sin(CAP), Y = new THREE.Vector3(0, 1, 0), edge = new THREE.Vector3();
    const canopyGeo = new THREE.SphereGeometry(7, 24, 6, 0, Math.PI * 2, 0, CAP);
    const cols: number[] = [], stripe = [new THREE.Color(0xe53935), new THREE.Color(0xfdd835), new THREE.Color(0xffffff)];
    const cp = canopyGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < cp.count; i++) {
      const a = Math.atan2(cp.getZ(i), cp.getX(i));
      const c = stripe[Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12) % 3]!;
      cols.push(c.r, c.g, c.b);
    }
    canopyGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    const canopy = this.mesh(canopyGeo, this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 })));
    const linesGeo = this.keep(new THREE.BufferGeometry());
    const lineN = 8, linePts = new Float32Array(lineN * 6);
    linesGeo.setAttribute("position", new THREE.BufferAttribute(linePts, 3));
    S.add(new THREE.LineSegments(linesGeo, this.keep(new THREE.LineBasicMaterial({ color: 0xeeeeee }))));

    // Gold rings, each facing along the boat's way at its time.
    this.rings = parasailRings(seed);
    const ringGeo = this.keep(new THREE.TorusGeometry(7, 0.45, 8, 32));
    const gold = this.mat(0xffc107, { emissive: 0xb37a00, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 });
    const done = this.mat(0x66bb6a, { emissive: 0x1b5e20, transparent: true, opacity: 0.35 });
    const ringMeshes = this.rings.map((rg) => {
      const m = new THREE.Mesh(ringGeo, gold);
      m.position.set(rg.x, rg.y, rg.z);
      const b = boatAt(rg.t);
      m.lookAt(rg.x + b.hx, rg.y, rg.z + b.hz);
      S.add(m);
      return m;
    });

    this.sail = startSail(this.rings);
    const rp = new THREE.Vector3(), up = new THREE.Vector3(), camAt = new THREE.Vector3(), look = new THREE.Vector3();
    let camInit = false;
    this.tick = (dt) => {
      const s = (this.sail = stepSail(this.sail!, this.input, dt, this.rings));
      const b = boatAt(s.t);
      boat.position.set(b.x, Math.sin(s.t * 2.1) * 0.15, b.z);
      boat.rotation.set(Math.sin(s.t * 1.7) * 0.03, b.yaw, Math.sin(s.t * 1.3) * 0.04);
      const p = riderAt(s.t, s.line, s.side);
      rp.set(p.x, Math.max(1.2, p.y), p.z);
      rider.position.copy(rp);
      rider.rotation.set(0, b.yaw, -s.side * 0.4);
      legs.forEach((l, i) => (l.rotation.x = Math.sin(s.t * 1.5 + i * 1.3) * 0.25));
      // Canopy above the rider, tipped back towards the boat by the line's pull.
      up.set(-b.hx * Math.sin(LINE_ELEV) * 0.4 - b.hz * s.side * 0.3, 1, -b.hz * Math.sin(LINE_ELEV) * 0.4 + b.hx * s.side * 0.3).normalize();
      // The cap's rim is RIM_Y above its sphere's centre: put the rim ~5 m over the rider.
      canopy.quaternion.setFromUnitVectors(Y, up);
      canopy.position.copy(rp).addScaledVector(up, 5 - RIM_Y);
      for (let i = 0; i < lineN; i++) {
        const a = (i / lineN) * Math.PI * 2;
        edge.set(Math.cos(a) * RIM_R, RIM_Y, Math.sin(a) * RIM_R).applyQuaternion(canopy.quaternion).add(canopy.position);
        linePts.set([rp.x, rp.y + 0.2, rp.z, edge.x, edge.y, edge.z], i * 6);
      }
      linesGeo.attributes.position!.needsUpdate = true;
      const rpos = ropeGeo.attributes.position as THREE.BufferAttribute;
      rpos.setXYZ(0, b.x + b.hx * 3, 1.6, b.z + b.hz * 3);
      rpos.setXYZ(1, rp.x, rp.y, rp.z);
      rpos.needsUpdate = true;
      s.taken.forEach((tk, i) => {
        const m = ringMeshes[i]!;
        m.material = tk ? done : gold;
        m.rotation.z += dt * (tk ? 0 : 0.6);
      });
      // The swell, a few times a second's worth of movement every frame.
      wave += dt;
      sea.position.set(Math.round(b.x / 40) * 40, 0, Math.round(b.z / 40) * 40);
      const arr = pos.array as Float32Array, ox = sea.position.x, oz = sea.position.z;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3]! + ox, z = base[i * 3 + 2]! + oz;
        arr[i * 3 + 1] = Math.sin(x * 0.02 + wave * 0.9) * 0.6 + Math.cos(z * 0.025 + wave * 0.7) * 0.5;
      }
      pos.needsUpdate = true;
      // Camera: behind and a little beside the rider, looking ahead past the boat.
      camAt.set(rp.x - b.hx * 16 + b.hz * 6, rp.y + 4, rp.z - b.hz * 16 - b.hx * 6);
      if (!camInit) (this.camera.position.copy(camAt), (camInit = true));
      this.camera.position.lerp(camAt, Math.min(1, dt * 3));
      look.set(b.x + b.hx * 30, Math.max(2, rp.y * 0.55), b.z + b.hz * 30);
      this.camera.lookAt(look);
      if (s.phase === "done") this.end("end");
    };
  }

  // ------------------------------------------------------------------ dive
  private buildDive(seed: number) {
    const S = this.scene, lite = this.lite, r = sk(seed);
    const water = 0x0b5f86;
    S.background = new THREE.Color(water);
    S.fog = new THREE.FogExp2(0x0d6a90, lite ? 0.05 : 0.04);
    S.add(new THREE.HemisphereLight(0xaef0ff, 0x0b3044, 1.6));
    const sun = new THREE.DirectionalLight(0xd8f6ff, 1.6);
    sun.position.set(20, 60, 10);
    S.add(sun);

    // The floor: dunes from floorY, sand with darker patches.
    const n = lite ? 70 : 110;
    const floorGeo = new THREE.PlaneGeometry(REEF.half * 2.6, REEF.half * 2.6, n, n);
    floorGeo.rotateX(-Math.PI / 2);
    const fp = floorGeo.attributes.position as THREE.BufferAttribute, fc: number[] = [];
    const sandA = new THREE.Color(0xd9c89a), sandB = new THREE.Color(0x9c8f6c), c = new THREE.Color();
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i), z = fp.getZ(i);
      fp.setY(i, floorY(x, z));
      c.copy(sandA).lerp(sandB, 0.5 + 0.5 * Math.sin(x * 0.31) * Math.cos(z * 0.27));
      fc.push(c.r, c.g, c.b);
    }
    floorGeo.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3));
    floorGeo.computeVertexNormals();
    this.mesh(floorGeo, this.keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));

    // The surface from below, and sun shafts down through it.
    const surf = this.mesh(new THREE.PlaneGeometry(400, 400), this.keep(new THREE.MeshBasicMaterial({ color: 0x8fe3ff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })));
    surf.rotation.x = Math.PI / 2;
    surf.position.y = 0;
    const rayMat = this.keep(new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const rays: THREE.Mesh[] = [];
    for (let i = 0; i < (lite ? 6 : 12); i++) {
      const m = this.mesh(new THREE.CylinderGeometry(1.2 + r() * 2, 0.4, 26, 8, 1, true), rayMat);
      m.position.set((r() - 0.5) * 70, -12, (r() - 0.5) * 70);
      m.rotation.z = 0.25;
      rays.push(m);
    }

    // Coral: brain coral (squashed spheres), branches (cones), fans — instanced, with their own colours.
    const coralCols = [0xff6f61, 0xff9e80, 0xba68c8, 0xffd54f, 0x4dd0e1, 0xf06292, 0x81c784].map((h) => new THREE.Color(h));
    const place = (geo: THREE.BufferGeometry, count: number, size: (m: THREE.Matrix4, x: number, y: number, z: number) => void) => {
      const im = new THREE.InstancedMesh(this.keep(geo), this.mat(0xffffff, { roughness: 0.9 }), count);
      const m = new THREE.Matrix4();
      for (let i = 0; i < count; i++) {
        const a = r() * Math.PI * 2, d = 6 + Math.sqrt(r()) * (REEF.half - 4);
        const x = Math.cos(a) * d, z = Math.sin(a) * d;
        size(m, x, floorY(x, z), z);
        im.setMatrixAt(i, m);
        im.setColorAt(i, coralCols[Math.floor(r() * coralCols.length)]!);
      }
      S.add(im);
      return im;
    };
    const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
    place(new THREE.SphereGeometry(1, 12, 8), lite ? 40 : 90, (m, x, y, z) => {
      const s = 0.5 + r() * 1.4;
      m.compose(at.set(x, y + s * 0.2, z), q.identity(), sc.set(s, s * 0.6, s));
    });
    place(new THREE.ConeGeometry(0.18, 1.6, 5), lite ? 120 : 300, (m, x, y, z) => {
      const s = 0.6 + r() * 1.3;
      m.compose(at.set(x + (r() - 0.5), y + s * 0.7, z + (r() - 0.5)), q.setFromEuler(e.set((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9)), sc.set(s, s, s));
    });
    const fanGeo = new THREE.CircleGeometry(1, 12, 0, Math.PI);
    place(fanGeo, lite ? 20 : 50, (m, x, y, z) => {
      const s = 0.8 + r() * 1.2;
      m.compose(at.set(x, y, z), q.setFromEuler(e.set(0, r() * Math.PI, 0)), sc.set(s, s * 1.3, s));
    });
    (fanGeo as THREE.BufferGeometry).computeVertexNormals();

    // Seaweed: tall green blades that sway.
    const weedN = lite ? 60 : 140;
    const weed = new THREE.InstancedMesh(this.keep(new THREE.BoxGeometry(0.12, 2.4, 0.03).translate(0, 1.2, 0)), this.mat(0x3f8f4f, { roughness: 1 }), weedN);
    const weedAt = Array.from({ length: weedN }, () => {
      const a = r() * Math.PI * 2, d = 4 + r() * (REEF.half - 2);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      return { x, y: floorY(x, z), z, s: 0.7 + r() * 1.2, ph: r() * 6, yaw: r() * Math.PI };
    });
    S.add(weed);

    // Fish: a few schools, each one colour, instanced; a flat diamond body.
    const fishGeo = this.keep(new THREE.ConeGeometry(0.16, 0.55, 4).rotateX(-Math.PI / 2).scale(0.55, 1, 1));
    const fishCols = [0xffb300, 0x29b6f6, 0xffee58, 0xff7043, 0xe0e0e0, 0x7e57c2];
    const schools = fishCols.slice(0, lite ? 4 : 6).map((col, i) => {
      const count = lite ? 14 : 26 + (i % 3) * 8;
      const im = new THREE.InstancedMesh(fishGeo, this.mat(col, { roughness: 0.4, metalness: 0.2 }), count);
      S.add(im);
      return { im, i, offs: Array.from({ length: count }, () => ({ x: (r() - 0.5) * 4, y: (r() - 0.5) * 1.6, z: (r() - 0.5) * 4, ph: r() * 6 })) };
    });

    // Pearls in open shells.
    this.pearls = divePearls(seed);
    const shellMat = this.mat(0xf3e5d8, { roughness: 0.5 }), pearlMat = this.mat(0xffffff, { emissive: 0xbfefff, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.3 });
    const shellGeo = this.keep(new THREE.SphereGeometry(0.45, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1));
    const pearlGeo = this.keep(new THREE.SphereGeometry(0.16, 12, 10));
    const pearlMeshes = this.pearls.map((p) => {
      const g = new THREE.Group();
      g.position.set(p.x, p.y - 0.25, p.z);
      const lo = new THREE.Mesh(shellGeo, shellMat);
      lo.rotation.x = Math.PI;
      const hi = new THREE.Mesh(shellGeo, shellMat);
      hi.position.set(0, 0.05, -0.35);
      hi.rotation.x = -1.1;
      const pearl = new THREE.Mesh(pearlGeo, pearlMat);
      pearl.position.y = 0.12;
      g.add(lo, hi, pearl);
      S.add(g);
      return pearl;
    });

    // The diver: wetsuit, yellow tank, fins.
    const diver = new THREE.Group();
    S.add(diver);
    const body = this.mesh(new THREE.CapsuleGeometry(0.28, 1.1, 4, 8), this.mat(0x1c2733, { roughness: 0.6 }), diver);
    body.rotation.x = Math.PI / 2;
    this.mesh(new THREE.SphereGeometry(0.22, 12, 8), this.mat(0x263238), diver).position.set(0, 0.05, -0.85);
    this.mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 10), this.mat(0xffc400, { metalness: 0.5, roughness: 0.3 }), diver).position.set(0, 0.32, 0.05);
    const finGeo = this.keep(new THREE.BoxGeometry(0.22, 0.03, 0.55)), finMat = this.mat(0x00acc1);
    const fins = [-0.14, 0.14].map((x) => {
      const f = new THREE.Mesh(finGeo, finMat);
      f.position.set(x, 0, 1.05);
      diver.add(f);
      return f;
    });

    // Bubbles from the diver's mouth.
    const bubN = lite ? 30 : 70;
    const bubPos = new Float32Array(bubN * 3), bubLife = new Float32Array(bubN);
    const bubGeo = this.keep(new THREE.BufferGeometry());
    bubGeo.setAttribute("position", new THREE.BufferAttribute(bubPos, 3));
    // A round bubble (a 16×16 soft disc), not the default square point.
    const dot = new Uint8Array(16 * 16 * 4);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot(x - 7.5, y - 7.5) / 7.5, a = d > 1 ? 0 : d > 0.7 ? 255 : 90;
        dot.set([255, 255, 255, a], (y * 16 + x) * 4);
      }
    const dotTex = this.keep(new THREE.DataTexture(dot, 16, 16));
    dotTex.needsUpdate = true;
    S.add(new THREE.Points(bubGeo, this.keep(new THREE.PointsMaterial({ color: 0xe8fbff, size: 0.12, map: dotTex, transparent: true, depthWrite: false }))));
    let bubNext = 0;

    this.dive = startDive(this.pearls);
    const m4 = new THREE.Matrix4(), camAt = new THREE.Vector3(), look = new THREE.Vector3();
    let camInit = false;
    this.tick = (dt) => {
      const prev = this.dive!;
      const s = (this.dive = stepDive(prev, this.input, dt, this.pearls));
      const tt = this.time;
      diver.position.set(s.x, s.y + Math.sin(tt * 1.3) * 0.05, s.z);
      const pitch = this.input.rise ? 0.35 : this.input.sink ? -0.35 : 0;
      diver.rotation.set(-pitch, s.yaw, 0, "YXZ");
      const kick = this.input.up || this.input.down ? 6 : 2;
      fins.forEach((f, i) => (f.rotation.x = Math.sin(tt * kick + i * Math.PI) * 0.35));
      s.taken.forEach((tk, i) => {
        const p = pearlMeshes[i]!;
        p.visible = !tk;
        p.scale.setScalar(1 + Math.sin(tt * 3 + i) * 0.15);
      });
      for (const ray of rays) (ray.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.03 * Math.sin(tt * 0.5 + ray.position.x);
      weedAt.forEach((w, i) => {
        const sway = Math.sin(tt * 1.1 + w.ph) * 0.25;
        m4.compose(at.set(w.x, w.y, w.z), q.setFromEuler(e.set(sway, w.yaw, sway * 0.5)), sc.set(1, w.s, 1));
        weed.setMatrixAt(i, m4);
      });
      weed.instanceMatrix.needsUpdate = true;
      for (const sc0 of schools) {
        const c0 = schoolAt(sc0.i, tt), c1 = schoolAt(sc0.i, tt + 0.5);
        const heading = Math.atan2(-(c1.x - c0.x), -(c1.z - c0.z));
        // Shy fish: the school leans away from the diver when close.
        const ax = c0.x - s.x, az = c0.z - s.z, near = Math.max(0, 1 - Math.hypot(ax, az) / 5);
        sc0.offs.forEach((o, k) => {
          const wig = Math.sin(tt * 2 + o.ph) * 0.3;
          m4.compose(at.set(c0.x + o.x + ax * near * 0.6 + wig, c0.y + o.y, c0.z + o.z + az * near * 0.6), q.setFromEuler(e.set(0, heading + wig * 0.6, 0)), sc.set(1, 1, 1));
          sc0.im.setMatrixAt(k, m4);
        });
        sc0.im.instanceMatrix.needsUpdate = true;
      }
      bubNext -= dt;
      if (bubNext <= 0 && s.y < -0.6) {
        bubNext = 0.12;
        const k = Math.floor(Math.random() * bubN);
        bubPos.set([s.x - Math.sin(s.yaw) * 0.9, s.y + 0.15, s.z - Math.cos(s.yaw) * 0.9], k * 3);
        bubLife[k] = 1;
      }
      for (let k = 0; k < bubN; k++) {
        if (bubLife[k]! <= 0) {
          bubPos[k * 3 + 1] = -999;
          continue;
        }
        bubPos[k * 3 + 1]! += dt * 1.2;
        bubPos[k * 3]! += Math.sin(tt * 4 + k) * dt * 0.1;
        if (bubPos[k * 3 + 1]! > -0.1) bubLife[k] = 0;
      }
      bubGeo.attributes.position!.needsUpdate = true;
      // Camera: behind and above the diver, never under the sand or out of the water.
      const back = this.aspect < 1 ? 5.4 : 3.6; // a tall phone screen: further back, or the diver fills it
      camAt.set(s.x + Math.sin(s.yaw) * back, s.y + 1.1 + (back - 3.6) * 0.3, s.z + Math.cos(s.yaw) * back);
      camAt.y = Math.min(-0.15, Math.max(floorY(camAt.x, camAt.z) + 0.4, camAt.y));
      if (!camInit) (this.camera.position.copy(camAt), (camInit = true));
      this.camera.position.lerp(camAt, Math.min(1, dt * 4));
      look.set(s.x - Math.sin(s.yaw) * 3, s.y + 0.2, s.z - Math.cos(s.yaw) * 3);
      this.camera.lookAt(look);
      if (s.done) this.end(s.done);
    };
  }

  private why: SeaView["done"] = null;
  private end(why: NonNullable<SeaView["done"]>) {
    if (this.ended) return;
    this.ended = true;
    this.why = why;
    this.onEnd?.(this.view());
  }

  /** Stop here (the HUD's ✕): ends with what was scored so far. */
  quit() {
    this.end("quit");
  }

  update(dt: number, aspect: number) {
    if (this.camera.aspect !== aspect) (this.camera.aspect = aspect), this.camera.updateProjectionMatrix();
    this.time += dt;
    this.aspect = aspect;
    if (!this.ended) this.tick(dt);
  }

  view(): SeaView {
    const s = this.sail, d = this.dive;
    if (s) {
      const p = riderAt(s.t, s.line, s.side);
      return { kind: "parasail", score: s.score, total: this.rings.length, t: s.t, alt: Math.max(0, p.y), line: s.line, air: 0, depth: 0, phase: s.phase, done: this.why };
    }
    return { kind: "dive", score: d!.score, total: this.pearls.length, t: d!.t, alt: 0, line: 0, air: d!.air, depth: Math.max(0, -d!.y), phase: "dive", done: this.why };
  }

  dispose() {
    this.onEnd = null;
    for (const t of this.trash) t.dispose();
    this.trash = [];
    this.scene.clear();
  }
}
