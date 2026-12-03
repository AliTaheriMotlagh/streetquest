// Off-road in the desert (rules: lib/outingGames.ts dunes*): a jeep over Yazd's sand sea at dusk (stars coming
// out, a camel caravan, a caravanserai, headlights on) or a buggy weaving between the Kaluts' giant ridges. Reach
// every flag; crests throw you in the air. The ground near the car is a fine patch that follows it (sharp crests
// stay sharp), a coarse one reaches the horizon. Dust flies off the tyres; landing hard throws up a cloud.
import * as THREE from "three";
import { fmtNum, msg, t as tr } from "@/lib/i18n";
import { DUNES, duneFlags, duneStars, duneY, kalutRidges, startDunes, stepDunes, type DuneTheme, type DuneVariant } from "@/lib/outingGames";
import { grainTexture, makeClouds, makeSky, makeSpray } from "./atmos";
import { BLANK, ease, type Flash, type Kit, type Play } from "./kit";
import { desertCar, person, seat } from "./models";

export function dunes(k: Kit): Play {
  const S = k.scene, cam = k.camera, theme: DuneTheme = k.pick.theme === "kaluts" ? "kaluts" : "desert", v = (k.pick.variant ?? (theme === "kaluts" ? "buggy" : "jeep")) as DuneVariant, spec = DUNES[v];
  cam.near = 0.2;
  cam.far = 5000;
  cam.fov = 68;
  const sky = makeSky(k, { near: 250, far: theme === "desert" ? 1800 : 2200 });
  k.onCam.push(() => sky.follow(cam));
  if (theme === "kaluts") makeClouds(k, { n: 8, height: 600, spread: 4000, size: 300, opacity: 0.5 });
  const ridges = theme === "kaluts" ? kalutRidges(k.seed, spec.radius) : [];
  const flags = duneFlags(k.seed, v, ridges, theme);
  const groundY = (x: number, z: number) => duneY(x, z, theme);

  // ---- ground: a coarse sheet to the horizon, a fine patch round the car
  const sandA = new THREE.Color(k.look.ground), sandB = new THREE.Color(theme === "desert" ? 0xb97f48 : 0xa86a3a);
  const tex = grainTexture(k, { base: 0.92, spread: 0.16, repeat: 1, streaks: true });
  const colour = (x: number, z: number, y: number, o: THREE.Color) => o.copy(sandA).lerp(sandB, Math.min(1, Math.max(0, 0.5 - y * 0.06 + 0.25 * Math.sin(x * 0.05 + z * 0.04))));
  const sheet = (size: number, segs: number, drop: number, repeat: number) => {
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(geo.attributes.position!.count * 3), 3));
    const t2 = tex.clone();
    k.keep(t2);
    t2.repeat.set(repeat, repeat);
    t2.needsUpdate = true;
    const m = k.mesh(geo, k.mat(0xffffff, { vertexColors: true, roughness: 0.97, map: t2, polygonOffset: drop > 0, polygonOffsetFactor: drop > 0 ? 2 : 0, polygonOffsetUnits: drop > 0 ? 2 : 0 }));
    const base = Float32Array.from(geo.attributes.position!.array as Float32Array);
    const c = new THREE.Color();
    return {
      m,
      at(cx: number, cz: number) {
        const p = geo.attributes.position as THREE.BufferAttribute, col = geo.attributes.color as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const x = base[i * 3]! + cx, z = base[i * 3 + 2]! + cz, y = groundY(x, z) - drop;
          p.setXYZ(i, x, y, z);
          colour(x, z, y, c);
          col.setXYZ(i, c.r, c.g, c.b);
        }
        p.needsUpdate = true;
        col.needsUpdate = true;
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
      },
    };
  };
  // Out past the fog's far end wherever the car goes, so the ground melts into the haze instead of stopping short of it.
  const coarse = sheet(6200, k.lite ? 120 : 190, 0.35, 330);
  coarse.at(0, 0);
  const STEP = 24, fine = sheet(k.lite ? 180 : 240, k.lite ? 72 : 120, 0, 14);
  let fx = NaN, fz = NaN;

  // ---- the Kaluts: tall eroded ridges, layered in reds and browns
  for (const rg of ridges) {
    const geo = new THREE.CylinderGeometry(0.55, 1, 1, 12, 6);
    const p = geo.attributes.position as THREE.BufferAttribute, cols: number[] = [], c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + 0.5;
      // Wind-cut grooves along the length and bands of colour up the face.
      p.setX(i, p.getX(i) * (1 + Math.sin(p.getZ(i) * 9) * 0.04));
      c.setHex(0xa0522d).lerp(new THREE.Color(0xd2a679), 0.5 + 0.5 * Math.sin(y * 14));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const m = k.mesh(geo, k.mat(0xffffff, { vertexColors: true, roughness: 1, flatShading: true }));
    m.scale.set(rg.a, rg.h, rg.b);
    m.position.set(rg.x, groundY(rg.x, rg.z) + rg.h / 2 - 1, rg.z);
    m.rotation.y = -rg.rot;
  }
  if (theme === "desert") {
    // A caravanserai on the edge and a line of camels walking.
    const mud = k.mat(0xc8a06a, { roughness: 1 });
    const kh = new THREE.Group();
    for (const [x, z, w, d] of [[0, -30, 60, 4], [0, 30, 60, 4], [-30, 0, 4, 60], [30, 0, 4, 60]]) k.mesh(new THREE.BoxGeometry(w!, 8, d!), mud, kh).position.set(x!, 4, z!);
    for (const [x, z] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) k.mesh(new THREE.CylinderGeometry(4, 4.5, 10, 10), mud, kh).position.set(x!, 5, z!);
    kh.position.set(spec.radius * 1.15, groundY(spec.radius * 1.15, -60), -60);
    S.add(kh);
  }
  const camels = theme === "desert" ? Array.from({ length: k.lite ? 3 : 5 }, (_, i) => {
    const g = new THREE.Group(), hair = k.mat(0xb08350, { roughness: 1 });
    k.mesh(new THREE.CapsuleGeometry(0.5, 1.3, 4, 10).rotateZ(Math.PI / 2), hair, g).position.y = 2;
    k.mesh(new THREE.SphereGeometry(0.45, 10, 8), hair, g).position.set(0, 2.55, 0);
    const neck = k.mesh(new THREE.CapsuleGeometry(0.16, 0.9, 3, 8), hair, g);
    neck.position.set(-1.05, 2.5, 0);
    neck.rotation.z = -0.7;
    k.mesh(new THREE.BoxGeometry(0.55, 0.28, 0.28), hair, g).position.set(-1.45, 2.95, 0);
    const legs = [[-0.6, 0.25], [-0.6, -0.25], [0.6, 0.25], [0.6, -0.25]].map(([x, z]) => {
      const l = new THREE.Group();
      l.position.set(x!, 1.6, z!);
      k.mesh(new THREE.CylinderGeometry(0.08, 0.06, 1.6, 6), hair, l).position.y = -0.8;
      g.add(l);
      return l;
    });
    S.add(g);
    return { g, legs, i };
  }) : [];

  // ---- flags
  const pole = k.keep(new THREE.CylinderGeometry(0.06, 0.06, 5, 6)), cloth = k.keep(new THREE.PlaneGeometry(1.6, 1, 6, 3));
  const flagMat = k.mat(0xff1744, { side: THREE.DoubleSide, emissive: theme === "desert" ? 0x550000 : 0x000000 });
  const ringMat = k.keep(new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
  const ringGeo = k.keep(new THREE.RingGeometry(5.5, 7, 32).rotateX(-Math.PI / 2));
  const flagObjs = flags.map((f) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(pole, k.mat(0xeeeeee)));
    (g.children[0] as THREE.Mesh).position.y = 2.5;
    const c = new THREE.Mesh(cloth, flagMat);
    c.position.set(0.8, 4.4, 0);
    g.add(c);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.15;
    g.add(ring);
    if (theme === "desert") {
      const lamp = new THREE.PointLight(0xffb74d, 6, 30, 1.6);
      lamp.position.y = 3;
      g.add(lamp);
    }
    g.position.set(f.x, f.y, f.z);
    S.add(g);
    return { g, c };
  });

  // ---- the car, its driver, headlights at dusk
  const car = desertCar(k, v);
  S.add(car.g);
  const driver = person(k, { shirt: 0x5d4037, vest: null, helmet: v === "buggy" ? 0xffffff : null });
  seat(driver, 1.1);
  driver.g.position.set(-0.4, v === "buggy" ? 0.25 : 0.55, 0.2);
  car.body.add(driver.g);
  if (theme === "desert") {
    for (const x of [-0.65, 0.65]) {
      const sp = new THREE.SpotLight(0xfff1cc, 40, 70, 0.45, 0.6, 1.4);
      sp.position.set(x, 1.2, -2.2);
      sp.target.position.set(x, 0, -20);
      car.body.add(sp, sp.target);
    }
  }
  const dust = makeSpray(k, { max: 420, size: 1.8, color: theme === "desert" ? 0xa9845f : 0x9c6a48, gravity: -0.4, drag: 1.3, opacity: 0.32 });

  let s = startDunes(flags, theme), flash: Flash | null = null, camMode = 0, camInit = false, topSpeed = 0, bestAir = 0, wheel = 0, pitch = 0, roll = 0, airPrev = 0;
  const want = new THREE.Vector3(), look = new THREE.Vector3(), lookAt = new THREE.Vector3(), focus = new THREE.Vector3();
  const play: Play = {
    focus,
    cams: 3,
    setCam: (i) => ((camMode = i), (camInit = false)),
    tick(dt, input) {
      if (dt > 0) {
        const before = s;
        s = stepDunes(s, input, dt, flags, ridges, theme, spec);
        if (s.last && s.last !== before.last) flash = { key: s.last.how, t: s.t, ...(s.last.pts ? { pts: s.last.pts } : {}) };
        topSpeed = Math.max(topSpeed, s.speed);
        bestAir = Math.max(bestAir, s.air);
        // Landing: a cloud of dust.
        if (airPrev > 0.3 && s.air === 0) for (let j = 0; j < 40; j++) dust.emit(s.x + (Math.random() - 0.5) * 3, s.y + 0.3, s.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 8, 1 + Math.random() * 2, (Math.random() - 0.5) * 8, 1.6);
        airPrev = s.air;
      }
      const wd = k.dt, hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw);
      // Follow the car with the fine ground.
      const cx = Math.round(s.x / STEP) * STEP, cz = Math.round(s.z / STEP) * STEP;
      if (cx !== fx || cz !== fz) (fx = cx), (fz = cz), fine.at(cx, cz);
      // Pitch and roll from the sand under the wheels (held while flying).
      const flying = s.y > groundY(s.x, s.z) + 0.1;
      if (!flying) {
        const fy = groundY(s.x + hx * 1.4, s.z + hz * 1.4), by = groundY(s.x - hx * 1.4, s.z - hz * 1.4);
        const ly = groundY(s.x - hz * 0.9, s.z + hx * 0.9), ry = groundY(s.x + hz * 0.9, s.z - hx * 0.9);
        pitch += (Math.atan2(fy - by, 2.8) - pitch) * ease(10, wd || 0.016);
        roll += (Math.atan2(ly - ry, 1.8) - roll) * ease(10, wd || 0.016);
      } else pitch += (-0.15 - pitch) * ease(1.5, wd || 0.016);
      car.g.position.set(s.x, s.y, s.z);
      car.g.rotation.set(pitch, s.yaw, roll, "YXZ");
      wheel += (s.speed * (wd || 0)) / 0.48;
      car.spin(wheel);
      const steer = dt > 0 ? (input.ax || (input.right ? 1 : input.left ? -1 : 0)) : 0;
      car.wheels[0]!.rotation.y = car.wheels[1]!.rotation.y = -steer * 0.4;
      car.body.position.y = flying ? 0.05 : Math.sin(k.time * 18) * 0.015 * Math.min(1, s.speed / 10);
      if (dt > 0 && !flying && Math.abs(s.speed) > 3) {
        const f = Math.min(1, Math.abs(s.speed) / spec.max);
        for (const side of [-1, 1]) if (Math.random() < f * (k.lite ? 0.5 : 1)) dust.emit(s.x - hx * 1.4 + -hz * side * 0.9, s.y + 0.3, s.z - hz * 1.4 + hx * side * 0.9, -hx * s.speed * 0.25 + (Math.random() - 0.5) * 2, 0.5 + Math.random() * 1.5, -hz * s.speed * 0.25 + (Math.random() - 0.5) * 2, 1.4);
      }
      dust.update(wd);
      flagObjs.forEach((f, i) => {
        f.g.visible = !s.got[i];
        const pa = f.c.geometry.attributes.position as THREE.BufferAttribute;
        if (i === 0) for (let j = 0; j < pa.count; j++) pa.setZ(j, Math.sin(k.time * 6 + pa.getX(j) * 3) * 0.12 * (pa.getX(j) + 0.8));
        if (i === 0) pa.needsUpdate = true;
        (f.g.children[2] as THREE.Mesh).scale.setScalar(1 + Math.sin(k.time * 3 + i) * 0.05);
      });
      camels.forEach((c) => {
        const a = k.time * 0.012 + c.i * 0.012, R = spec.radius * 0.95;
        const x = Math.cos(a) * R, z = Math.sin(a) * R;
        c.g.position.set(x, groundY(x, z), z);
        c.g.rotation.y = -a;
        c.legs.forEach((l, j) => (l.rotation.z = Math.sin(k.time * 2.2 + (j % 2) * Math.PI + (j > 1 ? 0.5 : 0)) * 0.3));
      });
      // Cameras: chase on a lagging arm, the bonnet, low and wide beside the track.
      focus.copy(car.g.position);
      if (camMode === 0) {
        want.set(s.x - hx * 9, s.y + 3.6, s.z - hz * 9);
        want.y = Math.max(want.y, groundY(want.x, want.z) + 1.5);
        look.set(s.x + hx * 10, s.y + 1.2, s.z + hz * 10);
      } else if (camMode === 1) {
        want.set(s.x + hx * 0.4, s.y + (v === "buggy" ? 1.75 : 2.35), s.z + hz * 0.4);
        look.set(s.x + hx * 20, s.y + 1.2 + pitch * 15, s.z + hz * 20);
      } else {
        want.set(s.x - hz * 7 + hx * 4, s.y + 0.8, s.z + hx * 7 + hz * 4);
        want.y = Math.max(want.y, groundY(want.x, want.z) + 0.6);
        look.copy(car.g.position);
      }
      if (!camInit) cam.position.copy(want), lookAt.copy(look), (camInit = true);
      cam.position.lerp(want, camMode === 1 ? 1 : ease(4, wd || 0.016));
      lookAt.lerp(look, ease(8, wd || 0.016));
      cam.lookAt(lookAt);
      if (camMode === 1) cam.rotateZ(roll);
      const fov = 68 + Math.min(10, Math.max(0, s.speed - 8) * 0.6);
      if (Math.abs(cam.fov - fov) > 0.1) (cam.fov += (fov - cam.fov) * ease(3, wd || 0.016)), cam.updateProjectionMatrix();
    },
    target() {
      let best = -1, bd = Infinity;
      flags.forEach((f, i) => {
        const d = Math.hypot(f.x - s.x, f.z - s.z);
        if (!s.got[i] && d < bd) (bd = d), (best = i);
      });
      return best >= 0 ? new THREE.Vector3(flags[best]!.x, flags[best]!.y + 4, flags[best]!.z) : null;
    },
    sound: () => ({ wind: Math.min(1, Math.abs(s.speed) / 25 + (s.air > 0 ? 0.3 : 0)), engine: 0.7, pitch: Math.min(1, Math.abs(s.speed) / spec.max), water: 0 }),
    view() {
      return {
        ...BLANK,
        score: s.got.filter(Boolean).length,
        total: flags.length,
        points: s.points,
        stars: duneStars(s),
        t: s.t,
        timeLeft: Math.max(0, spec.limit - s.t),
        speed: s.speed,
        phase: "dunes",
        flash,
        done: s.done,
        lines: [
          [msg("Flags"), `${fmtNum(s.got.filter(Boolean).length)}/${fmtNum(flags.length)}`],
          [msg("Longest jump"), tr("{n} s", { n: fmtNum(Math.round(bestAir * 10) / 10) })],
          [msg("Top speed"), tr("{n} km/h", { n: fmtNum(Math.round(topSpeed * 3.6)) })],
          [msg("Time"), tr("{n} s", { n: fmtNum(Math.round(s.t)) })],
        ],
      };
    },
  };
  return play;
}
