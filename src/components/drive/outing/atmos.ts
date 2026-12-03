// The look shared by every 3D outing (outing/*.ts): a sky dome with the sun's glow (its colours from the theme,
// lib/outings3d.ts THEMES), sun + sky light and an environment map baked from that sky (so water and paint reflect
// it), fog, sky-reflecting water with two layers of moving ripples on a slow swell, clouds, gulls, spray, stars at
// dusk, heightfield ground and instanced trees. All procedural — no downloads — and lighter on weak phones (`lite`).
import * as THREE from "three";
import { sunDir } from "@/lib/outings3d";
import type { Kit } from "./kit";

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w; // always on the far plane
}`;
const SKY_FS = /* glsl */ `
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uFog; uniform vec3 uLow; uniform vec3 uSun; uniform vec3 uSunDir; uniform float uNight;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = mix(uHor, uZen, pow(clamp(h, 0.0, 1.0), 0.45));
  col = mix(col, uFog, smoothstep(0.12, -0.02, h)); // the haze band meets the fog
  col = mix(col, uLow, smoothstep(-0.01, -0.14, h)); // below the horizon: land's own colour (the sea covers it anyway)
  float sd = max(dot(d, uSunDir), 0.0), above = smoothstep(-0.06, 0.03, h);
  // The sun: a hard disc, a tight glow, a wide warm halo (wider and warmer low in the sky / at dusk) — not under the
  // horizon, where it showed through as a mirage.
  col += uSun * ((pow(sd, 900.0) * 18.0 + pow(sd, 48.0) * 0.6) * above + pow(sd, 6.0) * (0.18 + 0.35 * uNight) * (0.3 + 0.7 * above));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Themes on dry land (no sea to the horizon). */
const LAND = new Set(["desert", "kaluts", "alborz", "snow", "indoor"]);

function skyMaterial(k: Kit) {
  const L = k.look, d = sunDir(L);
  return k.keep(
    new THREE.ShaderMaterial({
      uniforms: {
        uZen: { value: new THREE.Color(L.zenith) },
        uHor: { value: new THREE.Color(L.horizon) },
        uFog: { value: new THREE.Color(L.fog) },
        // Under the horizon on land: the haze darkened towards the ground's colour.
        uLow: { value: LAND.has(k.pick.theme) ? new THREE.Color(L.fog).lerp(new THREE.Color(L.ground).multiplyScalar(0.5), 0.6) : new THREE.Color(L.fog) },
        uSun: { value: new THREE.Color(L.sun) },
        uSunDir: { value: new THREE.Vector3(d.x, d.y, d.z) },
        uNight: { value: L.night ? 1 : 0 },
      },
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
}

/** Sky, sun, sky light, fog and reflections for the theme. Call `follow(camera)` every frame. */
export function makeSky(k: Kit, fog: { near: number; far: number } | { density: number }) {
  const S = k.scene, L = k.look, d = sunDir(L);
  const mat = skyMaterial(k);
  const dome = new THREE.Mesh(k.keep(new THREE.SphereGeometry(1, 32, 16)), mat);
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  S.add(dome);
  S.background = new THREE.Color(L.horizon);
  S.fog = "density" in fog ? new THREE.FogExp2(L.fog, fog.density) : new THREE.Fog(L.fog, fog.near, fog.far);

  const hemi = new THREE.HemisphereLight(new THREE.Color(L.zenith).lerp(new THREE.Color(0xffffff), 0.55), new THREE.Color(L.ground).multiplyScalar(0.6), L.night ? 0.55 : 0.75);
  S.add(hemi);
  const sun = new THREE.DirectionalLight(L.sun, L.night ? 1.4 : 2.4);
  sun.position.set(d.x * 1000, d.y * 1000, d.z * 1000);
  S.add(sun, sun.target);

  // Reflections: the same sky baked into a prefiltered environment map, once.
  if (k.renderer) {
    try {
      const envScene = new THREE.Scene();
      envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), mat));
      const pm = new THREE.PMREMGenerator(k.renderer);
      const rt = pm.fromScene(envScene, 0, 0.1, 500);
      k.keep(rt);
      pm.dispose();
      (envScene.children[0] as THREE.Mesh).geometry.dispose();
      S.environment = rt.texture;
      S.environmentIntensity = L.night ? 0.6 : 0.9;
    } catch {
      /* no reflections on this device — the lights still work */
    }
  }

  let stars: THREE.Points | null = null;
  if (L.night) {
    const n = k.lite ? 500 : 1400, p = new Float32Array(n * 3), c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = k.rand() * Math.PI * 2, y = 0.08 + Math.pow(k.rand(), 0.7) * 0.92, r = Math.sqrt(1 - y * y);
      p.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
      const b = 0.35 + k.rand() * 0.65;
      c.set([b, b, b * (0.85 + k.rand() * 0.15)], i * 3);
    }
    const g = k.keep(new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    stars = new THREE.Points(g, k.keep(new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.95 })));
    stars.renderOrder = -999;
    stars.frustumCulled = false;
    S.add(stars);
  }
  return {
    sun,
    sunDir: new THREE.Vector3(d.x, d.y, d.z),
    follow(cam: THREE.PerspectiveCamera) {
      const r = cam.far * 0.9;
      dome.position.copy(cam.position);
      dome.scale.setScalar(r);
      if (stars) stars.position.copy(cam.position), stars.scale.setScalar(r * 0.98);
      // The sun's light moves with the camera so the lit side stays lit wherever you are.
      sun.target.position.copy(cam.position);
      sun.position.set(cam.position.x + d.x * 1000, cam.position.y + d.y * 1000, cam.position.z + d.z * 1000);
    },
  };
}

/** A tileable normal map of many little waves (integer frequencies: no seams). */
function waveNormals(k: Kit, seed: number, waves: number, strength: number) {
  return k.canvasTex(
    256,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      let s = seed;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      // Directions spread all round and frequencies from 3 up (integers, so it tiles; high enough that rounding
      // still leaves many directions): no stripes. Longer waves are taller.
      const W = Array.from({ length: waves }, (_, i) => {
        const f = 3 + r() * (4 + i * 0.6), a = ((i + r() * 0.8) / waves) * Math.PI * 2;
        const fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f) || 1;
        return { fx, fy, amp: 2.2 / Math.hypot(fx, fy), ph: r() * Math.PI * 2 };
      });
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          let dx = 0, dy = 0;
          for (const v of W) {
            const c = Math.cos(2 * Math.PI * (v.fx * (x / w) + v.fy * (y / h)) + v.ph) * v.amp * 2 * Math.PI;
            dx += c * v.fx;
            dy += c * v.fy;
          }
          const nx = -dx * strength, ny = -dy * strength, l = Math.hypot(nx, ny, 1);
          const o = (y * w + x) * 4;
          img.data[o] = ((nx / l) * 0.5 + 0.5) * 255;
          img.data[o + 1] = ((ny / l) * 0.5 + 0.5) * 255;
          img.data[o + 2] = ((1 / l) * 0.5 + 0.5) * 255;
          img.data[o + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    false,
  );
}

/** The swell: a few long waves (m) — boats and riders ride the same surface (`heightAt`). */
export function swell(x: number, z: number, t: number, amp: number) {
  return amp * (Math.sin(x * 0.021 + t * 0.9) * 0.55 + Math.cos(z * 0.026 + t * 0.7) * 0.45 + Math.sin((x + z) * 0.047 + t * 1.6) * 0.18);
}
function swellSlope(x: number, z: number, t: number, amp: number) {
  const dx = amp * (0.021 * Math.cos(x * 0.021 + t * 0.9) * 0.55 + 0.047 * Math.cos((x + z) * 0.047 + t * 1.6) * 0.18);
  const dz = amp * (-0.026 * Math.sin(z * 0.026 + t * 0.7) * 0.45 + 0.047 * Math.cos((x + z) * 0.047 + t * 1.6) * 0.18);
  return [dx, dz] as const;
}

/**
 * Water: a plane that follows the camera on a grid (so the swell stays put in the world), sky reflections from the
 * environment map, ripples in two layers drifting different ways (normal map + clear-coat normal map).
 */
export function makeWater(k: Kit, o: { size: number; color?: number; amp?: number; rough?: number; y?: number; opacity?: number; tint?: (x: number, z: number, out: THREE.Color) => void }) {
  const segs = k.lite ? 56 : 110, amp = o.amp ?? 0.6, y0 = o.y ?? 0;
  const geo = k.keep(new THREE.PlaneGeometry(o.size, o.size, segs, segs));
  geo.rotateX(-Math.PI / 2);
  const n1 = waveNormals(k, k.seed + 1, 16, 0.012), n2 = waveNormals(k, k.seed + 7, 12, 0.02);
  n1.repeat.set(o.size / 42, o.size / 42);
  n2.repeat.set(o.size / 17, o.size / 17);
  if (!k.lite) n1.anisotropy = n2.anisotropy = 8;
  const common = { color: o.tint ? 0xffffff : (o.color ?? k.look.water), vertexColors: !!o.tint, roughness: o.rough ?? 0.16, metalness: 0, normalMap: n1, normalScale: new THREE.Vector2(0.75, 0.75), transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1 };
  const mat = k.keep(
    k.lite
      ? new THREE.MeshStandardMaterial(common)
      : new THREE.MeshPhysicalMaterial({ ...common, clearcoat: 1, clearcoatRoughness: 0.05, clearcoatNormalMap: n2, clearcoatNormalScale: new THREE.Vector2(0.45, 0.45), ior: 1.333, specularIntensity: 1 }),
  );
  // Far off, the ripples fade to the smooth swell: a calm mirror of the sky at the horizon instead of a glittering
  // moire (as a real sea looks from a height). (The clear coat exists only on the full material: the lite one has no
  // `clearcoatNormal`, and touching it there failed the shader — no water at all on phones in the lite tier.)
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  float sqFar = smoothstep(90.0, 700.0, length(vViewPosition));\n  normal = normalize(mix(normal, nonPerturbedNormal, sqFar));")
      .replace("#include <clearcoat_normal_fragment_maps>", "#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\n  clearcoatNormal = normalize(mix(clearcoatNormal, nonPerturbedNormal, sqFar));\n#endif");
  };
  mat.customProgramCacheKey = () => "sq-water-far";
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = y0;
  mesh.frustumCulled = false;
  k.scene.add(mesh);
  const pos = geo.attributes.position as THREE.BufferAttribute, nor = geo.attributes.normal as THREE.BufferAttribute;
  const base = Float32Array.from(pos.array as Float32Array);
  const cell = o.size / segs;
  // Shallows and deep water: vertex colours from the world position, worked out again when the plane moves.
  const cols = o.tint ? new Float32Array(pos.count * 3) : null;
  if (cols) geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  let tx = NaN, tz = NaN;
  const tc = new THREE.Color();
  return {
    mesh,
    heightAt: (x: number, z: number) => y0 + swell(x, z, k.time, amp),
    /** Recentre under (cx, cz) and move the swell; ripples drift. */
    update(cx: number, cz: number) {
      const t = k.time;
      mesh.position.x = Math.round(cx / cell) * cell;
      mesh.position.z = Math.round(cz / cell) * cell;
      const arr = pos.array as Float32Array, na = nor.array as Float32Array, ox = mesh.position.x, oz = mesh.position.z;
      if (cols && o.tint && (ox !== tx || oz !== tz)) {
        (tx = ox), (tz = oz);
        for (let i = 0; i < pos.count; i++) {
          o.tint(base[i * 3]! + ox, base[i * 3 + 2]! + oz, tc);
          cols.set([tc.r, tc.g, tc.b], i * 3);
        }
        geo.attributes.color!.needsUpdate = true;
      }
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3]! + ox, z = base[i * 3 + 2]! + oz;
        arr[i * 3 + 1] = swell(x, z, t, amp);
        const [dx, dz] = swellSlope(x, z, t, amp), l = Math.hypot(dx, 1, dz);
        na[i * 3] = -dx / l;
        na[i * 3 + 1] = 1 / l;
        na[i * 3 + 2] = -dz / l;
      }
      pos.needsUpdate = true;
      nor.needsUpdate = true;
      // The texture moves with the world, not with the recentred plane.
      n1.offset.set((ox / o.size) * n1.repeat.x + t * 0.012, (-oz / o.size) * n1.repeat.y + t * 0.007);
      n2.offset.set((ox / o.size) * n2.repeat.x - t * 0.02, (-oz / o.size) * n2.repeat.y + t * 0.016);
    },
  };
}

/** A soft round dot (spray, bubbles, dust). */
export function dotTexture(k: Kit) {
  return k.canvasTex(
    32,
    32,
    (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      gr.addColorStop(0, "rgba(255,255,255,1)");
      gr.addColorStop(0.45, "rgba(255,255,255,0.7)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, w, w);
    },
    true,
  );
}

/** Clouds: soft billboard puffs drifting with the wind round a centre you give each frame. */
export function makeClouds(k: Kit, o: { n: number; height: number; spread: number; size: number; opacity?: number }) {
  const tex = k.canvasTex(
    256,
    128,
    (g, w, h) => {
      let s = k.seed + 99;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 22; i++) {
        const x = w * (0.18 + r() * 0.64), y = h * (0.42 + r() * 0.3), rad = h * (0.16 + r() * 0.3);
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, "rgba(255,255,255,0.55)");
        gr.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
    },
    true,
  );
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  const tint = new THREE.Color(k.look.sun).lerp(new THREE.Color(0xffffff), 0.6).multiplyScalar(k.look.night ? 0.9 : 1.25);
  const mat = k.keep(new THREE.SpriteMaterial({ map: tex, color: tint, transparent: true, depthWrite: false, fog: false, opacity: o.opacity ?? 0.9 }));
  const n = k.lite ? Math.ceil(o.n / 2) : o.n;
  const puffs = Array.from({ length: n }, () => {
    const sp = new THREE.Sprite(mat);
    const w = o.size * (1 + k.rand() * 1.6);
    sp.scale.set(w, w * 0.45, 1);
    sp.position.set((k.rand() - 0.5) * o.spread, o.height * (0.85 + k.rand() * 0.3), (k.rand() - 0.5) * o.spread);
    k.scene.add(sp);
    return sp;
  });
  return {
    update(dt: number, cx: number, cz: number) {
      const half = o.spread / 2;
      for (const p of puffs) {
        p.position.x += dt * 4;
        if (p.position.x - cx > half) p.position.x -= o.spread;
        if (p.position.x - cx < -half) p.position.x += o.spread;
        if (p.position.z - cz > half) p.position.z -= o.spread;
        if (p.position.z - cz < -half) p.position.z += o.spread;
      }
    },
  };
}

/** Gulls (or an eagle): a body and two flapping wings each, circling round a point. */
export function makeBirds(k: Kit, o: { n: number; radius: number; height: number; size?: number; color?: number; glide?: boolean }) {
  const size = o.size ?? 1;
  const wingGeo = k.keep(new THREE.BufferGeometry());
  wingGeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, 1.1, 0.05, 0.05], 3));
  wingGeo.computeVertexNormals();
  const bodyGeo = k.keep(new THREE.CapsuleGeometry(0.11, 0.55, 2, 6).rotateX(Math.PI / 2));
  const mat = k.mat(o.color ?? 0xf4f4f2, { side: THREE.DoubleSide, roughness: 0.9 });
  const tips = k.mat(0x3a3a3a, { side: THREE.DoubleSide });
  const birds = Array.from({ length: k.lite ? Math.ceil(o.n / 2) : o.n }, (_, i) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(bodyGeo, mat));
    const L = new THREE.Mesh(wingGeo, i % 3 ? mat : tips), R = new THREE.Mesh(wingGeo, i % 3 ? mat : tips);
    R.scale.x = -1;
    g.add(L, R);
    g.scale.setScalar(size * (0.8 + k.rand() * 0.4));
    k.scene.add(g);
    return { g, L, R, ph: k.rand() * Math.PI * 2, r: o.radius * (0.5 + k.rand() * 0.7), h: o.height * (0.8 + k.rand() * 0.4), w: (0.08 + k.rand() * 0.06) * (k.rand() < 0.5 ? 1 : -1) };
  });
  return {
    update(cx: number, cy: number, cz: number) {
      const t = k.time;
      for (const b of birds) {
        const a = b.ph + t * b.w;
        b.g.position.set(cx + Math.cos(a) * b.r, cy + b.h + Math.sin(t * 0.7 + b.ph) * 3, cz + Math.sin(a) * b.r);
        b.g.rotation.set(0, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -1 : 1) * 0.25);
        const flap = o.glide ? Math.sin(t * 1.2 + b.ph) * 0.12 : Math.sin(t * 7 + b.ph) * 0.55;
        b.L.rotation.z = flap;
        b.R.rotation.z = -flap;
      }
    },
  };
}

/** A pool of droplets (spray off a hull, sand thrown by tyres, snow): emit, then they fly, fall and fade. */
export function makeSpray(k: Kit, o: { max: number; size: number; color?: number; gravity?: number; drag?: number; opacity?: number }) {
  const n = k.lite ? Math.ceil(o.max / 2) : o.max;
  const pos = new Float32Array(n * 3).fill(-9999), col = new Float32Array(n * 4), vel = new Float32Array(n * 3), life = new Float32Array(n), max = new Float32Array(n);
  const geo = k.keep(new THREE.BufferGeometry());
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  const c = new THREE.Color(o.color ?? 0xffffff);
  const pts = new THREE.Points(geo, k.keep(new THREE.PointsMaterial({ size: o.size, map: dotTexture(k), vertexColors: true, transparent: true, depthWrite: false, opacity: o.opacity ?? 0.85 })));
  pts.frustumCulled = false;
  k.scene.add(pts);
  let next = 0;
  const g = o.gravity ?? 9.8, drag = o.drag ?? 0.6;
  return {
    emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, t = 0.9) {
      const i = next;
      next = (next + 1) % n;
      pos.set([x, y, z], i * 3);
      vel.set([vx, vy, vz], i * 3);
      life[i] = max[i] = t;
    },
    update(dt: number) {
      for (let i = 0; i < n; i++) {
        if (life[i]! <= 0) {
          col[i * 4 + 3] = 0;
          continue;
        }
        life[i]! -= dt;
        vel[i * 3 + 1]! -= g * dt;
        const d = 1 - drag * dt;
        vel[i * 3]! *= d;
        vel[i * 3 + 2]! *= d;
        pos[i * 3]! += vel[i * 3]! * dt;
        pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt;
        pos[i * 3 + 2]! += vel[i * 3 + 2]! * dt;
        const a = Math.max(0, life[i]! / max[i]!);
        col.set([c.r, c.g, c.b, a * a], i * 4);
      }
      geo.attributes.position!.needsUpdate = true;
      geo.attributes.color!.needsUpdate = true;
    },
  };
}

/** Ground from a height function, coloured per vertex; `cx/cz` is its middle. */
export function heightfield(k: Kit, o: { size: number; segs: number; cx?: number; cz?: number; y: (x: number, z: number) => number; color: (x: number, z: number, y: number, out: THREE.Color) => void; rough?: number; map?: THREE.Texture }) {
  const segs = k.lite ? Math.round(o.segs * 0.6) : o.segs;
  const geo = new THREE.PlaneGeometry(o.size, o.size, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 3), c = new THREE.Color();
  const cx = o.cx ?? 0, cz = o.cz ?? 0;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + cx, z = p.getZ(i) + cz, y = o.y(x, z);
    p.setXYZ(i, x, y, z);
    o.color(x, z, y, c);
    cols.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const m = k.mesh(geo, k.mat(0xffffff, { vertexColors: true, roughness: o.rough ?? 0.95, ...(o.map ? { map: o.map } : {}) }));
  return m;
}

/** A grainy tileable texture (sand, snow, rock, grass) to multiply the vertex colours by. */
export function grainTexture(k: Kit, o: { base: number; spread: number; repeat: number; streaks?: boolean }) {
  return k.canvasTex(
    128,
    128,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      let s = k.seed + 5;
      const r = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const st = o.streaks ? Math.sin((x / w) * Math.PI * 2 * 6 + Math.sin((y / h) * Math.PI * 2 * 2) * 1.5) * 0.06 : 0;
          const v = Math.max(0, Math.min(255, (o.base + (r() - 0.5) * o.spread + st) * 255));
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
    },
    true,
    o.repeat,
  );
}

export type TreeKind = "palm" | "pine" | "round" | "mangrove" | "reed";
/** Instanced trees of a kind at these spots (y = ground), `s` scales each. */
export function makeTrees(k: Kit, kind: TreeKind, at: { x: number; y: number; z: number; s: number }[]) {
  if (!at.length) return;
  const trunkCol = kind === "mangrove" ? 0x5b4a3a : kind === "reed" ? 0x9a9a5a : 0x7a5a3a;
  const crownCol = kind === "palm" ? 0x3f8a3a : kind === "pine" ? 0x2f5a35 : kind === "mangrove" ? 0x3c6e36 : kind === "reed" ? 0xa8a868 : 0x4a7f3a;
  const trunkGeo =
    kind === "reed" ? new THREE.CylinderGeometry(0.03, 0.05, 2.2, 3).translate(0, 1.1, 0)
    : kind === "mangrove" ? new THREE.ConeGeometry(1.2, 1.6, 5, 1, true).translate(0, 0.8, 0) // the stilt roots
    : new THREE.CylinderGeometry(kind === "palm" ? 0.22 : 0.3, kind === "palm" ? 0.35 : 0.45, kind === "palm" ? 9 : 4, 6).translate(0, kind === "palm" ? 4.5 : 2, 0);
  const crownGeo =
    kind === "palm" ? new THREE.ConeGeometry(3.6, 2.2, 8, 1, true).rotateX(Math.PI).translate(0, 9.4, 0)
    : kind === "pine" ? new THREE.ConeGeometry(2.4, 8, 7).translate(0, 7.5, 0)
    : kind === "mangrove" ? new THREE.SphereGeometry(2.2, 8, 6).scale(1.3, 0.75, 1.3).translate(0, 2.6, 0)
    : kind === "reed" ? new THREE.ConeGeometry(0.12, 0.5, 4).translate(0, 2.3, 0)
    : new THREE.IcosahedronGeometry(2.6, 1).translate(0, 5.2, 0);
  const tm = new THREE.InstancedMesh(k.keep(trunkGeo), k.mat(trunkCol, { side: kind === "mangrove" ? THREE.DoubleSide : THREE.FrontSide }), at.length);
  const cm = new THREE.InstancedMesh(k.keep(crownGeo), k.mat(crownCol, { side: kind === "palm" ? THREE.DoubleSide : THREE.FrontSide, flatShading: kind !== "palm" }), at.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  at.forEach((p, i) => {
    q.setFromEuler(e.set((k.rand() - 0.5) * (kind === "palm" ? 0.25 : 0.08), k.rand() * Math.PI * 2, (k.rand() - 0.5) * (kind === "palm" ? 0.25 : 0.08)));
    m.compose(v.set(p.x, p.y, p.z), q, s.set(p.s, p.s, p.s));
    tm.setMatrixAt(i, m);
    cm.setMatrixAt(i, m);
    cm.setColorAt(i, c.setHex(crownCol).multiplyScalar(0.8 + k.rand() * 0.4));
  });
  k.scene.add(tm, cm);
}
