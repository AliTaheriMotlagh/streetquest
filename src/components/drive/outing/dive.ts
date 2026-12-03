// Diving (rules: lib/seaFun.ts): Kish's clear blue reef or Qeshm's greener water. A sandy floor in dunes with
// sunlight caustics dancing on it (a shader patch on the floor's material), coral (brain, branches, fans), swaying
// seaweed, schools of fish that shy away from you, a manta ray gliding over, sun shafts, marine snow drifting past,
// the surface shimmering above, pearls in open shells. The sea-scooter variant pulls you along faster.
import * as THREE from "three";
import { fmtNum, msg, t as tr } from "@/lib/i18n";
import { AIR, divePearls, floorY, REEF, schoolAt, seaStars, startDive, stepDive } from "@/lib/seaFun";
import { dotTexture } from "./atmos";
import { BLANK, ease, type Flash, type Kit, type Play } from "./kit";
import { person } from "./models";

export function dive(k: Kit): Play {
  const S = k.scene, cam = k.camera, lite = k.lite, r = k.rand, scooter = k.pick.variant === "scooter";
  cam.near = 0.1;
  cam.far = 400;
  cam.fov = 64;
  const qeshm = k.pick.theme === "qeshm";
  const waterCol = new THREE.Color(qeshm ? 0x0f5f6a : 0x0b5f86);
  S.background = waterCol;
  S.fog = new THREE.FogExp2(qeshm ? 0x16707a : 0x0d6a90, qeshm ? 0.055 : 0.04);
  S.add(new THREE.HemisphereLight(0xaef0ff, 0x0b3044, 1.5));
  const sun = new THREE.DirectionalLight(0xd8f6ff, 1.5);
  sun.position.set(20, 60, 10);
  S.add(sun);

  // ---- the floor: dunes from floorY, sand with darker patches, caustics moving over it
  const n = lite ? 70 : 120;
  const floorGeo = new THREE.PlaneGeometry(REEF.half * 2.6, REEF.half * 2.6, n, n);
  floorGeo.rotateX(-Math.PI / 2);
  const fp = floorGeo.attributes.position as THREE.BufferAttribute, fc: number[] = [];
  const sandA = new THREE.Color(qeshm ? 0xc9b98a : 0xdccb9c), sandB = new THREE.Color(0x9c8f6c), c = new THREE.Color();
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    fp.setY(i, floorY(x, z));
    c.copy(sandA).lerp(sandB, 0.5 + 0.5 * Math.sin(x * 0.31) * Math.cos(z * 0.27));
    fc.push(c.r, c.g, c.b);
  }
  floorGeo.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3));
  floorGeo.computeVertexNormals();
  const floorMat = k.mat(0xffffff, { vertexColors: true, roughness: 1 });
  const caus = { value: 0 };
  floorMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCausT = caus;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vCausW;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvCausW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uCausT;\nvarying vec3 vCausW;\nfloat causL(vec2 p, float t){ vec2 q = p + vec2(sin(p.y * 0.7 + t), cos(p.x * 0.6 - t * 0.8)); return pow(abs(sin(q.x * 1.3) * sin(q.y * 1.1)), 4.0); }")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat cz = causL(vCausW.xz * 0.9, uCausT * 0.9) + causL(vCausW.xz * 1.7 + 3.1, -uCausT * 1.2) * 0.6;\ntotalEmissiveRadiance += vec3(0.55, 0.8, 0.85) * cz * smoothstep(-22.0, -5.0, vCausW.y) * 0.55;");
  };
  k.mesh(floorGeo, floorMat);

  // ---- the surface from below, sun shafts, marine snow
  const surf = k.mesh(new THREE.PlaneGeometry(400, 400), k.keep(new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })));
  surf.rotation.x = Math.PI / 2;
  const rayMat = k.keep(new THREE.MeshBasicMaterial({ color: 0xcff6ff, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  const rays = Array.from({ length: lite ? 6 : 14 }, () => {
    const m = k.mesh(new THREE.CylinderGeometry(1.2 + r() * 2.2, 0.3, 28, 8, 1, true), rayMat);
    m.position.set((r() - 0.5) * 70, -13, (r() - 0.5) * 70);
    m.rotation.z = 0.25;
    return m;
  });
  const snowN = lite ? 250 : 700, snowPos = new Float32Array(snowN * 3);
  for (let i = 0; i < snowN; i++) snowPos.set([(r() - 0.5) * 30, -r() * 18, (r() - 0.5) * 30], i * 3);
  const snowGeo = k.keep(new THREE.BufferGeometry());
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, k.keep(new THREE.PointsMaterial({ color: 0xdff6ff, size: 0.06, map: dotTexture(k), transparent: true, opacity: 0.55, depthWrite: false })));
  snow.frustumCulled = false;
  S.add(snow);

  // ---- coral, seaweed, fish, a manta
  const coralCols = [0xff6f61, 0xff9e80, 0xba68c8, 0xffd54f, 0x4dd0e1, 0xf06292, 0x81c784].map((h) => new THREE.Color(h));
  const q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  const place = (geo: THREE.BufferGeometry, count: number, size: (m: THREE.Matrix4, x: number, y: number, z: number) => void) => {
    const im = new THREE.InstancedMesh(k.keep(geo), k.mat(0xffffff, { roughness: 0.85 }), count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const a = r() * Math.PI * 2, d = 6 + Math.sqrt(r()) * (REEF.half - 4);
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      size(m, x, floorY(x, z), z);
      im.setMatrixAt(i, m);
      im.setColorAt(i, coralCols[Math.floor(r() * coralCols.length)]!);
    }
    S.add(im);
  };
  place(new THREE.IcosahedronGeometry(1, 2), lite ? 40 : 100, (m, x, y, z) => {
    const s = 0.5 + r() * 1.4;
    m.compose(at.set(x, y + s * 0.2, z), q.identity(), sc.set(s, s * 0.6, s));
  });
  place(new THREE.ConeGeometry(0.18, 1.6, 5), lite ? 120 : 320, (m, x, y, z) => {
    const s = 0.6 + r() * 1.3;
    m.compose(at.set(x + (r() - 0.5), y + s * 0.7, z + (r() - 0.5)), q.setFromEuler(e.set((r() - 0.5) * 0.9, 0, (r() - 0.5) * 0.9)), sc.set(s, s, s));
  });
  const fanGeo = new THREE.CircleGeometry(1, 14, 0, Math.PI);
  fanGeo.computeVertexNormals();
  place(fanGeo, lite ? 20 : 60, (m, x, y, z) => {
    const s = 0.8 + r() * 1.2;
    m.compose(at.set(x, y, z), q.setFromEuler(e.set(0, r() * Math.PI, 0)), sc.set(s, s * 1.3, s));
  });
  const weedN = lite ? 60 : 160;
  const weed = new THREE.InstancedMesh(k.keep(new THREE.BoxGeometry(0.12, 2.4, 0.03).translate(0, 1.2, 0)), k.mat(0x3f8f4f, { roughness: 1 }), weedN);
  const weedAt = Array.from({ length: weedN }, () => {
    const a = r() * Math.PI * 2, d = 4 + r() * (REEF.half - 2);
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    return { x, y: floorY(x, z), z, s: 0.7 + r() * 1.2, ph: r() * 6, yaw: r() * Math.PI };
  });
  S.add(weed);
  const fishGeo = k.keep(new THREE.ConeGeometry(0.16, 0.55, 4).rotateX(-Math.PI / 2).scale(0.55, 1, 1));
  const fishCols = [0xffb300, 0x29b6f6, 0xffee58, 0xff7043, 0xe0e0e0, 0x7e57c2];
  const schools = fishCols.slice(0, lite ? 4 : 6).map((col, i) => {
    const count = lite ? 14 : 26 + (i % 3) * 8;
    const im = new THREE.InstancedMesh(fishGeo, k.mat(col, { roughness: 0.4, metalness: 0.25 }), count);
    S.add(im);
    return { im, i, offs: Array.from({ length: count }, () => ({ x: (r() - 0.5) * 4, y: (r() - 0.5) * 1.6, z: (r() - 0.5) * 4, ph: r() * 6 })) };
  });
  const manta = new THREE.Group();
  const mantaGeo = new THREE.BufferGeometry();
  mantaGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -1.6, -2.4, 0, 0.3, 0, 0.15, 0.6, 0, 0, -1.6, 0, 0.15, 0.6, 2.4, 0, 0.3, 0, 0.15, 0.6, -2.4, 0, 0.3, 0, -0.05, 2.6, 0, 0.15, 0.6, 0, -0.05, 2.6, 2.4, 0, 0.3], 3));
  mantaGeo.computeVertexNormals();
  k.mesh(mantaGeo, k.mat(0x37474f, { side: THREE.DoubleSide, roughness: 0.6 }), manta).scale.setScalar(1.6);
  S.add(manta);

  // ---- pearls in open shells
  const pearls = divePearls(k.seed);
  const shellMat = k.mat(0xf3e5d8, { roughness: 0.5 }), pearlMat = k.mat(0xffffff, { emissive: 0xbfefff, emissiveIntensity: 1, roughness: 0.12, metalness: 0.3 });
  const shellGeo = k.keep(new THREE.SphereGeometry(0.45, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1));
  const pearlGeo = k.keep(new THREE.SphereGeometry(0.16, 14, 10));
  const pearlMeshes = pearls.map((p) => {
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
    return { g, pearl, hi };
  });

  // ---- the diver: a person lying forward, mask, yellow tank, fins (and the scooter in front)
  const diver = new THREE.Group();
  S.add(diver);
  const body = person(k, { shirt: 0x1c2733, pants: 0x1c2733, skin: 0x1c2733, vest: 0x263238, helmet: 0x111111 });
  body.g.rotation.x = -Math.PI / 2;
  body.g.position.z = 0.9;
  diver.add(body.g);
  const tank = k.mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.8, 12), k.mat(0xffc400, { metalness: 0.5, roughness: 0.3 }), diver);
  tank.rotation.x = Math.PI / 2;
  tank.position.set(0, 0.25, -0.1);
  const mask = k.mesh(new THREE.BoxGeometry(0.2, 0.08, 0.06), k.mat(0x80deea, { roughness: 0.05, metalness: 0.5, emissive: 0x0e3a40 }), body.head);
  mask.position.set(0, 0.05, -0.12);
  const finGeo = k.keep(new THREE.BoxGeometry(0.2, 0.03, 0.5).translate(0, 0, 0.25)), finMat = k.mat(scooter ? 0xff7043 : 0x00acc1);
  const fins = [body.legL, body.legR].map((leg) => {
    const f = new THREE.Mesh(finGeo, finMat);
    f.position.set(0, -0.85, 0);
    f.rotation.x = Math.PI / 2;
    leg.add(f);
    return f;
  });
  if (scooter) {
    body.armL.rotation.x = body.armR.rotation.x = Math.PI; // hands forward on the scooter
    const sc0 = k.mesh(new THREE.CapsuleGeometry(0.22, 0.6, 4, 12).rotateX(Math.PI / 2), k.mat(0xffd600, { roughness: 0.35, metalness: 0.2 }), diver);
    sc0.position.set(0, 0, -1.7);
  } else body.armL.rotation.x = body.armR.rotation.x = 0;

  // ---- bubbles from the regulator
  const bubN = lite ? 30 : 80, bubPos = new Float32Array(bubN * 3).fill(-999), bubLife = new Float32Array(bubN);
  const bubGeo = k.keep(new THREE.BufferGeometry());
  bubGeo.setAttribute("position", new THREE.BufferAttribute(bubPos, 3));
  const bubbles = new THREE.Points(bubGeo, k.keep(new THREE.PointsMaterial({ color: 0xe8fbff, size: 0.13, map: dotTexture(k), transparent: true, depthWrite: false })));
  bubbles.frustumCulled = false;
  S.add(bubbles);
  let bubNext = 0;

  let s = startDive(pearls), flash: Flash | null = null, camMode = 0, camInit = false, deepest = 0;
  const m4 = new THREE.Matrix4(), want = new THREE.Vector3(), look = new THREE.Vector3(), focus = new THREE.Vector3(), lookAt = new THREE.Vector3();
  const play: Play = {
    focus,
    introPitch: 0.04, // level, under the surface: rising would show the reef through the haze from above
    cams: 2,
    setCam: (i) => ((camMode = i), (camInit = false)),
    tick(dt, input, aspect) {
      if (dt > 0) {
        const before = s;
        s = stepDive(s, scooter ? { ...input, act: true } : input, dt, pearls);
        if (s.score > before.score) flash = { key: "pearl", t: s.t, pts: 100 };
        deepest = Math.max(deepest, -s.y);
      }
      const tt = k.time, wd = k.dt;
      caus.value = tt;
      diver.position.set(s.x, s.y + Math.sin(tt * 1.3) * 0.05, s.z);
      const pitch = input.rise ? 0.35 : input.sink ? -0.35 : 0;
      diver.rotation.set(-pitch, s.yaw, Math.sin(tt * 0.8) * 0.05, "YXZ");
      const moving = input.up || input.down || Math.abs(input.ay) > 0.1;
      const kick = (moving ? 7 : 2.2) * tt;
      body.legL.rotation.x = Math.sin(kick) * 0.3;
      body.legR.rotation.x = Math.sin(kick + Math.PI) * 0.3;
      fins.forEach((f, i) => (f.rotation.x = Math.PI / 2 + Math.sin(kick + i * Math.PI) * 0.4));
      pearlMeshes.forEach((p, i) => {
        p.pearl.visible = !s.taken[i];
        p.pearl.scale.setScalar(1 + Math.sin(tt * 3 + i) * 0.15);
        p.hi.rotation.x = -1.1 + Math.sin(tt * 0.9 + i) * 0.1;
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
        const ax = c0.x - s.x, az = c0.z - s.z, near = Math.max(0, 1 - Math.hypot(ax, az) / 5);
        sc0.offs.forEach((o, j) => {
          const wig = Math.sin(tt * 2 + o.ph) * 0.3;
          m4.compose(at.set(c0.x + o.x + ax * near * 0.6 + wig, c0.y + o.y, c0.z + o.z + az * near * 0.6), q.setFromEuler(e.set(0, heading + wig * 0.6, 0)), sc.set(1, 1, 1));
          sc0.im.setMatrixAt(j, m4);
        });
        sc0.im.instanceMatrix.needsUpdate = true;
      }
      const ma = tt * 0.05;
      manta.position.set(Math.cos(ma) * 38, -6 + Math.sin(tt * 0.3) * 1.2, Math.sin(ma) * 30);
      manta.rotation.set(0, -ma, 0);
      (manta.children[0] as THREE.Mesh).scale.set(1.6, 1.6 + Math.sin(tt * 1.6) * 0.25, 1.6);
      // Marine snow drifts slowly round the camera.
      for (let i = 0; i < snowN; i++) {
        snowPos[i * 3 + 1]! -= wd * 0.08;
        snowPos[i * 3]! += Math.sin(tt * 0.3 + i) * wd * 0.05;
        const dx = snowPos[i * 3]! - cam.position.x, dz = snowPos[i * 3 + 2]! - cam.position.z;
        if (Math.abs(dx) > 15) snowPos[i * 3] = cam.position.x - Math.sign(dx) * 15;
        if (Math.abs(dz) > 15) snowPos[i * 3 + 2] = cam.position.z - Math.sign(dz) * 15;
        if (snowPos[i * 3 + 1]! < floorY(snowPos[i * 3]!, snowPos[i * 3 + 2]!)) snowPos[i * 3 + 1] = -0.5;
      }
      snowGeo.attributes.position!.needsUpdate = true;
      bubNext -= wd;
      if (bubNext <= 0 && s.y < -0.6) {
        bubNext = 0.12;
        const j = Math.floor(Math.random() * bubN);
        bubPos.set([s.x - Math.sin(s.yaw) * 0.9, s.y + 0.15, s.z - Math.cos(s.yaw) * 0.9], j * 3);
        bubLife[j] = 1;
      }
      for (let j = 0; j < bubN; j++) {
        if (bubLife[j]! <= 0) {
          bubPos[j * 3 + 1] = -999;
          continue;
        }
        bubPos[j * 3 + 1]! += wd * 1.2;
        bubPos[j * 3]! += Math.sin(tt * 4 + j) * wd * 0.1;
        if (bubPos[j * 3 + 1]! > -0.1) bubLife[j] = 0;
      }
      bubGeo.attributes.position!.needsUpdate = true;
      // Cameras: behind and above the diver (never in the sand or out of the water), or the diver's mask.
      focus.copy(diver.position);
      if (camMode === 0) {
        const back = aspect < 1 ? 5.4 : 3.8;
        want.set(s.x + Math.sin(s.yaw) * back, s.y + 1.1 + (back - 3.8) * 0.3, s.z + Math.cos(s.yaw) * back);
        want.y = Math.min(-0.15, Math.max(floorY(want.x, want.z) + 0.4, want.y));
        look.set(s.x - Math.sin(s.yaw) * 3, s.y + 0.2, s.z - Math.cos(s.yaw) * 3);
      } else {
        want.set(s.x - Math.sin(s.yaw) * 1.1, s.y + 0.15, s.z - Math.cos(s.yaw) * 1.1);
        look.set(s.x - Math.sin(s.yaw) * 6, s.y - 0.6 + pitch * 3, s.z - Math.cos(s.yaw) * 6);
      }
      if (!camInit) cam.position.copy(want), lookAt.copy(look), (camInit = true);
      cam.position.lerp(want, camMode === 1 ? 1 : ease(4, wd || 0.016));
      lookAt.lerp(look, ease(6, wd || 0.016));
      cam.lookAt(lookAt);
    },
    target() {
      let best = -1, bd = Infinity;
      pearls.forEach((p, i) => {
        const d = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
        if (!s.taken[i] && d < bd) (bd = d), (best = i);
      });
      return best >= 0 ? new THREE.Vector3(pearls[best]!.x, pearls[best]!.y, pearls[best]!.z) : null;
    },
    sound: () => ({ wind: 0, engine: scooter ? 0.3 : 0, pitch: 0.8, water: 0.55 }),
    view() {
      return {
        ...BLANK,
        score: s.score,
        total: pearls.length,
        points: s.score * 100 + Math.round(s.done === "all" ? s.air * 5 : 0),
        stars: seaStars(s.score, pearls.length),
        t: s.t,
        depth: Math.max(0, -s.y),
        air: (s.air / AIR.max) * 100,
        phase: "dive",
        flash,
        done: s.done,
        lines: [
          [msg("Pearls"), `${fmtNum(s.score)}/${fmtNum(pearls.length)}`],
          [msg("Deepest"), tr("{n} m", { n: fmtNum(Math.round(deepest)) })],
          [msg("Time"), tr("{n} s", { n: fmtNum(Math.round(s.t)) })],
        ],
      };
    },
  };
  return play;
}
