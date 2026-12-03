// Down the mountain (rules: lib/outingGames.ts slope*): a mountain sled on steel rails above Tochal or Eynali (snow,
// pines, the track on posts and banked in the bends) — gravity pulls, you brake; or a snow tube down a channel in
// Kish's indoor snow park (a hall with lights, penguins watching). The faster you are, the wider the view; the
// bend ahead shows its safe speed on the HUD; too fast and the safety brake jolts you.
import * as THREE from "three";
import { msg, t as tr, fmtNum } from "@/lib/i18n";
import { safeAhead, SLOPE, slopePar, slopeStars, slopeTrack, startSlope, stepSlope, type SlopeVariant, type TrackPt } from "@/lib/outingGames";
import { grainTexture, heightfield, makeClouds, makeSky, makeSpray, makeTrees } from "./atmos";
import { BLANK, ease, type Flash, type Kit, type Play } from "./kit";
import { person, seat } from "./models";

export function slope(k: Kit): Play {
  const S = k.scene, cam = k.camera, v = (k.pick.variant ?? "coaster") as SlopeVariant, spec = SLOPE[v], indoor = k.pick.theme === "indoor";
  cam.near = 0.1;
  cam.far = indoor ? 900 : 6000;
  cam.fov = 70;
  const track = slopeTrack(k.seed, v);
  const right = (p: TrackPt) => new THREE.Vector3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
  const at = (s: number) => {
    const i = Math.min(track.length - 2, Math.max(0, Math.floor(s))), f = Math.min(1, Math.max(0, s - i)), a = track[i]!, b = track[i + 1]!;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, yaw: a.yaw + (b.yaw - a.yaw) * f, k: a.k, grade: a.grade };
  };
  // Track samples every 4 m for the ground's "how far from the track" (cheap enough to do once).
  const coarse = track.filter((_, i) => i % 4 === 0);
  const nearest = (x: number, z: number) => {
    let bd = Infinity, by = 0;
    for (const p of coarse) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < bd) (bd = d), (by = p.y);
    }
    return { d: Math.sqrt(bd), y: by };
  };
  const mid = track[Math.floor(track.length / 2)]!;

  if (indoor) {
    // The snow hall: walls, a roof with rows of lights, snow underfoot.
    S.background = new THREE.Color(0xdbe8f4);
    S.fog = new THREE.Fog(0xdbe8f4, 120, 700);
    S.add(new THREE.HemisphereLight(0xffffff, 0xb8c8d8, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(30, 200, 40);
    S.add(sun);
    const box = new THREE.Box3();
    for (const p of track) box.expandByPoint(new THREE.Vector3(p.x, p.y, p.z));
    const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const hall = k.mesh(new THREE.BoxGeometry(sz.x + 120, sz.y + 70, sz.z + 120), k.mat(0xe9f0f6, { side: THREE.BackSide, roughness: 0.9 }));
    hall.position.set(c.x, c.y + 20, c.z);
    const lamp = k.mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 2 });
    for (let i = 0; i < 24; i++) k.mesh(new THREE.BoxGeometry(14, 0.4, 2), lamp).position.set(c.x + ((i % 4) - 1.5) * (sz.x / 3), c.y + sz.y / 2 + 54, c.z + (Math.floor(i / 4) - 2.5) * (sz.z / 5));
    // Penguins by the run.
    for (let i = 0; i < (k.lite ? 6 : 14); i++) {
      const p = track[Math.floor(k.rand() * track.length)]!, r = right(p), side = k.rand() < 0.5 ? -1 : 1;
      const g = new THREE.Group();
      k.mesh(new THREE.CapsuleGeometry(0.28, 0.5, 4, 10), k.mat(0x1d1d22, { roughness: 0.5 }), g).position.y = 0.55;
      k.mesh(new THREE.CapsuleGeometry(0.2, 0.36, 4, 10), k.mat(0xfafafa, { roughness: 0.6 }), g).position.set(0, 0.5, -0.12);
      k.mesh(new THREE.ConeGeometry(0.06, 0.18, 6).rotateX(-Math.PI / 2), k.mat(0xffa000), g).position.set(0, 0.95, -0.28);
      g.position.set(p.x + r.x * side * (5 + k.rand() * 4), p.y - 1.4, p.z + r.z * side * (5 + k.rand() * 4));
      g.rotation.y = p.yaw + (side > 0 ? -Math.PI / 2 : Math.PI / 2);
      S.add(g);
    }
  } else {
    const sky = makeSky(k, { near: 200, far: 3200 });
    k.onCam.push(() => sky.follow(cam));
    makeClouds(k, { n: 14, height: 500, spread: 4000, size: 300 });
  }
  // Ground: carved round the track (it sits on short posts), the mountain rising and falling away beyond.
  const snowy = k.pick.theme === "snow" || indoor;
  const snow = new THREE.Color(0xf4f7fb), rock = new THREE.Color(0x8a7d6b), shade = new THREE.Color(0xd5deea);
  heightfield(k, {
    size: indoor ? 700 : 2400,
    segs: indoor ? 110 : 150,
    cx: mid.x,
    cz: mid.z,
    y: (x, z) => {
      const n = nearest(x, z), far = Math.min(1, Math.max(0, (n.d - 6) / 60));
      return n.y - 1.6 + far * (indoor ? 0 : 14 * Math.sin(x * 0.01 + z * 0.013) + 8 * Math.sin(x * 0.031 - z * 0.022)) - far * 2;
    },
    color: (x, z, y, o) => {
      if (snowy || y > spec.top * 0.25) o.copy(snow).lerp(shade, 0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.05));
      else o.copy(rock).lerp(snow, Math.min(1, Math.max(0, (y + 40) / 120)));
    },
    rough: 0.9,
    map: grainTexture(k, { base: 0.95, spread: 0.1, repeat: 140 }),
  });
  if (!indoor) {
    const pines: { x: number; y: number; z: number; s: number }[] = [];
    for (let i = 0; i < (k.lite ? 220 : 600); i++) {
      const p = track[Math.floor(k.rand() * track.length)]!, r = right(p), side = k.rand() < 0.5 ? -1 : 1, d = 9 + k.rand() * 90;
      const x = p.x + r.x * side * d, z = p.z + r.z * side * d;
      const n = nearest(x, z);
      if (n.d < 8) continue;
      pines.push({ x, y: n.y - 1.6 - Math.min(1, (n.d - 6) / 60) * 2, z, s: 0.8 + k.rand() * 0.8 });
    }
    makeTrees(k, "pine", pines);
  }

  // ---- the track
  const steel = k.mat(0xb0bec5, { metalness: 0.85, roughness: 0.25 });
  if (v === "coaster") {
    for (const side of [-0.42, 0.42]) {
      const pts = track.filter((_, i) => i % 3 === 0).map((p) => {
        const r = right(p), bank = Math.max(-0.45, Math.min(0.45, p.k * 9));
        return new THREE.Vector3(p.x + r.x * side, p.y + side * Math.sin(bank) * 0.5, p.z + r.z * side); // the outside rail higher
      });
      k.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.05, 6), steel);
    }
    const sleeper = new THREE.InstancedMesh(k.keep(new THREE.BoxGeometry(1.1, 0.08, 0.2)), k.mat(0x546e7a, { metalness: 0.5, roughness: 0.4 }), Math.ceil(track.length / 1.5));
    const post = new THREE.InstancedMesh(k.keep(new THREE.CylinderGeometry(0.07, 0.09, 1, 6).translate(0, -0.5, 0)), steel, Math.ceil(track.length / 6));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
    let si = 0, pi = 0;
    track.forEach((p, i) => {
      if (i % 3 === 0 && si < sleeper.count) {
        q.setFromEuler(e.set(0, p.yaw, Math.max(-0.45, Math.min(0.45, p.k * 9)), "YXZ"));
        sleeper.setMatrixAt(si++, m.compose(pv.set(p.x, p.y - 0.06, p.z), q, sc.set(1, 1, 1)));
      }
      if (i % 6 === 0 && pi < post.count) {
        const h = Math.max(0.3, p.y - (nearest(p.x, p.z).y - 1.6) + 0.2);
        post.setMatrixAt(pi++, m.compose(pv.set(p.x, p.y - 0.1, p.z), q.identity(), sc.set(1, h, 1)));
      }
    });
    sleeper.count = si;
    post.count = pi;
    S.add(sleeper, post);
  } else {
    // A U-shaped snow channel along the track.
    const prof = 9, R = 2.3, pos: number[] = [], idx: number[] = [];
    const rows = track.filter((_, i) => i % 2 === 0);
    rows.forEach((p) => {
      const r = right(p);
      for (let j = 0; j < prof; j++) {
        const a = (-0.62 + (1.24 * j) / (prof - 1)) * Math.PI;
        pos.push(p.x + r.x * Math.sin(a) * R, p.y + 0.4 - Math.cos(a) * R + R - 0.4, p.z + r.z * Math.sin(a) * R);
      }
    });
    for (let i = 0; i < rows.length - 1; i++)
      for (let j = 0; j < prof - 1; j++) {
        const a = i * prof + j, b = a + prof;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    k.mesh(g, k.mat(0xf7fbff, { roughness: 0.85, side: THREE.DoubleSide, map: grainTexture(k, { base: 0.96, spread: 0.08, repeat: 20 }) }));
  }
  // Start and finish gates.
  for (const p of [track[2]!, track[track.length - 3]!]) {
    const r = right(p), g = new THREE.Group();
    for (const s of [-1, 1]) k.mesh(new THREE.BoxGeometry(0.3, 3.2, 0.3), k.mat(0x37474f), g).position.set(s * 1.8, 1.6, 0);
    k.mesh(new THREE.BoxGeometry(3.9, 0.6, 0.2), k.mat(0xd32f2f, { emissive: 0x400000 }), g).position.y = 3.2;
    g.position.set(p.x, p.y - 0.5, p.z);
    g.rotation.y = Math.atan2(r.x, r.z) - Math.PI / 2;
    S.add(g);
  }

  // ---- the sled (or tube) and its rider
  const sled = new THREE.Group();
  S.add(sled);
  const ride = new THREE.Group();
  sled.add(ride);
  if (v === "coaster") {
    k.mesh(new THREE.BoxGeometry(0.85, 0.3, 1.6), k.mat(0xff6f00, { roughness: 0.35, metalness: 0.2 }), ride).position.y = 0.25;
    k.mesh(new THREE.BoxGeometry(0.8, 0.6, 0.12), k.mat(0x212121), ride).position.set(0, 0.6, 0.75);
    for (const x of [-0.32, 0.32]) k.mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), steel, ride).position.set(x, 0.55, -0.3);
  } else k.mesh(new THREE.TorusGeometry(0.8, 0.32, 10, 24).rotateX(Math.PI / 2), k.mat(0x1e88e5, { roughness: 0.4 }), ride).position.y = 0.3;
  const rider = person(k, { shirt: v === "coaster" ? 0xc62828 : 0x6a1b9a, vest: null, helmet: v === "coaster" ? 0x212121 : null });
  seat(rider, v === "coaster" ? 0.9 : 0.4);
  rider.g.position.set(0, -0.45, 0.25); // hips on the seat
  rider.g.scale.setScalar(0.95);
  ride.add(rider.g);
  const flakes = makeSpray(k, { max: 300, size: 0.25, gravity: 1.2, drag: 0.4, opacity: 0.9 });

  let s = startSlope(), flash: Flash | null = null, camMode = 0, camInit = false, topSpeed = 0, shake = 0, tubeSide = 0;
  const want = new THREE.Vector3(), look = new THREE.Vector3(), lookAt = new THREE.Vector3(), focus = new THREE.Vector3();
  const play: Play = {
    focus,
    cams: 3,
    setCam: (i) => ((camMode = i), (camInit = false)),
    tick(dt, input) {
      if (dt > 0) {
        const before = s;
        s = stepSlope(s, input, dt, track, v);
        if (s.last && s.last !== before.last) {
          flash = { key: s.last.how, t: s.t };
          if (s.last.how === "crash") shake = 1;
        }
        topSpeed = Math.max(topSpeed, s.v);
      }
      const wd = k.dt, p = at(s.s), r = right(p as TrackPt);
      const bank = Math.max(-0.45, Math.min(0.45, p.k * 9));
      sled.position.set(p.x, p.y, p.z);
      sled.rotation.set(Math.atan(p.grade), p.yaw, v === "coaster" ? bank : 0, "YXZ");
      if (v === "tube") {
        // Up the channel's wall in a bend, the tube turning slowly.
        tubeSide += (Math.max(-1, Math.min(1, (s.latG / spec.lat) * Math.sign(p.k))) * 1.5 - tubeSide) * ease(4, wd || 0.016);
        ride.position.set(tubeSide, Math.abs(tubeSide) * 0.45, 0); // thrown to the outside of the bend
        ride.rotation.set(0, k.time * 0.6, tubeSide * 0.35);
      }
      shake = Math.max(0, shake - wd * 1.5);
      if (dt > 0 && s.v > 4 && Math.random() < 0.6) {
        const back = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        flakes.emit(p.x + back.x * 0.8 + r.x * (Math.random() - 0.5), p.y + 0.1, p.z + back.z * 0.8 + r.z * (Math.random() - 0.5), back.x * 2 + (Math.random() - 0.5) * 2, 1 + Math.random(), back.z * 2 + (Math.random() - 0.5) * 2, 0.8);
      }
      flakes.update(wd);
      focus.copy(sled.position);
      const hx = -Math.sin(p.yaw), hz = -Math.cos(p.yaw);
      if (camMode === 0) {
        want.set(p.x - hx * 6.5, p.y + 2.6, p.z - hz * 6.5);
        const ahead = at(s.s + 14);
        look.set(ahead.x, ahead.y + 0.6, ahead.z);
      } else if (camMode === 1) {
        want.set(p.x + hx * 0.1, p.y + 1.35, p.z + hz * 0.1);
        const ahead = at(s.s + 9);
        look.set(ahead.x, ahead.y + 0.9, ahead.z);
      } else {
        want.set(p.x + r.x * 7 - hx * 2, p.y + 2.2, p.z + r.z * 7 - hz * 2);
        look.copy(sled.position);
      }
      if (!camInit) cam.position.copy(want), lookAt.copy(look), (camInit = true);
      cam.position.lerp(want, camMode === 1 ? 1 : ease(5, wd || 0.016));
      lookAt.lerp(look, ease(8, wd || 0.016));
      cam.lookAt(lookAt);
      if (shake > 0) cam.rotateZ(Math.sin(k.time * 60) * 0.03 * shake), cam.rotateX(Math.sin(k.time * 47) * 0.02 * shake);
      if (camMode === 1) cam.rotateZ(bank * 0.6);
      const fov = 70 + Math.min(14, s.v * 0.7);
      if (Math.abs(cam.fov - fov) > 0.1) (cam.fov += (fov - cam.fov) * ease(3, wd || 0.016)), cam.updateProjectionMatrix();
    },
    target() {
      return null;
    },
    sound: () => ({ wind: Math.min(1, s.v / 16), engine: 0.15 + Math.min(0.5, s.v / 30), pitch: Math.min(1, s.v / 16) * 0.4, water: 0 }),
    view() {
      const safe = safeAhead(track, s.s, spec);
      return {
        ...BLANK,
        score: Math.round((s.s / (track.length - 1)) * 100),
        total: 100,
        points: Math.round(s.points),
        stars: slopeStars(s, track, v),
        t: s.t,
        speed: s.v,
        latG: s.latG,
        latMax: spec.lat,
        safe: Number.isFinite(safe) ? safe : null,
        phase: "slope",
        flash,
        done: s.done,
        lines: [
          [msg("Time"), tr("{n} s", { n: fmtNum(Math.round(s.t)) })],
          [msg("Good time"), tr("{n} s", { n: fmtNum(Math.round(slopePar(track, v))) })],
          [msg("Safety brake"), fmtNum(s.crashes)],
          [msg("Close to the limit"), tr("{n} s", { n: fmtNum(Math.round(s.close)) })],
          [msg("Top speed"), tr("{n} km/h", { n: fmtNum(Math.round(topSpeed * 3.6)) })],
        ],
      };
    },
  };
  return play;
}
