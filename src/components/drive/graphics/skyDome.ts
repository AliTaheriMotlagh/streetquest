"use client";
// The realistic city's sky on the GPU. The colours are the physical model's (lib/skyModel.ts,
// lib/skyLight.ts), read from a small table; over it, clouds with real volume: a ray is
// marched through a layer of 3D noise a kilometre up, lit by the sun through the cloud
// itself and by the sky around it, so they have bright tops, grey bellies and a silver edge
// towards the sun. That is far too much work for a phone every frame — so it isn't done every
// frame: the whole sky's clouds are painted into a map a sliver at a time (`frames` slivers),
// and the dome cross-fades from the last finished map to the next one, which also makes them
// drift and boil smoothly. The sun's disc, a moon with the real phase and terrain, and stars
// that twinkle are drawn at full sharpness on top. The same dome, without the disc, is what
// glass, paint and water reflect and what lights the shade (the environment map).
import * as THREE from "three";
import type { CloudSpec } from "./quality";
import { prng } from "./surfaces";

export const SKY_W = 64, SKY_H = 40;

const QUAD_VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** The sky table at a direction (lib/skyModel.ts rowSine: rows crowd towards the horizon). */
const SKY_AT = /* glsl */ `
uniform sampler2D tSky; uniform vec2 uSunAz;
vec3 skyAt(vec3 d) {
  float v = sqrt(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963);
  vec2 h = d.xz / max(length(d.xz), 1e-4);
  float u = acos(clamp(dot(h, uSunAz), -1.0, 1.0)) / 3.14159265;
  return texture2D(tSky, vec2((u * ${(SKY_W - 1).toFixed(1)} + 0.5) / ${SKY_W.toFixed(1)}, (v * ${(SKY_H - 1).toFixed(1)} + 0.5) / ${SKY_H.toFixed(1)})).rgb;
}`;

/**
 * Where clouds gather, 0…1, at a place on the ground (m): shared by the clouds themselves and
 * by their shadows on the city (graphics/cityLight.ts), so the shade falls where the cloud is.
 */
export const CLOUD_COVER = /* glsl */ `
float cloudGather(sampler2D n, vec2 p, float cover) {
  // Wandering edges, and neither layer square to the map: the noise's own grid never shows as a straight side.
  p += (texture2D(n, p.yx / 4100.0).rg - 0.5) * 1100.0;
  float a = texture2D(n, vec2(p.x * 0.848 + p.y * 0.53, p.y * 0.848 - p.x * 0.53) / 16800.0).r * 0.6 + texture2D(n, vec2(p.x * 0.616 - p.y * 0.788, p.x * 0.788 + p.y * 0.616) / 5200.0 + 0.37).g * 0.4;
  a = clamp((a - 0.5) * 2.4 + 0.5, 0.0, 1.0);
  float e = 1.02 - cover * 0.88;
  return smoothstep(e - 0.17, e + 0.19, a);
}`;

/** How high the cloud layer starts (m). */
export const CLOUD_BASE = 1250;

// Tileable gradient and cell noise, for the two 3D textures the clouds are carved from.
const NOISE3 = /* glsl */ `
vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float worley(vec3 p, float f) {
  p *= f; vec3 i = floor(p), w = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 o = vec3(float(x), float(y), float(z)), q = o + h33(mod(i + o, f) + 1.7) - w;
    d = min(d, dot(q, q));
  }
  return 1.0 - sqrt(d);
}
float grad(vec3 i, vec3 w, vec3 o, float f) { vec3 g = h33(mod(i + o, f) + 7.3) * 2.0 - 1.0; return dot(g, w - o); }
float perlin(vec3 p, float f) {
  p *= f; vec3 i = floor(p), w = fract(p), u = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(grad(i, w, vec3(0.0), f), grad(i, w, vec3(1.0, 0.0, 0.0), f), u.x), mix(grad(i, w, vec3(0.0, 1.0, 0.0), f), grad(i, w, vec3(1.0, 1.0, 0.0), f), u.x), u.y),
             mix(mix(grad(i, w, vec3(0.0, 0.0, 1.0), f), grad(i, w, vec3(1.0, 0.0, 1.0), f), u.x), mix(grad(i, w, vec3(0.0, 1.0, 1.0), f), grad(i, w, vec3(1.0), f), u.x), u.y), u.z);
}
float wfbm(vec3 p, float f) { return worley(p, f) * 0.625 + worley(p, f * 2.0) * 0.25 + worley(p, f * 4.0) * 0.125; }`;
const SHAPE_FRAG = /* glsl */ `
varying vec2 vUv; uniform float uZ; uniform float uFine;
${NOISE3}
float remap(float v, float a, float b, float c, float d) { return c + (v - a) * (d - c) / (b - a); }
void main() {
  vec3 p = vec3(vUv, uZ);
  if (uFine > 0.5) { gl_FragColor = vec4(wfbm(p, 3.0), wfbm(p, 6.0), wfbm(p, 9.0), 1.0); return; }
  float pf = 0.0, a = 0.5, t = 0.0, f = 4.0;
  for (int i = 0; i < 5; i++) { pf += a * perlin(p, f); t += a; a *= 0.5; f *= 2.0; }
  pf = clamp(pf / t * 1.1 + 0.5, 0.0, 1.0);
  float w = wfbm(p, 4.0);
  gl_FragColor = vec4(clamp(remap(pf, w - 1.0, 1.0, 0.0, 1.0), 0.0, 1.0), wfbm(p, 5.0), wfbm(p, 9.0), wfbm(p, 14.0));
}`;

const CLOUD_FRAG = /* glsl */ `
varying vec2 vUv;
uniform highp sampler3D tShape; uniform highp sampler3D tFine; uniform sampler2D tNoise;
uniform vec3 uL, uSun, uAmb, uUnder; uniform vec2 uAt, uWasAt; uniform float uCover, uTop, uThick, uClock, uFar, uSeed, uKeep; uniform sampler2D tWas;
${SKY_AT}
${CLOUD_COVER}
const float R = 1.1e6;
float remap(float v, float a, float b, float c, float d) { return c + (v - a) * (d - c) / (b - a); }
float shell(float mu, float h) { return sqrt(R * R * mu * mu + 2.0 * R * h + h * h) - R * mu; }
float hg(float c, float g) { return (1.0 - g * g) / (12.566371 * pow(max(1.0 + g * g - 2.0 * g * c, 1e-3), 1.5)); }
float dens(vec3 p, float h, float cov, float fine) {
  if (cov < 0.01 || h <= 0.0 || h >= 1.0) return 0.0;
  // The whole field leans and rises slowly: clouds change shape as they drift, not just slide.
  vec3 q = vec3(p.x + h * 260.0, p.y * 1.3 - uClock * 2.2, p.z + h * 110.0);
  vec4 s = texture(tShape, q / 3000.0);
  float base = clamp(remap(s.r, (s.g * 0.625 + s.b * 0.25 + s.a * 0.125) - 1.0, 1.0, 0.0, 1.0), 0.0, 1.0);
  // Flat bellies, tops that dome up where the cloud is strong and stay low at its skirts.
  float top = mix(0.22, 1.0, sqrt(cov));
  float prof = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(top * 0.5, top, h));
  float d = clamp(remap(base * prof, 1.0 - cov * 0.86, 1.0, 0.0, 1.0), 0.0, 1.0);
  if (d > 0.0 && fine > 0.0) {
    // Billows: rounded lumps on top, torn rags underneath.
    vec3 w = texture(tFine, (q + vec3(uClock * 1.7, 0.0, 0.0)) / 1450.0).rgb;
    float f = w.r * 0.55 + w.g * 0.28 + w.b * 0.17;
    d = clamp(remap(d, mix(f, 1.0 - f, clamp(h * 6.0, 0.0, 1.0)) * 0.62 * fine, 1.0, 0.0, 1.0), 0.0, 1.0);
  }
  return d;
}
void main() {
  float az = vUv.x * 6.2831853, el = vUv.y * vUv.y * 1.5707963;
  vec3 d = vec3(cos(el) * sin(az), sin(el), cos(el) * cos(az));
  float mu = max(d.y, 0.002);
  float t0 = shell(mu, ${CLOUD_BASE.toFixed(1)}), t1 = min(shell(mu, ${CLOUD_BASE.toFixed(1)} + uTop), t0 + uTop * 9.0);
  if (t0 > uFar || uCover < 0.01) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float fine = 1.0 - 0.8 * smoothstep(9000.0, 26000.0, t0); // finer than the map can show, far off
  // Long strides through clear air; on meeting cloud, one stride back and short steps through it.
  float big = max((t1 - t0) / (float(STEPS) * 0.62), 90.0), tiny = clamp(t0 * 0.014, 55.0, 320.0);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + uSeed);
  float c = dot(d, uL), T = 1.0, seenAt = 0.0, seenW = 0.0, t = t0 + big * j, walked = t0;
  bool inside = false; int miss = 0;
  vec3 col = vec3(0.0);
  // A cloud scatters light on many times: three softer and softer copies of the first bounce stand for the rest.
  vec3 ph = vec3(mix(hg(c, 0.78), hg(c, -0.22), 0.45), mix(hg(c, 0.4), hg(c, -0.12), 0.45), 0.0796);
  for (int i = 0; i < STEPS; i++) {
    if (t > t1) break;
    float alt = sqrt(R * R + t * t + 2.0 * R * t * mu) - R, h = (alt - ${CLOUD_BASE.toFixed(1)}) / uTop;
    vec3 p = vec3(d.x * t + uAt.x, alt, d.z * t + uAt.y);
    float cov = cloudGather(tNoise, p.xz, uCover);
    float q = dens(p, h, cov, inside ? fine : 0.0);
    if (!inside) {
      if (q > 0.0) { inside = true; miss = 0; t = max(walked, t - big) + tiny * j; } else t += big;
      continue;
    }
    if (q > 0.004) {
      miss = 0;
      float od = 0.0, l = uTop * 0.045;
      vec3 lp = p;
      for (int k = 0; k < LIGHT; k++) {
        lp += uL * l;
        od += dens(lp, (lp.y - ${CLOUD_BASE.toFixed(1)}) / uTop, cov, k < 2 ? fine : 0.0) * l;
        l *= 1.75;
      }
      float sig = uThick * q, x = od * uThick;
      float direct = exp(-x) * ph.x + 0.62 * exp(-x * 0.32) * ph.y + 0.4 * exp(-x * 0.09) * ph.z;
      // Thin wisps at the edge are darker than you'd think (the light hasn't bounced yet): the "powder" look.
      float powder = 1.0 - 0.55 * exp(-q * uThick * 70.0);
      vec3 S = uSun * direct * 3.6 * powder + uAmb * (0.5 + 0.5 * h) + uUnder * (1.0 - h) * 0.5;
      float st = exp(-sig * tiny);
      col += T * S * (1.0 - st);
      seenAt += t * T * (1.0 - st);
      seenW += T * (1.0 - st);
      T *= st;
      if (T < 0.01) { T = 0.0; break; }
    } else if (++miss > 3) inside = false;
    t += tiny;
    walked = t;
  }
  if (seenW > 0.0) {
    // The air in front of far clouds takes on the sky's own colour.
    float k = exp(-pow(seenAt / seenW / (uFar * 0.42), 1.5));
    col = mix(skyAt(d) * (1.0 - T), col, k);
    float gone = smoothstep(uFar, uFar * 0.6, t0);
    col *= gone; T = mix(1.0, T, gone);
  }
  vec4 now = vec4(min(col, vec3(40.0)), T);
  if (uKeep > 0.0) {
    // Each map starts its rays elsewhere in the first step; averaged with the maps before it (looked up
    // where this bit of cloud was then), a few dozen steps look like hundreds.
    float at = seenW > 0.0 ? seenAt / seenW : t0 + uTop * 0.4;
    vec3 w = normalize(d * at + vec3(uAt.x - uWasAt.x, 0.0, uAt.y - uWasAt.y));
    now = mix(now, texture2D(tWas, vec2(atan(w.x, w.z) / 6.2831853, sqrt(asin(clamp(w.y, 0.0, 1.0)) / 1.5707963))), uKeep);
  }
  gl_FragColor = now;
}`;

const DOME_VERT = /* glsl */ `varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w; // on the far plane, whatever the dome's size
}`;
const DOME_FRAG = /* glsl */ `
varying vec3 vDir;
uniform sampler2D tCloudA, tCloudB, tNoise; uniform float uMix, uClouds, uNight, uEnv, uMoonUp, uMoonPhase, uTime;
uniform vec3 uSunDir, uSunCol, uMoonDir, uMoonCol, uGround; uniform vec2 uDrift;
${SKY_AT}
vec4 cloudAt(vec3 d) {
  if (uClouds < 0.5 || d.y <= 0.0) return vec4(0.0, 0.0, 0.0, 1.0);
  vec2 uv = vec2(atan(d.x, d.z) / 6.2831853, sqrt(asin(min(d.y, 1.0)) / 1.5707963));
  vec4 c = mix(texture2D(tCloudA, uv), texture2D(tCloudB, uv), uMix);
  // The map is a little coarser than the screen: its soft edges are torn into wisps at full sharpness.
  if (uEnv < 0.5 && c.a > 0.004 && c.a < 0.996) {
    vec2 p = d.xz / (d.y + 0.06) + uDrift;
    float n = texture2D(tNoise, p * 1.9).b * 0.55 + texture2D(tNoise, p * 5.3).b * 0.45 - 0.5;
    float a = clamp(c.a + n * 4.0 * c.a * (1.0 - c.a) * 0.55 * smoothstep(0.02, 0.2, d.y), 0.0, 1.0);
    c = vec4(c.rgb * (1.0 - a) / max(1.0 - c.a, 1e-3), a);
  }
  return c;
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyAt(d);
  vec4 cl = cloudAt(d);
  float above = smoothstep(-0.012, 0.004, d.y);
  if (uEnv < 0.5) {
    // The sun: a disc a little larger than life, dimmer at its rim, and the glare right round it.
    float cs = dot(d, uSunDir), ang = acos(clamp(cs, -1.0, 1.0));
    if (cs > 0.9 && uSunCol.r > 0.0) {
      float r = ang / 0.0088, disc = 1.0 - smoothstep(0.9, 1.06, r), limb = 0.55 + 0.45 * sqrt(max(0.0, 1.0 - min(r, 1.0) * min(r, 1.0)));
      c += uSunCol * (disc * limb * 34.0 + 0.55 * exp(-ang * 55.0) + 0.09 * exp(-ang * 14.0)) * above;
    }
    float cm = dot(d, uMoonDir);
    if (uMoonUp > 0.0 && cm > 0.99) {
      // The moon: lit from the side its real phase says, grey seas, a soft halo.
      vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir)), my = cross(uMoonDir, mx);
      vec2 q = vec2(dot(d, mx), dot(d, my)) / 0.0165;
      float r2 = dot(q, q), disc = 1.0 - smoothstep(0.94, 1.03, sqrt(r2));
      vec3 n = vec3(q, sqrt(max(0.0, 1.0 - r2)));
      float lit = smoothstep(-0.04, 0.22, dot(n, vec3(sin(uMoonPhase), 0.0, cos(uMoonPhase))));
      float seas = texture2D(tNoise, q * 0.16 + 0.31).r * 0.7 + texture2D(tNoise, q * 0.5 + 0.13).g * 0.3;
      float ground = mix(0.5, 1.0, smoothstep(0.4, 0.58, seas)) * (0.86 + 0.28 * texture2D(tNoise, q * 1.7).b);
      c = mix(c, uMoonCol * (ground * lit + 0.012), disc * uMoonUp);
      c += uMoonCol * 0.018 * exp(-max(0.0, sqrt(r2) - 1.0) * 0.55) * uMoonUp;
    }
  }
  c = c * cl.a + cl.rgb;
  // Below the horizon: the far city's haze running into the ground's own light (what cars' sills reflect).
  if (d.y < 0.0) c = mix(c, uGround, smoothstep(0.0, uEnv > 0.5 ? -0.16 : -0.35, d.y));
  if (uEnv < 0.5) c *= 1.0 + (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.012; // no banding in the long gradients
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const STAR_VERT = /* glsl */ `attribute vec3 aStar; varying vec3 vCol; varying float vA; uniform float uDpr, uNight, uTime; uniform sampler2D tCloudB; uniform float uClouds;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p; gl_Position.z = p.w;
  vec3 d = normalize(position);
  // Low stars drown in the haze and twinkle harder.
  float low = smoothstep(0.03, 0.45, d.y), tw = 1.0 - (0.45 - 0.3 * low) * (0.5 + 0.5 * sin(uTime * (3.0 + aStar.y * 5.0) + aStar.y * 90.0));
  float open = uClouds < 0.5 ? 1.0 : texture2D(tCloudB, vec2(atan(d.x, d.z) / 6.2831853, sqrt(asin(clamp(d.y, 0.0, 1.0)) / 1.5707963))).a;
  vA = uNight * low * tw * open * (0.25 + 0.75 * aStar.x);
  vCol = mix(vec3(1.0, 0.78, 0.6), vec3(0.72, 0.83, 1.0), aStar.z);
  gl_PointSize = uDpr * (1.15 + 1.35 * aStar.x * aStar.x);
}`;
const STAR_FRAG = /* glsl */ `varying vec3 vCol; varying float vA;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vCol * vA * smoothstep(1.0, 0.25, r) * 0.95, 1.0);
}`;

/** One moment's sky, ready to draw. `table`: the finished sky (lib/skyLight.ts composeSky), SKY_W × SKY_H × RGB. */
export type DomeState = {
  table: Float32Array;
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  /** Which light the clouds catch now (the sun, or the moon at night), and its strength. */
  light: THREE.Vector3;
  lightCol: THREE.Color;
  ambient: THREE.Color;
  /** The sun as you see it through the air (0 once it's down). */
  sunCol: THREE.Color;
  /** 0 day … 1 night. */
  night: number;
  overcast: number;
  /** How much of the sky the clouds cover, 0…1. */
  cover: number;
  /** The direct light on level ground (the clouds' undersides and the reflections of the ground take it back up). */
  groundSun: THREE.Color;
  /** The moon's phase angle (rad): 0 full, π new. */
  moonPhase: number;
};

export class SkyDome {
  readonly group = new THREE.Group();
  /** How far the wind has carried the clouds (m): added to a place in the city, where to look in the clouds' map (their shadows: graphics/cityLight.ts). */
  readonly blown = new THREE.Vector2();
  /** The same for the player's own place. */
  private drift = new THREE.Vector2();
  private dome: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private stars: THREE.Points;
  private starMat: THREE.ShaderMaterial;
  private table: THREE.DataTexture;
  private maps: THREE.WebGLRenderTarget[] = [];
  private shape: THREE.WebGL3DRenderTarget | null = null;
  private fine: THREE.WebGL3DRenderTarget | null = null;
  private cloudMat: THREE.ShaderMaterial | null = null;
  private quad = new THREE.Mesh(new THREE.BufferGeometry());
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private row = 0;
  private fade = 1;
  private painted = 0;
  private spec: CloudSpec | null;
  private running = true;
  private cover = 0;
  private clock = 0;
  private wind = new THREE.Vector2(9, 4);

  constructor(private renderer: THREE.WebGLRenderer, private noise: THREE.Texture, o: { clouds: CloudSpec | null; stars: number }) {
    this.spec = o.clouds;
    this.table = new THREE.DataTexture(new Uint16Array(SKY_W * SKY_H * 4), SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType);
    this.table.minFilter = this.table.magFilter = THREE.LinearFilter;
    this.table.needsUpdate = true;
    const quad = this.quad.geometry;
    quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    quad.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad.frustumCulled = false;
    const V = () => new THREE.Vector3(0, 1, 0), C = () => new THREE.Color(0, 0, 0);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: DOME_VERT,
      fragmentShader: DOME_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        tSky: { value: this.table }, uSunAz: { value: new THREE.Vector2(0, 1) }, tCloudA: { value: null }, tCloudB: { value: null }, tNoise: { value: noise }, uMix: { value: 1 }, uClouds: { value: 0 },
        uNight: { value: 0 }, uEnv: { value: 0 }, uMoonUp: { value: 0 }, uMoonPhase: { value: 0 }, uTime: { value: 0 },
        uSunDir: { value: V() }, uSunCol: { value: C() }, uMoonDir: { value: V() }, uMoonCol: { value: C() }, uGround: { value: C() }, uDrift: { value: new THREE.Vector2() },
      },
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), this.mat);
    this.dome.frustumCulled = false;
    this.dome.renderOrder = -2;
    this.group.add(this.dome);

    // Stars: more faint ones than bright ones, as it is; warm or blue-white; nothing under the horizon.
    const n = o.stars, r = prng(77), pos = new Float32Array(n * 3), star = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, y = 0.02 + 0.98 * r(), h = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * h * 890, y * 890, Math.sin(a) * h * 890], i * 3);
      star.set([Math.pow(r(), 5), r(), r()], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aStar", new THREE.BufferAttribute(star, 3));
    this.starMat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      depthWrite: false,
      fog: false,
      // Additive but in the opaque list: drawn right after the dome, before the mountains and the city.
      blending: THREE.AdditiveBlending,
      uniforms: { uDpr: { value: 1 }, uNight: { value: 0 }, uTime: { value: 0 }, tCloudB: { value: null }, uClouds: { value: 0 } },
    });
    this.stars = new THREE.Points(g, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -1.9;
    this.group.add(this.stars);
    if (this.spec) this.makeClouds(this.spec);
  }

  /** The GPU lost everything it held (a restored context): make the noise and the maps again; the next `set` paints them. */
  rebuild() {
    this.table.needsUpdate = true;
    if (!this.spec) return;
    for (const t of [this.shape, this.fine, ...this.maps]) t?.dispose();
    this.cloudMat?.dispose();
    this.maps = [];
    this.painted = this.row = 0;
    this.makeClouds(this.spec);
  }

  private makeClouds(s: CloudSpec) {
    const volume = (n: number, fine: boolean) => {
      const rt = new THREE.WebGL3DRenderTarget(n, n, n, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
      rt.texture.wrapS = rt.texture.wrapT = rt.texture.wrapR = THREE.RepeatWrapping;
      const m = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: SHAPE_FRAG, uniforms: { uZ: { value: 0 }, uFine: { value: fine ? 1 : 0 } }, depthTest: false, depthWrite: false, toneMapped: false });
      for (let z = 0; z < n; z++) {
        m.uniforms.uZ.value = (z + 0.5) / n;
        this.draw(m, rt, z);
      }
      m.dispose();
      return rt;
    };
    this.shape = volume(64, false);
    this.fine = volume(32, true);
    for (let i = 0; i < 3; i++) {
      const t = new THREE.WebGLRenderTarget(s.w, s.h, { type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      t.texture.wrapS = THREE.RepeatWrapping;
      this.maps.push(t);
    }
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: CLOUD_FRAG,
      defines: { STEPS: s.steps, LIGHT: s.light },
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        tShape: { value: this.shape.texture }, tFine: { value: this.fine.texture }, tNoise: { value: this.noise }, tSky: { value: this.table }, uSunAz: this.mat.uniforms.uSunAz,
        uL: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uUnder: { value: new THREE.Color() }, uAt: { value: new THREE.Vector2() },
        uCover: { value: 0 }, uTop: { value: 1300 }, uThick: { value: 0.03 }, uClock: { value: 0 }, uFar: { value: 46_000 }, uSeed: { value: 0 }, uKeep: { value: 0 }, tWas: { value: null }, uWasAt: { value: new THREE.Vector2() },
      },
    });
  }

  private draw(mat: THREE.Material, target: THREE.WebGLRenderTarget | THREE.WebGL3DRenderTarget, layer = 0) {
    const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear;
    r.autoClear = false;
    this.quad.material = mat;
    r.setRenderTarget(target as THREE.WebGLRenderTarget, layer);
    r.render(this.quad, this.cam);
    r.setRenderTarget(was);
    r.autoClear = auto;
  }

  /** A new moment: other light, other weather. After a jump (the first one, another time of day) the clouds are painted anew at once; as the sun creeps along, the next map carries the new light. */
  set(s: DomeState) {
    const px = this.table.image.data as unknown as Uint16Array, half = THREE.DataUtils.toHalfFloat;
    for (let i = 0; i < SKY_W * SKY_H; i++) {
      for (let c = 0; c < 3; c++) px[i * 4 + c] = half(Math.min(60000, s.table[i * 3 + c]));
      px[i * 4 + 3] = half(1);
    }
    this.table.needsUpdate = true;
    const u = this.mat.uniforms, k = Math.hypot(s.light.x, s.light.z) || 1;
    // The table's first column is the way to the sun; the moon stands opposite.
    const flip = s.light === s.moonDir ? -1 : 1;
    u.uSunAz.value.set((s.light.x / k) * flip, (s.light.z / k) * flip);
    u.uSunDir.value.copy(s.sunDir);
    u.uSunCol.value.copy(s.sunCol);
    u.uMoonDir.value.copy(s.moonDir);
    u.uMoonUp.value = THREE.MathUtils.smoothstep(s.night, 0.55, 0.95);
    u.uMoonCol.value.setRGB(1.5, 1.45, 1.32);
    u.uMoonPhase.value = s.moonPhase;
    u.uNight.value = s.night;
    // What the ground sends back up: a city's greys and browns, in the light there is (lamps at night).
    u.uGround.value.setRGB(
      (0.17 / Math.PI) * (s.groundSun.r + s.ambient.r) + 0.03 * s.night,
      (0.16 / Math.PI) * (s.groundSun.g + s.ambient.g) + 0.019 * s.night,
      (0.145 / Math.PI) * (s.groundSun.b + s.ambient.b) + 0.011 * s.night,
    );
    this.starMat.uniforms.uNight.value = THREE.MathUtils.smoothstep(s.night, 0.55, 1) * (1 - 0.9 * s.overcast);
    this.stars.visible = this.starMat.uniforms.uNight.value > 0.01;
    this.cover = s.cover;
    if (this.cloudMat) {
      const c = this.cloudMat.uniforms;
      c.uL.value.copy(s.light).setY(Math.max(0.06, s.light.y)).normalize();
      // Up there the light has come through less air than down here.
      c.uSun.value.copy(s.lightCol).multiplyScalar(1.12);
      const grey = (s.ambient.r + s.ambient.g + s.ambient.b) / 3, k2 = (0.85 + 0.5 * s.overcast) / Math.PI;
      c.uAmb.value.copy(s.ambient).lerp(new THREE.Color(grey, grey, grey), 0.55).multiplyScalar(k2);
      const under = (u.uGround.value.r + u.uGround.value.g + u.uGround.value.b) / 3;
      c.uUnder.value.copy(u.uGround.value).lerp(new THREE.Color(under, under, under), 0.5 * (1 - s.night));
      c.uCover.value = s.cover;
      c.uTop.value = 1150 + 900 * s.overcast;
      c.uThick.value = 0.022 + 0.012 * s.overcast;
      const jump = !this.painted || c.uL.value.distanceTo(this.lastL) > 0.05 || Math.abs(s.cover - this.lastCover) > 0.05;
      this.lastL.copy(c.uL.value);
      this.lastCover = s.cover;
      if (jump && s.cover > 0.01) this.paintAll();
    }
    this.sync();
  }
  private lastL = new THREE.Vector3();
  private lastCover = -1;

  private sync() {
    const on = this.maps.length === 3 && this.painted > 0 && this.cover > 0.01 ? 1 : 0;
    for (const u of [this.mat.uniforms, this.starMat.uniforms]) u.uClouds.value = on;
    if (!this.maps.length) return;
    this.mat.uniforms.tCloudA.value = this.maps[0].texture;
    this.mat.uniforms.tCloudB.value = this.starMat.uniforms.tCloudB.value = this.maps[1].texture;
  }

  /** The next sliver of the map being painted. `keep`: how much of the finished map is averaged in. */
  private paint(rows: number, keep = 0.8) {
    const s = this.spec!, t = this.maps[2], y1 = Math.min(s.h, this.row + rows);
    if (this.row === 0) {
      const c = this.cloudMat!.uniforms;
      c.uWasAt.value.copy(c.uAt.value);
      c.uAt.value.copy(this.drift);
      c.uClock.value = this.clock;
      c.uSeed.value = (c.uSeed.value + 0.61803) % 1;
      c.uKeep.value = keep;
      c.tWas.value = this.maps[1].texture;
    }
    t.scissorTest = true;
    t.scissor.set(0, this.row, s.w, y1 - this.row);
    this.draw(this.cloudMat!, t);
    this.row = y1;
    if (y1 < s.h) return false;
    // Done: what was new becomes old, and this one fades in.
    this.row = 0;
    this.maps = [this.maps[1], this.maps[2], this.maps[0]];
    this.painted++;
    return true;
  }
  private paintAll() {
    this.row = 0;
    // The average of a few passes, each starting its rays elsewhere.
    for (let i = 0; i < this.spec!.passes; i++) this.paint(this.spec!.h, i / (i + 1));
    this.fade = 1;
    this.mat.uniforms.uMix.value = 1;
  }

  /** The adaptive controller: stop painting (the last clouds stay up, still, and cost nothing). */
  set animate(on: boolean) {
    this.running = on;
  }

  /** Every frame, before the scene is drawn. `x`, `z`: where the player is (clouds slide over as you drive under them). */
  update(cam: THREE.Vector3, time: number, dt: number, x: number, z: number) {
    this.group.position.copy(cam);
    this.clock += dt;
    this.blown.copy(this.wind).multiplyScalar(this.clock);
    this.drift.set(x, z).add(this.blown);
    this.mat.uniforms.uDrift.value.copy(this.drift).divideScalar(CLOUD_BASE);
    this.mat.uniforms.uTime.value = this.starMat.uniforms.uTime.value = time % 1000;
    this.starMat.uniforms.uDpr.value = this.renderer.getPixelRatio();
    if (!this.spec || !this.running || this.cover <= 0.01 || !this.painted) return;
    // The new map fades in over the time it takes to paint the next one.
    this.fade = Math.min(1, this.fade + 1 / this.spec.frames);
    if (this.paint(Math.ceil(this.spec.h / this.spec.frames))) (this.fade = 0), this.sync();
    this.mat.uniforms.uMix.value = this.fade * this.fade * (3 - 2 * this.fade);
  }

  /** The sky as light: what `scene.environment` is baked from (no sun disc — the directional light is that). */
  bakeEnvironment(pmrem: THREE.PMREMGenerator): THREE.WebGLRenderTarget {
    const s = new THREE.Scene(), m = new THREE.Mesh(this.dome.geometry, this.mat), u = this.mat.uniforms, was = this.renderer.getRenderTarget(), mix = u.uMix.value;
    u.uEnv.value = 1;
    u.uMix.value = 1;
    s.add(m);
    const rt = pmrem.fromScene(s, 0, 0.1, 2000);
    u.uEnv.value = 0;
    u.uMix.value = mix;
    this.renderer.setRenderTarget(was);
    return rt;
  }

  dispose() {
    this.dome.geometry.dispose();
    this.mat.dispose();
    this.stars.geometry.dispose();
    this.starMat.dispose();
    this.table.dispose();
    this.quad.geometry.dispose();
    this.cloudMat?.dispose();
    this.shape?.dispose();
    this.fine?.dispose();
    for (const t of this.maps) t.dispose();
  }
}
