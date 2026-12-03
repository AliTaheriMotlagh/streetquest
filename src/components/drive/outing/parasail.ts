// Parasailing (rules: lib/seaFun.ts). Off Kish: a speedboat with a winch tows you round a loop past the island —
// beach, hotels, palms, the Greek ship — over water that's turquoise in the shallows and deep blue further out. In
// Yazd («tow»): a jeep tows a paraglider over a salt pan ringed by dunes at dusk, wind towers on the edge of town.
// The canopy breathes, its lines and the tow rope sag, the rider's legs swing; the boat throws a wake and spray.
// Three cameras: chase, from the boat (the souvenir photo), and the rider's own eyes.
import * as THREE from "three";
import { fmtNum, msg, t as tr } from "@/lib/i18n";
import { duneY } from "@/lib/outingGames";
import { boatAt, FLY_END, LINE, LINE_ELEV, LOOP, parasailRings, riderAt, seaStars, startSail, stepSail } from "@/lib/seaFun";
import { grainTexture, heightfield, makeBirds, makeClouds, makeSky, makeSpray, makeWater } from "./atmos";
import { BLANK, ease, type Flash, type Kit, type Play } from "./kit";
import { desertCar, person, speedboat } from "./models";
import { kishIsland, windTowers } from "./scenery";

export function parasail(k: Kit): Play {
  const S = k.scene, cam = k.camera, desert = k.pick.variant === "tow";
  cam.near = 0.3;
  cam.far = 7000;
  cam.fov = 62;
  const sky = makeSky(k, { near: 350, far: desert ? 2600 : 3800 });
  k.onCam.push(() => sky.follow(cam));

  // ---- the world under the flight
  let ground = (_x: number, _z: number) => 0;
  let water: ReturnType<typeof makeWater> | null = null;
  if (desert) {
    // A flat clay pan under the loop, dunes rising all round it.
    const e = (x: number, z: number) => Math.hypot(x / LOOP.a, z / LOOP.b);
    ground = (x, z) => {
      const d = e(x, z);
      return d < 1.25 ? 0 : duneY(x * 1.7, z * 1.7, "desert") * Math.min(1, (d - 1.25) / 0.35) * 1.4;
    };
    const sand = new THREE.Color(k.look.ground), clay = new THREE.Color(0xbf9a74);
    heightfield(k, {
      size: 3200,
      segs: 180,
      y: ground,
      color: (x, z, y, out) => {
        out.copy(e(x, z) < 1.25 ? clay : sand).multiplyScalar(0.85 + Math.min(0.3, y * 0.02));
      },
      map: grainTexture(k, { base: 0.9, spread: 0.18, repeat: 120, streaks: true }),
    });
    windTowers(k, { x: LOOP.a * 1.5, y: 0, z: -LOOP.b * 0.6 }, k.lite ? 5 : 9);
  } else {
    const island = kishIsland(k, { x: 0, z: -760 }, 620, 410);
    water = makeWater(k, { size: 3600, amp: 0.5, tint: island.tint });
  }
  const clouds = makeClouds(k, { n: 16, height: desert ? 700 : 430, spread: 3400, size: 280, opacity: desert ? 0.55 : 0.85 });
  const gulls = desert ? null : makeBirds(k, { n: 9, radius: 140, height: 38 });

  // ---- the tow: boat (or jeep), rope, rider, canopy
  const boat = desert ? desertCar(k, "jeep") : speedboat(k, { winch: true });
  S.add(boat.g);
  const ropeN = 20, ropePts = new Float32Array(ropeN * 3);
  const ropeGeo = k.keep(new THREE.BufferGeometry());
  ropeGeo.setAttribute("position", new THREE.BufferAttribute(ropePts, 3));
  const rope = new THREE.Line(ropeGeo, k.keep(new THREE.LineBasicMaterial({ color: 0x2b2b2b })));
  rope.frustumCulled = false;
  S.add(rope);
  const rider = person(k, { shirt: 0x263238, vest: 0xff6d00, helmet: desert ? 0xfafafa : null });
  S.add(rider.g);
  rider.armL.rotation.set(2.85, 0, 0.18); // hands up on the risers
  rider.armR.rotation.set(2.85, 0, -0.18);
  const CAP = Math.PI / 3.1, R = 7, RIM_Y = R * Math.cos(CAP), RIM_R = R * Math.sin(CAP), Y = new THREE.Vector3(0, 1, 0);
  // Panels in crisp stripes: one colour per triangle (no blending between vertices), three segments a stripe.
  const canopyGeo = new THREE.SphereGeometry(R, 36, 8, 0, Math.PI * 2, 0.12, CAP - 0.12).toNonIndexed();
  const stripes = desert ? [0x1e88e5, 0xffffff, 0xff7043] : [0xe53935, 0xfdd835, 0xffffff];
  const cols: number[] = [], cp = canopyGeo.attributes.position as THREE.BufferAttribute, sc = new THREE.Color();
  for (let i = 0; i < cp.count; i += 3) {
    const a = Math.atan2(cp.getZ(i) + cp.getZ(i + 1) + cp.getZ(i + 2), cp.getX(i) + cp.getX(i + 1) + cp.getX(i + 2));
    sc.setHex(stripes[Math.floor(((a + Math.PI) / (Math.PI * 2)) * 12) % 3]!);
    for (let j = 0; j < 3; j++) cols.push(sc.r, sc.g, sc.b);
  }
  canopyGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  const canopy = k.mesh(canopyGeo, k.keep(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.65 })));
  const lineN = 12, linePts = new Float32Array(lineN * 6);
  const linesGeo = k.keep(new THREE.BufferGeometry());
  linesGeo.setAttribute("position", new THREE.BufferAttribute(linePts, 3));
  const lines = new THREE.LineSegments(linesGeo, k.keep(new THREE.LineBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.8 })));
  lines.frustumCulled = false;
  S.add(lines);

  // ---- gold rings (the photo spots)
  const rings = parasailRings(k.seed);
  const ringGeo = k.keep(new THREE.TorusGeometry(7, 0.5, 10, 40)), glowGeo = k.keep(new THREE.CircleGeometry(6.6, 32));
  const gold = k.mat(0xffc107, { emissive: 0xffa000, emissiveIntensity: 0.7, metalness: 0.6, roughness: 0.25 });
  const nextMat = k.mat(0xffd54f, { emissive: 0xffc107, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.2 });
  const doneMat = k.mat(0x66bb6a, { emissive: 0x2e7d32, emissiveIntensity: 0.8, transparent: true, opacity: 0.45 });
  const missMat = k.mat(0x9e9e9e, { transparent: true, opacity: 0.25 });
  const glowMat = k.keep(new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ringAt = (i: number) => {
    const r = rings[i]!, b = boatAt(r.t);
    return new THREE.Vector3(r.x, r.y + ground(b.x, b.z), r.z);
  };
  const ringMeshes = rings.map((rg, i) => {
    const g = new THREE.Group();
    const m = new THREE.Mesh(ringGeo, gold), glow = new THREE.Mesh(glowGeo, glowMat);
    g.add(m, glow);
    g.position.copy(ringAt(i));
    const b = boatAt(rg.t);
    g.lookAt(g.position.x + b.hx, g.position.y, g.position.z + b.hz);
    S.add(g);
    return { g, m, glow, gone: 0 };
  });

  const foam = makeSpray(k, desert ? { max: 260, size: 2.6, color: 0x9c7a58, gravity: -0.25, drag: 0.7, opacity: 0.3 } : { max: 420, size: 1.1, gravity: 0, drag: 0.5, opacity: 0.6 });
  const splash = makeSpray(k, desert ? { max: 10, size: 1, color: 0xd9b48a } : { max: 160, size: 0.6, gravity: 9.8, drag: 0.3 });
  const burst = makeSpray(k, { max: 140, size: 1.1, color: 0xffe082, gravity: 1.5, drag: 1.2, opacity: 1 });

  let s = startSail(rings), flash: Flash | null = null, maxAlt = 0, camMode = 0, camInit = false;
  const rp = new THREE.Vector3(), up = new THREE.Vector3(), edge = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3();
  const lookAt = new THREE.Vector3();
  const groundAt = (x: number, z: number) => (water ? water.heightAt(x, z) : ground(x, z));
  const nextRing = () => rings.findIndex((r, i) => !s.taken[i] && s.t < r.t + 1.5);

  const play: Play = {
    focus,
    cams: 3,
    setCam: (i) => ((camMode = i), (camInit = false)),
    tick(dt, input) {
      if (dt > 0) {
        const before = s;
        s = stepSail(s, input, dt, rings);
        if (s.last && s.last !== before.last) {
          flash = { key: s.last.how, t: s.t, ...(s.points > before.points ? { pts: s.points - before.points } : {}) };
          if (s.last.how !== "miss") {
            const p = ringAt(s.last.i);
            for (let j = 0; j < 60; j++) {
              const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 6;
              burst.emit(p.x, p.y, p.z, Math.cos(a) * v, (Math.random() - 0.3) * v, Math.sin(a) * v, 1.1);
            }
          }
        }
      }
      const t = s.t, b = boatAt(t), wd = k.dt;
      const by = groundAt(b.x, b.z);
      // The boat rides the swell (or the jeep the clay), rolls and pitches a little, bow up under power.
      boat.g.position.set(b.x, by + (desert ? 0 : 0.15), b.z);
      boat.g.rotation.set(desert ? 0 : 0.05 + Math.sin(k.time * 1.7) * 0.02, b.yaw, Math.sin(k.time * 1.3) * (desert ? 0.01 : 0.035), "YXZ");
      if ("flag" in boat) boat.flag.rotation.y = Math.sin(k.time * 9) * 0.25;
      if ("spin" in boat) boat.spin(t * 14 / 0.45);
      const p = riderAt(t, s.line, s.side);
      rp.set(p.x, Math.max(by + 1.6, p.y), p.z);
      maxAlt = Math.max(maxAlt, rp.y - groundAt(rp.x, rp.z));
      // Rider hangs under the canopy, leaning with the swing; legs swing.
      rider.g.position.set(rp.x, rp.y - 1.3, rp.z);
      rider.g.rotation.set(0.15, b.yaw, -s.side * 0.35 - s.sideV * 0.12, "YXZ");
      const kick = Math.sin(k.time * 1.6) * 0.25;
      rider.legL.rotation.x = 0.5 + kick;
      rider.legR.rotation.x = 0.5 - kick * 0.8;
      // Canopy: above the rider, tipped back by the tow and out by the swing; it breathes in the wind.
      up.set(-b.hx * Math.sin(LINE_ELEV) * 0.45 - b.hz * (s.side * 0.3 + s.sideV * 0.1), 1, -b.hz * Math.sin(LINE_ELEV) * 0.45 + b.hx * (s.side * 0.3 + s.sideV * 0.1)).normalize();
      canopy.quaternion.setFromUnitVectors(Y, up);
      const breathe = 1 + Math.sin(k.time * 2.3) * 0.02 + (s.phase === "up" ? (1 - Math.min(1, s.line / LINE.start)) * -0.3 : 0);
      canopy.scale.set(breathe, 1 / breathe, breathe);
      canopy.position.copy(rp).addScaledVector(up, 5.6 - RIM_Y);
      for (let i = 0; i < lineN; i++) {
        const a = (i / lineN) * Math.PI * 2;
        edge.set(Math.cos(a) * RIM_R * breathe, RIM_Y, Math.sin(a) * RIM_R * breathe).applyQuaternion(canopy.quaternion).add(canopy.position);
        linePts.set([rp.x + (i % 2 ? 0.2 : -0.2), rp.y + 0.35, rp.z, edge.x, edge.y, edge.z], i * 6);
      }
      linesGeo.attributes.position!.needsUpdate = true;
      // The rope: from the winch to the harness, sagging under its weight.
      const ax = b.x + b.hx * 2.5, ay = by + 1.6, az = b.z + b.hz * 2.5, len = Math.hypot(rp.x - ax, rp.y - ay, rp.z - az);
      for (let i = 0; i < ropeN; i++) {
        const u = i / (ropeN - 1);
        ropePts.set([ax + (rp.x - ax) * u, ay + (rp.y - ay) * u - len * 0.035 * 4 * u * (1 - u), az + (rp.z - az) * u], i * 3);
      }
      ropeGeo.attributes.position!.needsUpdate = true;
      // Rings: the next one glows and pulses, taken ones go green and shrink away, missed ones grey.
      const nx = nextRing();
      ringMeshes.forEach((r, i) => {
        const taken = s.taken[i], missed = !taken && s.t >= rings[i]!.t + 1.5;
        r.m.material = taken ? doneMat : missed ? missMat : i === nx ? nextMat : gold;
        if (taken) r.gone = Math.min(1, r.gone + wd * 1.6);
        const pulse = i === nx ? 1 + Math.sin(k.time * 5) * 0.06 : 1;
        r.g.scale.setScalar((1 - r.gone * 0.8) * pulse);
        r.g.visible = r.gone < 1;
        r.m.rotation.z += wd * (taken ? 3 : 0.5);
        r.glow.visible = i === nx;
      });
      // Wake and spray (or dust) behind the boat.
      if (dt > 0) {
        for (let j = 0; j < (k.lite ? 1 : 2); j++) {
          const side = j % 2 ? 1 : -1;
          foam.emit(b.x - b.hx * 4.5 + -b.hz * side * 1.1, by + (desert ? 0.6 : 0.25), b.z - b.hz * 4.5 + b.hx * side * 1.1, -b.hx * 1.5 + -b.hz * side * 2.4, desert ? 0.6 : 0, -b.hz * 1.5 + b.hx * side * 2.4, desert ? 2.2 : 3.2);
        }
        if (!desert && Math.random() < 0.7) splash.emit(b.x + b.hx * 4 + (Math.random() - 0.5) * 2, by + 0.4, b.z + b.hz * 4, -b.hz * (Math.random() - 0.5) * 6, 2 + Math.random() * 3, b.hx * (Math.random() - 0.5) * 6, 0.8);
      }
      foam.update(wd);
      splash.update(wd);
      burst.update(wd);
      clouds.update(wd, cam.position.x, cam.position.z);
      gulls?.update(b.x * 0.6, 0, b.z * 0.6 - 200);
      // ---- cameras
      focus.copy(s.line > 2 ? rp : boat.g.position);
      if (camMode === 0) {
        // Chase: behind and to the side of the rider, looking ahead past the boat.
        want.set(rp.x - b.hx * 17 + b.hz * 7, rp.y + 4.5, rp.z - b.hz * 17 - b.hx * 7);
        look.set(b.x + b.hx * 30, Math.max(by + 2, rp.y * 0.55), b.z + b.hz * 30);
      } else if (camMode === 1) {
        // From the boat's bow, back and up at the rider over the stern and the rope: the photo everyone buys.
        want.set(b.x + b.hx * 3.2 + b.hz * 1.3, by + 2.4, b.z + b.hz * 3.2 - b.hx * 1.3);
        look.set(rp.x * 0.75 + b.x * 0.25, by + (rp.y - by) * 0.36, rp.z * 0.75 + b.z * 0.25);
      } else {
        // The rider's eyes: your feet, the boat far below, the sea and the horizon ahead.
        want.set(rp.x + b.hx * 0.35, rp.y + 0.25, rp.z + b.hz * 0.35);
        look.set(b.x + b.hx * 60, by, b.z + b.hz * 60);
      }
      rider.head.visible = camMode !== 2;
      const fov = camMode === 1 ? 76 : 62; // the boat's camera is a wide lens: the stern, the rope and you in one frame
      if (cam.fov !== fov) (cam.fov = fov), cam.updateProjectionMatrix();
      if (!camInit) cam.position.copy(want), lookAt.copy(look), (camInit = true);
      cam.position.lerp(want, camMode === 2 ? 1 : ease(3.2, wd || 0.016));
      lookAt.lerp(look, ease(5, wd || 0.016));
      cam.lookAt(lookAt);
      water?.update(cam.position.x, cam.position.z);
    },
    target() {
      const i = nextRing();
      return i >= 0 && s.phase === "fly" ? ringAt(i) : null;
    },
    sound() {
      const alt = rp.y - groundAt(rp.x, rp.z);
      return { wind: Math.min(1, 0.25 + alt / 80 + Math.abs(s.sideV) * 0.25), engine: s.phase === "done" ? 0.05 : desert ? 0.35 : 0.2, pitch: 0.55, water: desert ? 0 : 0.3 };
    },
    view() {
      const alt = Math.max(0, rp.y - groundAt(rp.x, rp.z));
      return {
        ...BLANK,
        score: s.score,
        total: rings.length,
        points: s.points,
        stars: seaStars(s.score, rings.length),
        t: s.t,
        timeLeft: s.phase === "fly" ? Math.max(0, FLY_END - s.t) : null,
        alt,
        streak: s.streak,
        phase: s.phase,
        flash,
        done: s.phase === "done" ? "end" : null,
        lines: [
          [msg("Rings"), `${fmtNum(s.score)}/${fmtNum(rings.length)}`],
          [msg("Through the middle"), fmtNum(s.perfect)],
          [msg("Best run"), fmtNum(s.best)],
          [msg("Highest"), tr("{n} m", { n: fmtNum(Math.round(maxAlt)) })],
        ],
      };
    },
  };
  return play;
}
