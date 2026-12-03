// Riding the water (rules: lib/outingGames.ts ride*): a jet ski or boat round a buoy course off Kish or Chabahar, a
// banana tube swinging behind a speedboat, a boat through the Hara mangroves (Qeshm) or the Anzali lagoon's reeds and
// lilies, a dolphin tour (they jump beside you), a glass-bottom boat over a reef you can see. The next gate has an
// inflatable arch over it and glows; the finish is chequered. Spray off the bow, a rooster tail from a jet ski, a
// foam wake; the hull pitches with speed and leans into turns.
import * as THREE from "three";
import { fmtNum, msg, t as tr } from "@/lib/i18n";
import { RIDE, rideCourse, rideStars, startRide, stepRide, type RideVariant } from "@/lib/outingGames";
import { floorY } from "@/lib/seaFun";
import { grainTexture, heightfield, makeBirds, makeClouds, makeSky, makeSpray, makeTrees, makeWater } from "./atmos";
import { BLANK, ease, type Flash, type Kit, type Play } from "./kit";
import { banana as bananaModel, dolphin as dolphinModel, glassBoat, jetski, person, seat, speedboat } from "./models";
import { kishIsland } from "./scenery";

export function ride(k: Kit): Play {
  const S = k.scene, cam = k.camera, v = (k.pick.variant ?? "jetski") as RideVariant, spec = RIDE[v], theme = k.pick.theme;
  cam.near = 0.2;
  cam.far = 5000;
  cam.fov = 66;
  const sky = makeSky(k, { near: 300, far: theme === "lagoon" ? 1800 : 3200 });
  k.onCam.push(() => sky.follow(cam));
  const course = rideCourse(k.seed, v);
  const glass = v === "glass", channel = v === "mangrove";

  // ---- water and shores
  let tint: ((x: number, z: number, o: THREE.Color) => void) | undefined;
  if (theme === "kish") tint = kishIsland(k, { x: 0, z: -spec.radius * 1.9 - 420 }, 620, 380).tint;
  const water = makeWater(k, { size: 3000, amp: channel ? 0.08 : glass ? 0.2 : 0.45, rough: channel ? 0.28 : 0.15, opacity: glass ? 0.62 : 1, ...(tint ? { tint } : {}) });
  if (glass) {
    // The reef under a glass boat, seen through the water: sand, coral heads, fish.
    heightfield(k, { size: spec.radius * 3, segs: 90, y: (x, z) => floorY(x * 0.3, z * 0.3) * 0.3 - 1, color: (x, z, _y, o) => o.setHex(0xd8c79a).multiplyScalar(0.85 + 0.15 * Math.sin(x * 0.2) * Math.cos(z * 0.17)) });
    const coral = new THREE.InstancedMesh(k.keep(new THREE.IcosahedronGeometry(1, 1)), k.mat(0xffffff, { roughness: 0.8 }), k.lite ? 60 : 160);
    const m = new THREE.Matrix4(), c = new THREE.Color(), cols = [0xff7043, 0xba68c8, 0xffd54f, 0x4dd0e1, 0xf06292];
    for (let i = 0; i < coral.count; i++) {
      const p = course.pts[Math.floor(k.rand() * course.pts.length)]!, s = 0.6 + k.rand() * 1.6;
      m.makeScale(s, s * 0.6, s).setPosition(p.x + (k.rand() - 0.5) * 30, floorY(p.x * 0.3, p.z * 0.3) * 0.3 - 1, p.z + (k.rand() - 0.5) * 30);
      coral.setMatrixAt(i, m);
      coral.setColorAt(i, c.setHex(cols[i % cols.length]!));
    }
    S.add(coral);
  }
  if (channel) {
    // Mangroves (or reeds and lilies in Anzali) lining both banks of the channel, mud showing at the roots.
    const lagoon = theme === "lagoon";
    const trees: { x: number; y: number; z: number; s: number }[] = [], reeds: typeof trees = [];
    for (let i = 0; i < course.pts.length; i += k.lite ? 3 : 2) {
      const a = course.pts[i]!, b = course.pts[(i + 1) % course.pts.length]!, n = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / n, nz = (b.x - a.x) / n;
      for (const side of [-1, 1]) {
        const d = spec.channel + 2 + k.rand() * 4;
        (lagoon ? reeds : trees).push({ x: a.x + nx * side * d, y: 0, z: a.z + nz * side * d, s: 0.8 + k.rand() * 0.6 });
        if (k.rand() < 0.6) (lagoon ? reeds : trees).push({ x: a.x + nx * side * (d + 6 + k.rand() * 12), y: 0, z: a.z + nz * side * (d + 6 + k.rand() * 12), s: 0.9 + k.rand() * 0.7 });
      }
    }
    if (lagoon) {
      makeTrees(k, "reed", reeds.flatMap((p) => [p, { ...p, x: p.x + 1.2, z: p.z + 0.7 }, { ...p, x: p.x - 0.8, z: p.z + 1.1 }]));
      const lily = new THREE.InstancedMesh(k.keep(new THREE.CircleGeometry(0.7, 10).rotateX(-Math.PI / 2)), k.mat(0x4f8f3a, { roughness: 0.6 }), k.lite ? 120 : 300);
      const m = new THREE.Matrix4();
      for (let i = 0; i < lily.count; i++) {
        const p = course.pts[Math.floor(k.rand() * course.pts.length)]!, side = k.rand() < 0.5 ? -1 : 1, d = spec.channel * (0.6 + k.rand() * 0.6);
        m.makeScale(0.7 + k.rand(), 1, 0.7 + k.rand()).setPosition(p.x + side * d * 0.7, 0.12, p.z + side * d * 0.7);
        lily.setMatrixAt(i, m);
      }
      S.add(lily);
      // Green hills of Gilan far off.
      heightfield(k, { size: 4000, segs: 60, y: (x, z) => Math.max(-3, (Math.hypot(x, z) - 900) * 0.25 * (0.6 + 0.4 * Math.sin(x * 0.004 + z * 0.003))), color: (_x, _z, y, o) => o.setHex(y < 2 ? 0x6b7f4a : 0x3f6e38) });
    } else {
      makeTrees(k, "mangrove", trees);
      heightfield(k, { size: 3600, segs: 80, y: (x, z) => Math.max(-2, (Math.hypot(x, z) - spec.radius * 1.6) * 0.05) - 0.4, color: (_x, _z, y, o) => o.setHex(y > 0 ? 0xb59e78 : 0x7a6a50), map: grainTexture(k, { base: 0.9, spread: 0.2, repeat: 80 }) });
    }
  } else if (theme === "chabahar" || theme === "qeshm") {
    // Red-brown cliffs along one side (Chabahar's «Martian» hills, Qeshm's coast).
    heightfield(k, { size: 4000, segs: 90, cz: -1500, y: (x, z) => Math.max(-4, (-z - 900) * 0.18 + 30 * Math.abs(Math.sin(x * 0.006)) + 8 * Math.sin(x * 0.03 + z * 0.02)), color: (_x, _z, y, o) => o.setHex(theme === "chabahar" ? (y < 2 ? 0xd9b27c : 0xb5653f) : y < 2 ? 0xd9c49a : 0xa08060) });
  }
  const clouds = makeClouds(k, { n: 14, height: 420, spread: 3000, size: 260 });
  const birds = makeBirds(k, { n: channel ? 10 : 6, radius: 90, height: channel ? 18 : 30, color: channel ? 0xffffff : undefined });

  // ---- the course: gate buoys, an arch over the next gate, bonus things
  const buoyGeo = k.keep(new THREE.CylinderGeometry(0.55, 0.7, 1.6, 12)), buoyCap = k.keep(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2));
  const red = k.mat(0xe53935, { roughness: 0.4 }), white = k.mat(0xfafafa, { roughness: 0.4 }), green = k.mat(0x43a047, { roughness: 0.4 });
  const gates = course.gates.map((g, i) => {
    const grp = new THREE.Group();
    for (const side of [-1, 1]) {
      const b = new THREE.Group();
      b.add(new THREE.Mesh(buoyGeo, side < 0 ? red : white));
      const cap = new THREE.Mesh(buoyCap, side < 0 ? red : white);
      cap.position.y = 0.8;
      b.add(cap);
      b.position.set(-g.tz * side * (g.w / 2), 0, g.tx * side * (g.w / 2));
      grp.add(b);
    }
    grp.position.set(g.x, 0, g.z);
    S.add(grp);
    return { grp, i };
  });
  // The arch: an inflatable half-torus over the next gate, chequered at the finish.
  const archTex = k.canvasTex(64, 16, (g, w, h) => {
    for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 8) (g.fillStyle = (x + y) % 16 ? "#111" : "#fff"), g.fillRect(x, y, 8, 8);
  });
  const archGeo = k.keep(new THREE.TorusGeometry(1, 0.09, 10, 32, Math.PI));
  const archMat = k.mat(0xff9800, { emissive: 0xff6d00, emissiveIntensity: 0.6, roughness: 0.4 }), finishMat = k.mat(0xffffff, { map: archTex, roughness: 0.5 });
  const arch = new THREE.Mesh(archGeo, archMat);
  S.add(arch);
  const ballGeo = k.keep(new THREE.SphereGeometry(0.6, 16, 12));
  const ballCols: number[] = [];
  const bp = ballGeo.attributes.position as THREE.BufferAttribute, bc = new THREE.Color();
  for (let i = 0; i < bp.count; i++) {
    const a = Math.atan2(bp.getZ(i), bp.getX(i));
    bc.setHex([0xff1744, 0xffea00, 0x2979ff, 0xffffff, 0x00e676, 0xff9100][Math.floor(((a + Math.PI) / (Math.PI * 2)) * 6) % 6]!);
    ballCols.push(bc.r, bc.g, bc.b);
  }
  ballGeo.setAttribute("color", new THREE.Float32BufferAttribute(ballCols, 3));
  const ballMat = k.mat(0xffffff, { vertexColors: true, roughness: 0.35 });
  const bonus = course.bonus.map((b, i) => {
    let o: THREE.Object3D;
    if (v === "dolphin") o = dolphinModel(k).g;
    else if (v === "mangrove") {
      // A heron on a root: white body, long neck, legs.
      const h = new THREE.Group();
      k.mesh(new THREE.SphereGeometry(0.35, 10, 8).scale(0.7, 0.7, 1.3), white, h).position.y = 1.1;
      k.mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.8, 6), white, h).position.set(0, 1.6, -0.35);
      k.mesh(new THREE.ConeGeometry(0.05, 0.4, 6).rotateX(-Math.PI / 2), k.mat(0xffb300), h).position.set(0, 1.95, -0.6);
      for (const x of [-0.08, 0.08]) k.mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), k.mat(0x333333), h).position.set(x, 0.45, 0);
      o = h;
    } else if (glass) {
      // A sea turtle on the reef under the hull.
      const tu = new THREE.Group();
      k.mesh(new THREE.SphereGeometry(0.7, 12, 8).scale(1, 0.35, 1.25), k.mat(0x6d5b3a, { roughness: 0.6 }), tu);
      for (const [x, z] of [[-0.7, -0.5], [0.7, -0.5], [-0.5, 0.6], [0.5, 0.6]]) k.mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), k.mat(0x8a7a55), tu).position.set(x!, 0, z!);
      o = tu;
    } else o = new THREE.Mesh(ballGeo, ballMat);
    o.position.set(b.x, 0, b.z);
    S.add(o);
    return { o, i, ph: k.rand() * Math.PI * 2 };
  });

  // ---- what you ride (and who's on it)
  const rig = new THREE.Group();
  S.add(rig);
  let stern = new THREE.Vector3(0, 0.2, 2), towed: THREE.Group | null = null, swing = 0;
  if (v === "jetski") {
    const j = jetski(k, theme === "chabahar" ? 0x00b0ff : 0xffc107);
    rig.add(j.g);
    stern = j.stern;
    const p = person(k, { shirt: 0x37474f, vest: 0xff3d00 });
    seat(p, 1.25);
    p.g.position.set(0, -0.08, 0.25);
    rig.add(p.g);
  } else if (v === "glass") {
    const gb = glassBoat(k);
    rig.add(gb.g);
    stern = gb.stern;
  } else if (v === "mangrove") {
    // A slim wooden boat with an outboard and a boatman at the back.
    const wood = k.mat(0x8d6e4b, { roughness: 0.9 });
    k.mesh(new THREE.BoxGeometry(1.6, 0.6, 6.5), wood, rig).position.y = 0.1;
    k.mesh(new THREE.ConeGeometry(0.8, 1.8, 4).rotateX(-Math.PI / 2).rotateZ(Math.PI / 4), wood, rig).position.set(0, 0.1, -4);
    const p = person(k, { shirt: 0xeeeeee, vest: null });
    seat(p, 0.4);
    p.g.position.set(0, -0.3, 2.4);
    rig.add(p.g);
    stern = new THREE.Vector3(0, 0.2, 3.3);
  } else {
    const sb = speedboat(k, { stripe: v === "dolphin" ? 0x00838f : 0x1565c0, len: v === "boat" ? 9 : 8 });
    rig.add(sb.g);
    stern = sb.stern;
    for (const [x, z] of [[-0.5, 0.6], [0.5, 1.6]]) {
      const p = person(k, { shirt: [0xe91e63, 0x3949ab][x! < 0 ? 0 : 1], vest: 0xff6d00 });
      seat(p, 0.5);
      p.g.position.set(x!, 0.2, z!);
      rig.add(p.g);
    }
    if (v === "banana") {
      towed = new THREE.Group();
      towed.add(bananaModel(k).g);
      [-1.4, 0, 1.4].forEach((z, i) => {
        const p = person(k, { shirt: [0xffeb3b, 0x4caf50, 0x03a9f4][i], vest: 0xff6d00 });
        seat(p, 0.9);
        p.legL.rotation.z = 0.5;
        p.legR.rotation.z = -0.5;
        p.g.position.set(0, -0.1, z);
        towed!.add(p.g);
      });
      S.add(towed);
    }
  }
  const ropeGeo = towed ? k.keep(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])) : null;
  if (ropeGeo) S.add(new THREE.Line(ropeGeo, k.keep(new THREE.LineBasicMaterial({ color: 0x222222 }))));

  const foam = makeSpray(k, { max: 480, size: 0.85, gravity: 0, drag: 0.5, opacity: 0.5 });
  const spray = makeSpray(k, { max: 320, size: 0.32, gravity: 9.8, drag: 0.25, opacity: 0.7 });

  let s = startRide(course), flash: Flash | null = null, camMode = 0, camInit = false, topSpeed = 0, roll = 0;
  const towAt = new THREE.Vector3(), want = new THREE.Vector3(), look = new THREE.Vector3(), lookAt = new THREE.Vector3(), focus = new THREE.Vector3(), tmp = new THREE.Vector3();
  const play: Play = {
    focus,
    cams: 3,
    setCam: (i) => ((camMode = i), (camInit = false)),
    tick(dt, input) {
      if (dt > 0) {
        const before = s;
        s = stepRide(s, input, dt, course, spec);
        if (s.last && s.last !== before.last) flash = { key: s.last.how, t: s.t, ...(s.last.pts ? { pts: s.last.pts } : {}) };
        topSpeed = Math.max(topSpeed, s.speed);
      }
      const t = k.time, wd = k.dt;
      const hy = water.heightAt(s.x, s.z);
      const turn = dt > 0 ? (input.ax || (input.right ? 1 : input.left ? -1 : 0)) : 0;
      roll += (-turn * Math.min(1, s.speed / spec.max) * (v === "jetski" ? 0.38 : 0.16) - roll) * ease(4, wd || 0.016);
      rig.position.set(s.x, hy + 0.05, s.z);
      rig.rotation.set(Math.min(0.12, s.speed * 0.006) + Math.sin(t * 1.9) * 0.015, s.yaw, roll + Math.sin(t * 1.4) * 0.02, "YXZ");
      // The banana swings out wide behind on its rope, more in hard turns.
      if (towed && ropeGeo) {
        swing += (turn * 1.6 - swing) * ease(1.5, wd || 0.016);
        const back = 14, hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw);
        towAt.set(s.x - hx * back + -hz * swing * 4, 0, s.z - hz * back + hx * swing * 4);
        towAt.y = water.heightAt(towAt.x, towAt.z);
        towed.position.copy(towAt);
        towed.rotation.set(0, s.yaw + swing * 0.3, -swing * 0.25, "YXZ");
        const pa = ropeGeo.attributes.position as THREE.BufferAttribute;
        tmp.copy(stern).applyEuler(rig.rotation).add(rig.position);
        pa.setXYZ(0, tmp.x, tmp.y + 0.8, tmp.z);
        pa.setXYZ(1, towAt.x + hx * 2.8, towAt.y + 0.6, towAt.z + hz * 2.8);
        pa.needsUpdate = true;
      }
      // Gates: the next one gets the arch (chequered for the finish); passed ones turn green.
      gates.forEach((g) => {
        const passed = g.i < s.next;
        g.grp.children.forEach((b, j) => ((b as THREE.Group).children.forEach((m) => ((m as THREE.Mesh).material = passed ? green : j === 0 ? red : white))));
        g.grp.position.y = water.heightAt(g.grp.position.x, g.grp.position.z) - 0.1;
        g.grp.rotation.z = Math.sin(t * 1.3 + g.i) * 0.05;
      });
      const ng = course.gates[s.next];
      arch.visible = !!ng;
      if (ng) {
        const last = s.next === course.gates.length - 1;
        arch.material = last ? finishMat : archMat;
        arch.position.set(ng.x, water.heightAt(ng.x, ng.z) - 0.3, ng.z);
        arch.rotation.set(0, Math.atan2(ng.tx, ng.tz), 0);
        arch.scale.set(ng.w / 2, ng.w / 2.6, ng.w / 2);
        archMat.emissiveIntensity = 0.5 + Math.sin(t * 5) * 0.3;
      }
      bonus.forEach((b) => {
        const got = s.got[b.i];
        b.o.visible = !got;
        if (got) return;
        const base = course.bonus[b.i]!;
        if (v === "dolphin") {
          // Up out of the water in an arc every few seconds, nose first.
          const ph = (t * 0.45 + b.ph) % (Math.PI * 2), up = Math.sin(ph);
          b.o.position.set(base.x, up > 0 ? up * 3.2 - 0.6 : -2 + up, base.z);
          b.o.rotation.set(-Math.cos(ph) * 0.9, b.ph, 0, "YXZ");
        } else if (glass) b.o.position.set(base.x + Math.sin(t * 0.2 + b.ph) * 2, -2.2, base.z + Math.cos(t * 0.2 + b.ph) * 2);
        else if (v === "mangrove") b.o.position.y = 0;
        else (b.o.position.y = water.heightAt(base.x, base.z) + 0.35), (b.o.rotation.y = t + b.ph);
      });
      // Spray: a rooster tail off a fast jet ski, white water at the bow, foam in the wake.
      if (dt > 0 && Math.abs(s.speed) > 1.5) {
        const hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw), f = Math.min(1, s.speed / spec.max);
        tmp.copy(stern).applyEuler(rig.rotation).add(rig.position);
        for (let j = 0; j < (k.lite ? 1 : 2); j++) foam.emit(tmp.x + (Math.random() - 0.5) * 1.2, hy + 0.2, tmp.z + (Math.random() - 0.5) * 1.2, -hz * (Math.random() - 0.5) * 3, 0, hx * (Math.random() - 0.5) * 3, 3);
        if (v === "jetski" && f > 0.4) for (let j = 0; j < 3; j++) spray.emit(tmp.x, hy + 0.4, tmp.z, -hx * s.speed * 0.4 + (Math.random() - 0.5), 3 + f * 6 * Math.random(), -hz * s.speed * 0.4 + (Math.random() - 0.5), 1);
        if (Math.random() < f) {
          const side = Math.random() < 0.5 ? -1 : 1;
          spray.emit(s.x + hx * 2 + -hz * side * 0.8, hy + 0.3, s.z + hz * 2 + hx * side * 0.8, -hz * side * (2 + f * 4), 1 + f * 3, hx * side * (2 + f * 4), 0.7);
        }
      }
      foam.update(wd);
      spray.update(wd);
      clouds.update(wd, cam.position.x, cam.position.z);
      birds.update(s.x, 0, s.z);
      // Cameras: chase on a lagging arm, low action cam by the hull, the rider's eyes.
      focus.copy(rig.position);
      const hx = -Math.sin(s.yaw), hz = -Math.cos(s.yaw);
      if (camMode === 0) {
        // Chase: high enough that the rooster tail stays under the rider, not in front of the lens.
        const back = v === "jetski" ? 7.5 : 11, high = v === "jetski" ? 3.4 : 4.2;
        want.set(s.x - hx * back, hy + high, s.z - hz * back);
        look.set(s.x + hx * 12, hy + 1, s.z + hz * 12);
      } else if (camMode === 1) {
        if (v === "mangrove") {
          // In a channel a side camera ends up in the trees: from the bow instead, looking up the channel.
          want.set(s.x + hx * 2.6, hy + 1.1, s.z + hz * 2.6);
          look.set(s.x + hx * 24, hy + 0.9, s.z + hz * 24);
        } else {
          // Low action camera off the side — clear of the hull, however wide it is.
          const out = v === "jetski" || v === "banana" ? 2.4 : glass ? 7 : 3.8;
          want.set(s.x - hx * 2.5 + -hz * out, hy + (glass ? 1.6 : 0.7), s.z - hz * 2.5 + hx * out);
          look.set(s.x + hx * 8, hy + 0.8, s.z + hz * 8);
        }
      } else if (glass) {
        // Through the glass floor: the eye just under the waterline, the reef going by under you.
        want.set(s.x + hx * 0.8, hy - 0.45, s.z + hz * 0.8);
        look.set(s.x + hx * 7, hy - 3.6, s.z + hz * 7);
      } else {
        want.set(s.x + hx * (v === "jetski" ? 0.2 : -0.5), hy + (v === "jetski" ? 1.7 : 2.4), s.z + hz * (v === "jetski" ? 0.2 : -0.5));
        look.set(s.x + hx * 20, hy + 1.2, s.z + hz * 20);
      }
      if (!camInit) cam.position.copy(want), lookAt.copy(look), (camInit = true);
      cam.position.lerp(want, camMode === 2 ? 1 : ease(camMode === 1 ? 8 : 3.5, wd || 0.016));
      lookAt.lerp(look, ease(7, wd || 0.016));
      cam.lookAt(lookAt);
      // A little wider when fast: the sense of speed.
      const fov = 66 + Math.min(10, Math.max(0, s.speed - spec.max * 0.5) * 0.8);
      if (Math.abs(cam.fov - fov) > 0.1) (cam.fov += (fov - cam.fov) * ease(3, wd || 0.016)), cam.updateProjectionMatrix();
      water.update(cam.position.x, cam.position.z);
    },
    target() {
      const g = course.gates[s.next];
      return g ? new THREE.Vector3(g.x, water.heightAt(g.x, g.z) + 2, g.z) : null;
    },
    sound: () => ({ wind: Math.min(1, Math.abs(s.speed) / 30), engine: v === "mangrove" ? 0.35 : 0.6, pitch: Math.min(1, Math.abs(s.speed) / spec.max), water: 0.25 + Math.min(0.6, Math.abs(s.speed) / 30) }),
    view() {
      return {
        ...BLANK,
        score: s.next,
        total: course.gates.length,
        points: s.points,
        stars: rideStars(s, course),
        t: s.t,
        timeLeft: Math.max(0, course.limit - s.t),
        speed: s.speed,
        boost: spec.boost ? s.boost : null,
        phase: "ride",
        flash,
        done: s.done,
        lines: [
          [msg("Gates"), `${fmtNum(s.next)}/${fmtNum(course.gates.length)}`],
          [v === "dolphin" ? msg("Dolphins seen") : v === "mangrove" ? msg("Herons seen") : glass ? msg("Turtles seen") : msg("Beach balls"), `${fmtNum(s.got.filter(Boolean).length)}/${fmtNum(course.bonus.length)}`],
          [msg("Time"), tr("{n} s", { n: fmtNum(Math.round(s.t)) })],
          [msg("Top speed"), tr("{n} km/h", { n: fmtNum(Math.round(topSpeed * 3.6)) })],
        ],
      };
    },
  };
  return play;
}
