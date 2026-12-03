// A cable-car ride with a camera (rules: lib/outingGames.ts cable*): Tochal above Tehran (bare mountains, the city in
// the haze below with Milad and Azadi towers, Damavand far to the east), Ramsar over forest from the Caspian shore,
// or Kish along the beach. You sit in the gondola — its window frames round you — the cabin sways past each tower,
// other gondolas pass on the line; look round (drag or the stick) and take photos of the sights before the top.
// Far sights (Damavand) are drawn at a tenth of their distance, a tenth of their size, in the same direction.
import * as THREE from "three";
import { fmtNum, msg } from "@/lib/i18n";
import { CABLE, FILM, cabinAt, cableGround, cableStars, cableTheme, cableY, SIGHTS, sightAt, snapCable, startCable, stepCable, lookCable, type Sight } from "@/lib/outingGames";
import { grainTexture, heightfield, makeBirds, makeClouds, makeSky, makeTrees, makeWater } from "./atmos";
import { BLANK, type Flash, type Kit, type Play } from "./kit";
import { dhow } from "./models";
import { building, windowTex } from "./scenery";

export function cable(k: Kit): Play {
  const S = k.scene, cam = k.camera, th = cableTheme(k.pick.theme), spec = CABLE[th];
  cam.near = 0.25;
  cam.far = th === "alborz" ? 26000 : 12000;
  cam.fov = 62;
  const sky = makeSky(k, { density: th === "alborz" ? 0.000055 : th === "caspian" ? 0.00012 : 0.00009 });
  k.onCam.push(() => sky.follow(cam));
  const u = (z: number) => Math.min(1, Math.max(0, -z / spec.len));

  // ---- the ground under and round the line
  let sea: ReturnType<typeof makeWater> | null = null;
  if (th === "kish") {
    sea = makeWater(k, { size: 6000, amp: 0.3, color: 0x22b8c8 });
    heightfield(k, { size: 2400, segs: 60, cx: -700, cz: -500, y: (x) => (x < -60 ? 1.2 : -1), color: (x, _z, _y, o) => o.setHex(x < -200 ? 0x7aa35a : 0xf0dfb0) });
    const palms: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < (k.lite ? 40 : 110); i++) palms.push({ x: -80 - k.rand() * 260, y: 1.2, z: 200 - k.rand() * 1500, s: 0.8 + k.rand() * 0.5 });
    makeTrees(k, "palm", palms);
    const tex = windowTex(k, "#efe9dd", "#6fa3c4");
    for (let i = 0; i < (k.lite ? 8 : 16); i++) {
      const h = 14 + k.rand() * 30, b = building(k, 20 + k.rand() * 14, h, 14, tex);
      b.position.set(-260 - k.rand() * 200, h / 2 + 1.2, 150 - i * 90);
      S.add(b);
    }
  } else {
    const alborz = th === "alborz";
    // Near the line: finer ground; the valley rises to the sides, ridges and gullies on its faces.
    const mountain = (x: number, z: number) => {
      const uu = u(z), side = Math.abs(x);
      const ridges = (Math.abs(Math.sin(x * 0.006 + z * 0.002)) * 70 + Math.sin(x * 0.021 + z * 0.017) * 14) * Math.min(1, side / 140);
      const behind = z > 0 ? -Math.min(alborz ? 700 : 40, z * (alborz ? 0.28 : 0.06)) : 0;
      const beyond = z < -spec.len ? (-z - spec.len) * 0.35 : 0;
      return cableGround(spec, uu) + (side / 220) ** 2 * (alborz ? 90 : 50) + ridges + behind + beyond - 6;
    };
    const rock = new THREE.Color(alborz ? 0x8a7d6b : 0x4f7a3f), dry = new THREE.Color(alborz ? 0xa8977c : 0x6f9a4a), snow = new THREE.Color(0xf4f7fb);
    const col = (_x: number, _z: number, y: number, o: THREE.Color) => {
      o.copy(rock).lerp(dry, 0.5 + 0.5 * Math.sin(y * 0.05));
      if (alborz && y > spec.rise * 0.72) o.lerp(snow, Math.min(1, (y - spec.rise * 0.72) / 120));
    };
    const tex = grainTexture(k, { base: 0.88, spread: 0.25, repeat: 90 });
    // Fine ground over the whole line, a coarse one beyond (sunk where the fine one is, so it never shows through).
    const near = spec.len + 700;
    heightfield(k, { size: near, segs: 160, cz: -spec.len / 2, y: mountain, color: col, map: tex });
    heightfield(k, { size: 9000, segs: 110, cz: -spec.len / 2, y: (x, z) => mountain(x, z) - (Math.abs(x) < near / 2 - 30 && Math.abs(z + spec.len / 2) < near / 2 - 30 ? 40 : 0), color: col, map: tex });
    if (alborz) {
      // Tehran in the haze, 700 m below: a city texture on the plain and blocks of buildings.
      const city = k.canvasTex(256, 256, (g, w) => {
        g.fillStyle = "#b9b0a2";
        g.fillRect(0, 0, w, w);
        for (let i = 0; i < 380; i++) {
          g.fillStyle = ["#d6cfc2", "#a49b8c", "#c9c1b3", "#8f877a", "#7f9a6a"][i % 5]!;
          g.fillRect(Math.random() * w, Math.random() * w, 6 + Math.random() * 18, 6 + Math.random() * 18);
        }
        g.strokeStyle = "#6b655d";
        g.lineWidth = 2;
        for (let x = 0; x <= w; x += 32) g.beginPath(), g.moveTo(x, 0), g.lineTo(x, w), g.stroke(), g.beginPath(), g.moveTo(0, x), g.lineTo(w, x), g.stroke();
      }, true, 60);
      const plain = k.mesh(new THREE.PlaneGeometry(60000, 30000).rotateX(-Math.PI / 2), k.mat(0xffffff, { map: city, roughness: 1 }));
      plain.position.set(0, -700, 16500);
      const blocks = new THREE.InstancedMesh(k.keep(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)), k.mat(0xd8d0c4, { roughness: 0.8 }), k.lite ? 300 : 900);
      const m = new THREE.Matrix4();
      for (let i = 0; i < blocks.count; i++) {
        const h = 8 + Math.pow(k.rand(), 3) * 90;
        m.makeScale(18 + k.rand() * 30, h, 18 + k.rand() * 30).setPosition((k.rand() - 0.5) * 16000, -700, 3200 + k.rand() * 12000);
        blocks.setMatrixAt(i, m);
      }
      S.add(blocks);
    } else {
      // Ramsar: the Caspian behind, forest all over the hills, tea gardens.
      sea = makeWater(k, { size: 12000, amp: 0.4, y: -38, color: 0x3d7f9a });
      const trees: { x: number; y: number; z: number; s: number }[] = [], pines: typeof trees = [];
      for (let i = 0; i < (k.lite ? 500 : 1500); i++) {
        const x = (k.rand() - 0.5) * 1500, z = 300 - k.rand() * (spec.len + 600);
        if (Math.abs(x) < 25) continue;
        (k.rand() < 0.3 && z < -spec.len * 0.6 ? pines : trees).push({ x, y: mountain(x, z) - 0.5, z, s: 1 + k.rand() * 1.2 });
      }
      makeTrees(k, "round", trees);
      makeTrees(k, "pine", pines);
    }
  }
  const clouds = makeClouds(k, { n: 18, height: th === "alborz" ? 1500 : th === "caspian" ? 750 : 450, spread: 6000, size: 420, opacity: 0.8 });

  // ---- towers, stations, the line with other gondolas
  const steel = k.mat(0x8d969e, { metalness: 0.7, roughness: 0.35 }), conc = k.mat(0xcfc8bc, { roughness: 0.9 });
  const span = spec.len / spec.towers;
  for (let i = 0; i <= spec.towers; i++) {
    const z = -i * span, gy = cableGround(spec, i / spec.towers), top = cableY(spec, i * span);
    if (i === 0 || i === spec.towers) {
      const st = k.mesh(new THREE.BoxGeometry(26, 14, 22), conc);
      st.position.set(0, gy + 7, z + (i === 0 ? 8 : -8));
      const roof = k.mesh(new THREE.BoxGeometry(30, 1.2, 26), k.mat(0x37474f));
      roof.position.set(0, gy + 14.6, st.position.z);
      continue;
    }
    const h = top - gy + 2;
    for (const [x, zz] of [[-3, -1.5], [3, -1.5], [-3, 1.5], [3, 1.5]]) {
      const leg = k.mesh(new THREE.CylinderGeometry(0.25, 0.4, h, 6), steel);
      leg.position.set(x! * 0.6, gy + h / 2, z + zz!);
      leg.rotation.z = -x! * 0.025;
    }
    const arm = k.mesh(new THREE.BoxGeometry(12, 1, 1.4), steel);
    arm.position.set(0, top + 1, z);
  }
  const lineGeo = (dx: number) => {
    const pts: THREE.Vector3[] = [];
    for (let d = 0; d <= spec.len; d += spec.len / 240) pts.push(new THREE.Vector3(dx, cableY(spec, d), -d));
    return k.keep(new THREE.BufferGeometry().setFromPoints(pts));
  };
  const lineMat = k.keep(new THREE.LineBasicMaterial({ color: 0x2b2b2b }));
  S.add(new THREE.Line(lineGeo(0), lineMat), new THREE.Line(lineGeo(5.5), lineMat));
  const gondola = (color: number) => {
    const g = new THREE.Group();
    const body = k.mesh(new THREE.BoxGeometry(2.2, 2.3, 2.2), k.mat(color, { roughness: 0.35, metalness: 0.2 }), g);
    body.position.y = -1.6;
    k.mesh(new THREE.BoxGeometry(2.25, 0.9, 2.25), k.mat(0x263238, { roughness: 0.1, metalness: 0.6 }), g).position.y = -1.2;
    k.mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.2, 6), steel, g).position.y = 0.6;
    return g;
  };
  const others = Array.from({ length: k.lite ? 6 : 12 }, (_, i) => {
    const g = gondola([0xe53935, 0xfdd835, 0x1e88e5, 0x43a047][i % 4]!);
    S.add(g);
    return { g, ph: i / (k.lite ? 6 : 12), down: i % 2 === 1 };
  });

  // ---- the sights
  const far = (sg: Sight) => Math.hypot(sg.at.x, sg.at.z) > cam.far * 0.6;
  const sightObjs = SIGHTS[th].map((sg) => {
    const g = new THREE.Group();
    const hazy = far(sg);
    // Far ones aren't fogged (they'd vanish) — their colours are mixed with the haze instead.
    const haze = new THREE.Color(k.look.fog);
    const mat = (c: number, x: THREE.MeshStandardMaterialParameters = {}) => k.mat(hazy ? new THREE.Color(c).lerp(haze, 0.55).getHex() : c, { fog: !hazy, ...x });
    switch (sg.look) {
      case "tower": {
        k.mesh(new THREE.CylinderGeometry(9, 22, 300, 12), mat(0xc9ccd1), g).position.y = 150;
        k.mesh(new THREE.SphereGeometry(32, 18, 12).scale(1, 0.55, 1), mat(0xb0b6bd), g).position.y = 300;
        k.mesh(new THREE.CylinderGeometry(2, 4, 130, 8), mat(0xe0e0e0), g).position.y = 380;
        break;
      }
      case "arch": {
        for (const x of [-22, 22]) k.mesh(new THREE.BoxGeometry(14, 45, 30), mat(0xe8e2d2), g).position.set(x, 22, 0);
        k.mesh(new THREE.BoxGeometry(60, 12, 26), mat(0xe8e2d2), g).position.y = 48;
        break;
      }
      case "peak": {
        k.mesh(new THREE.ConeGeometry(sg.r, sg.r * 0.72, 18), mat(0x7a6f63, { flatShading: true }), g).position.y = -sg.r * 0.36;
        k.mesh(new THREE.ConeGeometry(sg.r * 0.38, sg.r * 0.28, 18), mat(0xf6f8fb, { flatShading: true }), g).position.y = -sg.r * 0.135;
        break;
      }
      case "palace": {
        const b = building(k, 70, 18, 30, windowTex(k, "#f5f1e8", "#7aa6c2"), 0xf1ede4);
        b.position.y = 9;
        g.add(b);
        k.mesh(new THREE.SphereGeometry(9, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x4fb3bf), g).position.y = 18;
        break;
      }
      case "fall": {
        k.mesh(new THREE.BoxGeometry(30, 60, 14), mat(0x5d5a52, { flatShading: true }), g).position.y = 20;
        const w = k.mesh(new THREE.PlaneGeometry(8, 56), k.keep(new THREE.MeshBasicMaterial({ color: 0xe8f6ff, transparent: true, opacity: 0.85 })), g);
        w.position.set(0, 22, 7.1);
        break;
      }
      case "village": {
        for (let i = 0; i < 9; i++) {
          const h = k.mesh(new THREE.BoxGeometry(8, 5, 8), mat(0xf2e8d5), g);
          h.position.set((k.rand() - 0.5) * 70, 2.5, (k.rand() - 0.5) * 70);
          const r = k.mesh(new THREE.ConeGeometry(6.5, 3.5, 4).rotateY(Math.PI / 4), mat(0xb23a2a), g);
          r.position.set(h.position.x, 6.7, h.position.z);
        }
        break;
      }
      case "ship": {
        k.mesh(new THREE.BoxGeometry(14, 9, 90), mat(0x8a4b2a, { roughness: 1 }), g).position.y = 2;
        k.mesh(new THREE.BoxGeometry(12, 8, 18), mat(0x6b3a22), g).position.set(0, 9, 20);
        g.rotation.set(0.05, 0.7, 0.12);
        break;
      }
      case "boat": {
        g.add(dhow(k).g);
        break;
      }
      case "bird": {
        // A big bird: drawn at its real size; the photo is hard because it's small and moving.
        const wing = new THREE.BufferGeometry();
        wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.5, 0, 0, 0.5, 2.2 * (sg.r / 3), 0.1, 0.2], 3));
        wing.computeVertexNormals();
        const wm = mat(th === "kish" ? 0xf5f5f5 : 0x4e3b2a, { side: THREE.DoubleSide });
        k.mesh(new THREE.CapsuleGeometry(0.25 * (sg.r / 3), 1.2 * (sg.r / 3), 3, 8).rotateX(Math.PI / 2), wm, g);
        const L = k.mesh(wing, wm, g), R = new THREE.Mesh(wing, wm);
        R.scale.x = -1;
        g.add(R);
        g.userData.wings = [L, R];
        break;
      }
      case "sea":
        break;
    }
    S.add(g);
    return { sg, g, hazy };
  });
  const gulls = th === "kish" ? makeBirds(k, { n: 8, radius: 120, height: 30 }) : null;

  // ---- the cabin round the camera: frame bars, a bench, the floor
  const cabin = new THREE.Group();
  const frame = k.mat(0xd32f2f, { roughness: 0.4, metalness: 0.3 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), frame, cabin).position.set(x! * 1.05, 0, z! * 1.05);
  for (const y of [-1.05, 1.1]) for (const r of [0, Math.PI / 2]) {
    const bar = k.mesh(new THREE.BoxGeometry(2.2, 0.1, 0.1), frame, cabin);
    bar.position.y = y;
    bar.rotation.y = r;
    const bar2 = bar.clone();
    bar.position.z = r ? 0 : 1.05;
    bar.position.x = r ? 1.05 : 0;
    bar2.position.set(r ? -1.05 : 0, y, r ? 0 : -1.05);
    cabin.add(bar2);
  }
  k.mesh(new THREE.BoxGeometry(2.1, 0.06, 2.1), k.mat(0x37474f), cabin).position.y = -1.1;
  k.mesh(new THREE.BoxGeometry(1.8, 0.35, 0.5), k.mat(0x455a64), cabin).position.set(0, -0.85, 0.75);
  S.add(cabin);

  let s = startCable(th), flash: Flash | null = null;
  const focus = new THREE.Vector3(), tgt = new THREE.Vector3();
  const sightPos = (sg: Sight, t: number, out: THREE.Vector3) => {
    const p = sightAt(th, sg, t);
    return out.set(p.x, p.y, p.z);
  };
  const play: Play = {
    focus,
    look(dx, dy) {
      s = lookCable(s, dx * 0.004, dy * 0.004);
      return true;
    },
    act() {
      const before = s;
      s = snapCable(s, th);
      if (s.last && s.last !== before.last) flash = { key: s.last.how === "shot" ? (s.points > before.points ? "shot" : "again") : "miss", t: s.t, ...(s.points > before.points ? { pts: s.points - before.points } : {}) };
    },
    tick(dt, input) {
      if (dt > 0) s = stepCable(s, input, dt, th);
      const t = k.time, c = cabinAt(spec, s.t);
      // Sway: a little always, more just after passing a tower.
      const past = ((-c.z / span) % 1) * span, kick = Math.exp(-past / 25) * 0.05;
      const swayX = Math.sin(t * 1.1) * 0.012 + Math.sin(t * 2.3) * kick, swayZ = Math.cos(t * 0.9) * 0.01;
      cabin.position.set(c.x, c.y + 1.2, c.z);
      cabin.rotation.set(swayZ, 0, swayX);
      cam.position.set(c.x + swayX * 3, c.y + 1.25, c.z);
      cam.rotation.set(s.pitch + swayZ, s.yaw, swayX * 0.5, "YXZ");
      focus.copy(cam.position);
      others.forEach((o) => {
        const ph = (o.ph + t / (spec.dur * 1.6)) % 1, d = (o.down ? 1 - ph : ph) * spec.len;
        o.g.position.set(o.down ? 5.5 : 0, cableY(spec, d), -d);
        o.g.visible = Math.abs(-d - c.z) > 6 || o.down;
      });
      for (const o of sightObjs) {
        sightPos(o.sg, s.t, tgt);
        if (o.hazy) tgt.sub(cam.position).multiplyScalar(0.1).add(cam.position); // far: a tenth of the way, a tenth the size
        o.g.position.copy(tgt);
        o.g.scale.setScalar(o.hazy ? 0.1 : 1);
        if (o.sg.move) {
          const nx = sightAt(th, o.sg, s.t + 0.5);
          o.g.rotation.y = Math.atan2(-(nx.x - tgt.x), -(nx.z - tgt.z));
          const w = o.g.userData.wings as THREE.Mesh[] | undefined;
          if (w) (w[0]!.rotation.z = Math.sin(t * 3) * 0.4), (w[1]!.rotation.z = -Math.sin(t * 3) * 0.4);
        }
      }
      clouds.update(k.dt, cam.position.x, cam.position.z);
      gulls?.update(200, 0, c.z - 100);
      sea?.update(cam.position.x, cam.position.z);
    },
    target() {
      // The sight worth the most that hasn't got a photo yet.
      let best: Sight | null = null;
      SIGHTS[th].forEach((sg, i) => {
        if (s.best[i]! <= 0 && (!best || sg.pts > best.pts)) best = sg;
      });
      return best ? sightPos(best, s.t, new THREE.Vector3()) : null;
    },
    sound: () => ({ wind: 0.35, engine: 0, pitch: 0, water: 0 }),
    view() {
      const c = cabinAt(spec, s.t);
      return {
        ...BLANK,
        score: s.best.filter((b) => b > 0).length,
        total: s.best.length,
        points: s.points,
        stars: cableStars(s),
        t: s.t,
        timeLeft: Math.max(0, spec.dur - s.t),
        alt: Math.max(0, c.y - cableGround(spec, c.u)),
        film: s.film,
        phase: "cable",
        flash,
        done: s.done,
        lines: [
          [msg("Sights photographed"), `${fmtNum(s.best.filter((b) => b > 0).length)}/${fmtNum(s.best.length)}`],
          [msg("Photos taken"), fmtNum(FILM - s.film)],
          ...SIGHTS[th].flatMap((sg, i) => (s.best[i]! > 0 ? [[sg.label, `${sg.emoji} ${fmtNum(s.best[i]!)}`] as [string, string]] : [])),
        ],
      };
    },
  };
  return play;
}
