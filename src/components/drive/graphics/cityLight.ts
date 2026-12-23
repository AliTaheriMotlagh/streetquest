"use client";
// Light that knows the whole neighbourhood. A shadow map only reaches a few dozen metres, and
// the environment map lights a narrow alley as if it stood in an open field. So the city keeps
// a map of itself seen from above — the light field: a square round the player, a metre or so
// a texel, that says for every spot
//  - R: up to what height it lies in the buildings' shade (found by sweeping the roofs' heights
//       along the light: nine passes reach a kilometre) — shadows to the horizon, on any tier;
//  - G, B: how much of the sky it sees, at street level and four storeys up;
//  - A: how much sunlit ground lies round it — what the light bounces off;
// and a second one with every street lamp's light on the ground and the trees' shade. They are
// drawn again as you drive on or the sun moves: one small pass a frame, so it never shows.
//
// Every material in the realistic city reads them (`patch`, added by the shader gate as each
// material first turns up, after its own patches): sun or shade beyond the shadow map, darker
// narrow streets with light thrown back from the walls, reflections of buildings instead of
// sky, lamp light at night, drifting cloud shadows — and the air: haze in the sky's own
// colours, thicker low down, glowing towards the sun, that swallows the city before it ends.
import * as THREE from "three";
import { after } from "./shaders";
import { AIR_COLUMNS, type RealLight } from "./realSky";
import type { FieldSpec } from "./quality";
import { CLOUD_BASE } from "./skyDome";

const CLOUD_N = 8, CLOUD_STEP = 200;

const v4 = () => new THREE.Vector4(), v3 = () => new THREE.Vector3(), c3 = () => new THREE.Color(0, 0, 0);
/** Shared by every patched material; set once a frame. */
export const CITY = {
  sqField: { value: null as THREE.Texture | null },
  sqGlow: { value: null as THREE.Texture | null },
  /** The map's corner (x, z), 1/size, and 1 once there is one. */
  sqMap: { value: v4() },
  /** Towards the light: level direction (x, z), its slope (tangent of the height), and how far (m) to step clear of one's own wall. */
  sqSun: { value: v4() },
  /** x: 1 while the city itself is drawn (not a room or the mall); y: the sun's share of the light on open ground; z: lamps' brightness. */
  sqOn: { value: new THREE.Vector3() },
  /** Light sent up by open ground, and by the walls round about. */
  sqGround: { value: c3() },
  sqWalls: { value: c3() },
  sqLampCol: { value: c3() },
  sqAirCol: { value: Array.from({ length: AIR_COLUMNS }, () => v3()) },
  /** What unlit things (signs, icons, beacons) are multiplied by, so they look the same however far the camera opens up. */
  sqUnlit: { value: 1 },
  /** The sun's side of the horizon (x, z). */
  sqAirAz: { value: new THREE.Vector2(0, 1) },
  /** Density per metre at the ground, how fast it thins with height, where the city starts and has finished melting away. */
  sqAir: { value: v4() },
  sqAirGlow: { value: c3() },
  sqAirDir: { value: v3() },
  sqCl: { value: Array.from({ length: (CLOUD_N * CLOUD_N) / 4 }, () => new THREE.Vector4(1, 1, 1, 1)) },
  sqClAt: { value: v3() },
};

/** The far air's colour in a direction (vector from the camera): the sky's own just above the horizon there, glowing towards the light. */
export const AIR_AT = /* glsl */ `
uniform vec3 sqAirCol[${AIR_COLUMNS}]; uniform vec2 sqAirAz; uniform vec3 sqAirGlow, sqAirDir;
vec3 sqAirAt(vec3 v) {
  vec2 h = v.xz / max(length(v.xz), 1e-3);
  float a = acos(clamp(dot(h, sqAirAz), -1.0, 1.0)) * ${((AIR_COLUMNS - 1) / Math.PI).toFixed(6)};
  int i = int(min(a, ${(AIR_COLUMNS - 1).toFixed(1)} - 0.001));
  return mix(sqAirCol[i], sqAirCol[i + 1], a - float(i)) + sqAirGlow * pow(max(dot(normalize(v), sqAirDir), 0.0), 10.0);
}`;
const VERT_HEAD = /* glsl */ `
varying vec4 vSqP; varying vec3 vSqAir;
uniform vec3 sqClAt; uniform vec4 sqCl[${(CLOUD_N * CLOUD_N) / 4}];
${AIR_AT}
float sqClK(int x, int y) { int i = y * ${CLOUD_N} + x; return sqCl[i >> 2][i & 3]; }
float sqClouds(vec2 p) {
  vec2 g = clamp((p - sqClAt.xy) * sqClAt.z, 0.0, ${(CLOUD_N - 1).toFixed(1)} - 0.001); ivec2 i = ivec2(g); vec2 f = g - vec2(i);
  return mix(mix(sqClK(i.x, i.y), sqClK(i.x + 1, i.y), f.x), mix(sqClK(i.x, i.y + 1), sqClK(i.x + 1, i.y + 1), f.x), f.y);
}`;
const VERT_BODY = /* glsl */ `{
  vec4 sqP4 = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  sqP4 = instanceMatrix * sqP4;
#endif
  sqP4 = modelMatrix * sqP4;
  vSqP = vec4(sqP4.xyz, sqClouds(sqP4.xz));
  vSqAir = sqAirAt(sqP4.xyz - cameraPosition);
}`;

const FRAG_HEAD = /* glsl */ `
varying vec4 vSqP; varying vec3 vSqAir;
uniform vec3 sqOn; uniform vec4 sqAir;
vec4 sqAirOver(vec4 c, float add) {
  // How much air lies between here and the camera: thicker near the ground, all along the way.
  vec3 v = vSqP.xyz - cameraPosition;
  float d = length(v), k = v.y * sqAir.y;
  float path = abs(k) < 1e-3 ? 1.0 : (1.0 - exp(-k)) / k;
  float f = 1.0 - exp(-d * sqAir.x * exp(-max(cameraPosition.y, 0.0) * sqAir.y) * path);
  f = max(f, smoothstep(sqAir.z, sqAir.w, d)) * sqOn.x;
  return vec4(mix(c.rgb, vSqAir * (1.0 - add), f), c.a);
}`;
const FRAG_LIGHT = /* glsl */ `
uniform sampler2D sqField, sqGlow; uniform vec4 sqMap, sqSun; uniform vec3 sqGround, sqWalls, sqLampCol;
float sqLit = 1.0, sqV = 1.0, sqA = 1.0; vec3 sqLamp = vec3(0.0);
float sqInMap(vec2 uv) { vec2 e = min(uv, 1.0 - uv); return smoothstep(0.0, 0.06, min(e.x, e.y)); }
void sqLook(vec3 N) {
  if (sqOn.x * sqMap.w < 0.5) return;
  vec3 P = vSqP.xyz;
  // Sun or shade: a step along the light first, clear of the wall this is.
  vec2 uv = (P.xz + sqSun.xy * sqSun.w - sqMap.xy) * sqMap.z;
  float in_ = sqInMap(uv);
  if (in_ <= 0.0) { sqV = 0.8; sqA = 0.7; return; }
  float rise = P.y + sqSun.w * sqSun.z, soft = 0.35 + 0.6 * sqSun.w * sqSun.z;
  sqLit = smoothstep(-soft, soft, rise - texture2D(sqField, uv).r);
  // The sky and the sunlit ground it sees: a step out from the wall.
  vec2 uo = (P.xz + N.xz * sqSun.w * 1.15 - sqMap.xy) * sqMap.z;
  vec3 o = texture2D(sqField, uo).gba;
  float y = max(P.y, 0.0), v = y < 12.0 ? mix(o.x, o.y, y / 12.0) : 1.0 - (1.0 - o.y) * exp((12.0 - y) / 14.0);
  // Flat roofs, balconies' tops: open to the sky whatever the street below is like.
  float top = smoothstep(2.6, 4.4, y) * smoothstep(0.5, 0.85, N.y);
  v = mix(v, 1.0, top);
  vec4 g = texture2D(sqGlow, uo);
  float under = g.a * (1.0 - smoothstep(1.0, 4.0, y)) * smoothstep(-0.2, 0.6, N.y);
  sqLit *= 1.0 - 0.8 * under;
  sqLit = mix(1.0, sqLit, in_);
  sqV = mix(0.8, v * (1.0 - 0.35 * under), in_);
  sqA = mix(0.7, o.z * exp(-y / 26.0), in_);
  if (sqOn.z > 0.0) sqLamp = g.rgb * sqLampCol * (sqOn.z * in_ * (0.55 + 0.45 * N.y) * (y < 6.4 ? 1.0 : exp((6.4 - y) / 2.4) * (1.0 - max(N.y, 0.0))));
}
/** Inside the shadow map its own crisp shadow, melting into the field's at its edge. */
float sqNear(float s, vec4 c) {
  vec3 p = c.xyz / c.w; vec2 e = abs(p.xy * 2.0 - 1.0);
  return mix(s, sqLit, p.z > 1.0 ? 1.0 : smoothstep(0.84, 0.98, max(e.x, e.y)));
}
vec3 sqShadeLight(vec3 e, vec3 N) {
  // The environment map is an open field: take its ground out, hide the sky the buildings hide, and put
  // back what this street's own ground and walls throw.
  vec3 g = min(e, sqGround * (0.5 - 0.5 * N.y));
  float lit = sqA * sqOn.y + sqV * (1.0 - sqOn.y);
  return (e - g) * sqV + g * lit + sqWalls * ((1.0 - sqV) * (0.3 + 0.7 * sqA));
}
vec3 sqGloss(vec3 rad, vec3 R, float rough) {
  // Above the roofs a reflection finds the sky, below them the houses, down low the street.
  float b = 1.0 - sqV, s = sqrt(max(b, 0.0)) * 0.95, w = 0.07 + 0.45 * rough;
  float sky = mix(1.0, smoothstep(s - w, s + w, R.y), smoothstep(0.02, 0.2, b));
  float lit = sqA * sqOn.y + sqV * (1.0 - sqOn.y);
  vec3 wall = sqWalls * (0.3183 * (0.35 + 0.65 * sqA));
  return mix(rad * (0.15 + 0.85 * lit), mix(wall, rad, sky), smoothstep(-0.12, 0.05, R.y));
}`;

/** three.js's own light loop with the field worked in. Throws if three.js changed it, so an upgrade can't silently drop the shadows. */
const LIGHTS = (() => {
  let c: string = THREE.ShaderChunk.lights_fragment_begin;
  const put = (re: RegExp, to: string) => {
    if (!re.test(c)) throw new Error(`shader anchor missing: ${re}`);
    c = c.replace(re, to);
  };
  put(/IncidentLight directLight;/, "vec3 sqN3 = inverseTransformDirection( geometryNormal, viewMatrix );\nsqLook( sqN3 );\nIncidentLight directLight;");
  put(
    /getDirectionalLightInfo\(\s*directionalLight,\s*directLight\s*\);/,
    "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= mix( 1.0, vSqP.w, sqOn.x );\n\t\t#if ! ( defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS ) )\n\t\tdirectLight.color *= sqLit;\n\t\t#endif",
  );
  put(/getShadow\(\s*directionalShadowMap\[ i \]([^;]*?)\)\s*:\s*1\.0\s*;/, "sqNear( getShadow( directionalShadowMap[ i ]$1), vDirectionalShadowCoord[ i ] ) : sqLit;");
  return c;
})();
const AMBIENT = /* glsl */ `
#if defined( RE_IndirectDiffuse )
  if (sqOn.x > 0.5) { iblIrradiance = sqShadeLight(iblIrradiance, sqN3); irradiance = irradiance * sqV + sqLamp; }
#endif
#if defined( RE_IndirectSpecular )
  if (sqOn.x > 0.5) {
    radiance = sqGloss(radiance, inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix), material.roughness);
  #ifdef USE_CLEARCOAT
    clearcoatRadiance = sqGloss(clearcoatRadiance, inverseTransformDirection(reflect(-geometryViewDir, geometryClearcoatNormal), viewMatrix), material.clearcoatRoughness);
  #endif
  }
#endif`;

type Lit = THREE.Material & Partial<Record<"isMeshStandardMaterial" | "isMeshLambertMaterial" | "isMeshPhongMaterial" | "isMeshBasicMaterial" | "isSpriteMaterial" | "isPointsMaterial" | "isLineBasicMaterial" | "fog", boolean>>;
const done = new WeakSet<THREE.Material>();
/**
 * Teach a material the city's light (once). It wraps whatever patches the material already
 * has: call it when the material is about to be compiled, not while it is still being made.
 */
export function cityLit(mat: THREE.Material) {
  if (done.has(mat)) return;
  done.add(mat);
  const m = mat as Lit, lit = !!(m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial);
  // Colours meant for the screen as they are (the skyline) and home-made shaders keep their own ways.
  if (!(lit || m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial) || (mat.userData.patches as { key: string }[] | undefined)?.some((p) => p.key.startsWith("display"))) return;
  const fog = m.fog !== false && !!(lit || m.isMeshBasicMaterial);
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey, own = key !== THREE.Material.prototype.customProgramCacheKey;
  const base = own ? () => key.call(mat) : () => was.toString();
  const add = mat.blending === THREE.AdditiveBlending ? "1.0" : "0.0";
  mat.onBeforeCompile = (sh, r) => {
    was.call(mat, sh, r);
    Object.assign(sh.uniforms, CITY);
    let f = sh.fragmentShader;
    // Unlit: drawn for one exposure, shown at another.
    if (!lit) f = after(after(f, "common", "uniform float sqUnlit;"), "opaque_fragment", "gl_FragColor.rgb *= sqUnlit;");
    if (!lit && !fog) return void (sh.fragmentShader = f);
    sh.vertexShader = after(after(sh.vertexShader, "common", VERT_HEAD), "project_vertex", VERT_BODY);
    f = after(f, "common", FRAG_HEAD + (lit ? FRAG_LIGHT : ""));
    if (lit) {
      f = f.replace("#include <lights_fragment_begin>", LIGHTS);
      f = after(f, "lights_fragment_maps", AMBIENT);
    }
    if (fog) {
      // The air goes on as light, before the camera's tone curve; outside the city (rooms) the usual fog still does.
      f = f.replace("#include <tonemapping_fragment>", `gl_FragColor = sqAirOver(gl_FragColor, ${add});\n#include <tonemapping_fragment>`);
      f = f.replace("#include <fog_fragment>", "if (sqOn.x < 0.5) {\n#include <fog_fragment>\n}");
    }
    sh.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => `${base()}|city${lit ? "L" : ""}${fog ? "F" : ""}${add}`;
  mat.needsUpdate = true;
}

// ---------------------------------------------------------------- drawing the field
const QUAD = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const quadMat = (frag: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false, toneMapped: false });
const TO_MAP = /* glsl */ `uniform vec4 uMap; vec4 toMap(vec2 xz) { return vec4((xz - uMap.xy) * uMap.z * 2.0 - 1.0, 0.0, 1.0); }`;

/** Roofs from straight above: the highest wins. */
const HEIGHT_V = `${TO_MAP} varying float vH; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vH = w.y; gl_Position = toMap(w.xz); }`;
const HEIGHT_F = `varying float vH; void main() { gl_FragColor = vec4(vH, 0.0, 0.0, 1.0); }`;
/** The shade's height, doubling its reach along the light each pass. */
const SWEEP_F = /* glsl */ `varying vec2 vUv; uniform sampler2D tH; uniform vec2 uStep; uniform float uDrop;
void main() {
  float h = texture2D(tH, vUv).r; vec2 q = vUv + uStep;
  if (q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) h = max(h, texture2D(tH, q).r - uDrop);
  gl_FragColor = vec4(h, 0.0, 0.0, 1.0);
}`;
/** How much sky each spot sees: the steepest roof edge in each direction, near ones looked for closely, far ones loosely. */
const OPEN_F = /* glsl */ `varying vec2 vUv; uniform sampler2D tH, tS; uniform float uTexel, uM;
void main() {
  float own = texture2D(tH, vUv).r;
  if (own > 2.4) { gl_FragColor = vec4(0.5, 0.62, 0.0, 1.0); return; } // in a building: what stands right by its foot sees half
  float v0 = 0.0, v1 = 0.0;
  for (int i = 0; i < DIRS; i++) {
    float a = (float(i) + 0.5) * ${(2 * Math.PI).toFixed(6)} / float(DIRS); vec2 d = vec2(cos(a), sin(a));
    float t0 = 0.0, t1 = 0.0, r = 1.6;
    for (int k = 0; k < 8; k++) {
      float h = texture2D(tH, vUv + d * r * uTexel).r, m = r * uTexel * uM;
      t0 = max(t0, (h - 1.0) / m); t1 = max(t1, (h - 12.0) / m);
      r *= 1.72;
    }
    v0 += 1.0 / (1.0 + t0 * t0); v1 += 1.0 / (1.0 + t1 * t1);
  }
  gl_FragColor = vec4(v0 / float(DIRS), v1 / float(DIRS), 1.0 - smoothstep(0.2, 1.2, texture2D(tS, vUv).r), 1.0);
}`;
const BLUR_F = /* glsl */ `varying vec2 vUv; uniform sampler2D tA; uniform vec2 uDir;
void main() { float s = 0.0, w = 0.0; for (int i = -5; i <= 5; i++) { float k = exp(-float(i * i) * 0.09); s += texture2D(tA, vUv + uDir * float(i)).CH * k; w += k; } gl_FragColor = vec4(s / w); }`;
const JOIN_F = /* glsl */ `varying vec2 vUv; uniform sampler2D tS, tO, tB;
void main() { vec4 o = texture2D(tO, vUv); gl_FragColor = vec4(texture2D(tS, vUv).r, o.g > 0.0 ? o.rg : vec2(1.0), texture2D(tB, vUv).r); }`;
/** A lamp's light on the ground: a source LAMP_Y up, over the street in front of its pole. */
const LAMP_R = 17, LAMP_Y = 6.4;
const LAMP_V = /* glsl */ `${TO_MAP} uniform vec3 uHead; varying vec2 vD; varying vec3 vTint;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(uHead, 1.0); vD = position.xz * ${LAMP_R.toFixed(1)};
  // Tehran's streets are half old sodium, half new white LED: street by street, not lamp by lamp.
  float k = fract(sin(dot(floor(w.xz / 140.0), vec2(12.9898, 78.233))) * 43758.5453);
  vTint = k < 0.62 ? vec3(1.0, 0.66, 0.34) : vec3(1.0, 0.93, 0.8);
  gl_Position = toMap(w.xz + vD);
}`;
const LAMP_F = /* glsl */ `varying vec2 vD; varying vec3 vTint;
void main() { float d2 = dot(vD, vD), k = max(0.0, 1.0 - d2 / ${(LAMP_R * LAMP_R).toFixed(1)}); gl_FragColor = vec4(vTint * (k * k * pow(1.0 + d2 / ${(LAMP_Y * LAMP_Y).toFixed(2)}, -1.5)), 0.0); }`;
/** A tree's shade: a soft blob under its crown, stretched away from the sun. */
const SHADE_V = /* glsl */ `${TO_MAP} uniform vec4 uSun; varying vec2 vQ;
void main() {
  float s = length(instanceMatrix[1].xyz), throw_ = min(4.2 / max(uSun.z, 0.05), 13.0) * s;
  vec4 w = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); vec2 d = -uSun.xy, n = vec2(-d.y, d.x); vQ = position.xz;
  gl_Position = toMap(w.xz + d * (throw_ * 0.5 + position.x * (2.7 * s + throw_ * 0.5)) + n * position.z * 2.7 * s);
}`;
const SHADE_F = /* glsl */ `varying vec2 vQ; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.85 * smoothstep(1.0, 0.45, length(vQ))); }`;

/** What a tile gives the field. */
export type FieldTile = { roofs: THREE.BufferGeometry | null; lamps: Float32Array | null; trees: Float32Array | null; head: [number, number, number] };
type Slot = { roof: THREE.Mesh | null; lamp: THREE.InstancedMesh | null; tree: THREE.InstancedMesh | null };

const halfTarget = (px: number, format: THREE.PixelFormat, type: THREE.TextureDataType = THREE.HalfFloatType) => {
  const t = new THREE.WebGLRenderTarget(px, px, { format, type, depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  t.texture.wrapS = t.texture.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

export class CityLight {
  private heights = new THREE.Scene();
  private glows = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private tiles = new Map<string, Slot>();
  private h: THREE.WebGLRenderTarget;
  private s: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private open: THREE.WebGLRenderTarget;
  private b: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private field: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private glow: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget];
  private uMap = { value: v4() };
  private uSun = { value: v4() };
  private uHead = { value: new THREE.Vector3(0, LAMP_Y, 1.6) };
  private heightMat = new THREE.ShaderMaterial({ vertexShader: HEIGHT_V, fragmentShader: HEIGHT_F, uniforms: { uMap: this.uMap }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private lampMat = new THREE.ShaderMaterial({ vertexShader: LAMP_V, fragmentShader: LAMP_F, uniforms: { uMap: this.uMap, uHead: this.uHead }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private shadeMat = new THREE.ShaderMaterial({ vertexShader: SHADE_V, fragmentShader: SHADE_F, uniforms: { uMap: this.uMap, uSun: this.uSun }, side: THREE.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendEquationAlpha: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  private sweepMat = quadMat(SWEEP_F, { tH: { value: null }, uStep: { value: new THREE.Vector2() }, uDrop: { value: 0 } });
  private openMat: THREE.ShaderMaterial;
  private blurA = quadMat(BLUR_F, { tA: { value: null }, uDir: { value: new THREE.Vector2() } }, { CH: "b" });
  private blurB = quadMat(BLUR_F, { tA: { value: null }, uDir: { value: new THREE.Vector2() } }, { CH: "r" });
  private joinMat = quadMat(JOIN_F, { tS: { value: null }, tO: { value: null }, tB: { value: null } });
  private flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  /** The passes still to do for the field being drawn. */
  private work: (() => void)[] = [];
  private centre = { x: NaN, z: NaN };
  private dirty = true;
  private light: RealLight | null = null;
  private clouds = { cover: 0, strength: 0, data: null as Uint8Array | null };
  /** Passes drawn so far (tests, the debug overlay). */
  passes = 0;

  constructor(private renderer: THREE.WebGLRenderer, readonly spec: FieldSpec, noise: THREE.DataTexture) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g);
    this.quad.frustumCulled = false;
    const { px } = spec, H = THREE.HalfFloatType;
    this.h = halfTarget(px, THREE.RedFormat, H);
    this.s = [halfTarget(px, THREE.RedFormat, H), halfTarget(px, THREE.RedFormat, H)];
    this.open = halfTarget(px, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.b = [halfTarget(px >> 2, THREE.RGBAFormat, THREE.UnsignedByteType), halfTarget(px >> 2, THREE.RGBAFormat, THREE.UnsignedByteType)];
    this.field = [halfTarget(px, THREE.RGBAFormat, H), halfTarget(px, THREE.RGBAFormat, H)];
    this.glow = [halfTarget(px >> 1, THREE.RGBAFormat, H), halfTarget(px >> 1, THREE.RGBAFormat, H)];
    this.openMat = quadMat(OPEN_F, { tH: { value: null }, tS: { value: null }, uTexel: { value: 1 / px }, uM: { value: spec.m } }, { DIRS: spec.dirs });
    this.clouds.data = noise.image.data as Uint8Array;
    this.heights.matrixAutoUpdate = this.glows.matrixAutoUpdate = false;
  }

  /** Is there a city to light yet? */
  get tiled() {
    return this.tiles.size > 0;
  }
  /** Draw it all again (the GPU lost it). */
  redraw() {
    this.dirty = true;
    this.work.length = 0;
  }

  /** The size of one texel (m). */
  get texel() {
    return this.spec.m / this.spec.px;
  }

  add(key: string, t: FieldTile) {
    this.remove(key);
    const s: Slot = { roof: null, lamp: null, tree: null };
    if (t.roofs) {
      s.roof = new THREE.Mesh(t.roofs, this.heightMat);
      s.roof.frustumCulled = false;
      this.heights.add(s.roof);
    }
    const inst = (mats: Float32Array | null, mat: THREE.Material) => {
      if (!mats?.length) return null;
      const m = new THREE.InstancedMesh(this.flat, mat, mats.length / 16);
      m.instanceMatrix = new THREE.InstancedBufferAttribute(mats, 16);
      m.frustumCulled = false;
      this.glows.add(m);
      return m;
    };
    s.lamp = inst(t.lamps, this.lampMat);
    s.tree = inst(t.trees, this.shadeMat);
    this.uHead.value.set(...t.head);
    this.tiles.set(key, s);
    this.dirty = true;
  }

  remove(key: string) {
    const s = this.tiles.get(key);
    if (!s) return;
    if (s.roof) this.heights.remove(s.roof);
    for (const m of [s.lamp, s.tree]) if (m) (this.glows.remove(m), m.dispose());
    this.tiles.delete(key);
    this.dirty = true;
  }

  /** New light (graphics/realSky.ts): the shade falls another way. */
  setLight(l: RealLight, o: { overcast: number; cover: number }) {
    const old = this.light?.dir;
    this.light = l;
    if (!old || old.distanceTo(l.dir) > 0.004) this.dirty = true;
    this.clouds.cover = o.cover;
    this.clouds.strength = l.moon ? 0.5 : 0.78 * (1 - o.overcast);
  }

  /** What the materials know of the light besides the field itself: how bright street and walls are, the lamps, the air. */
  static shine(l: RealLight, o: { night: number; overcast: number; haze: number; far: number }) {
    const C = CITY;
    const lum = (c: ArrayLike<number>) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    const up = Math.max(0, l.dir.y), sunE = l.sun.map((v) => v * up), E = [0, 1, 2].map((i) => sunE[i] + l.ambient[i]);
    C.sqOn.value.y = lum(sunE) / Math.max(1e-4, lum(E));
    C.sqOn.value.z = THREE.MathUtils.smoothstep(o.night, 0.3, 0.8);
    // The same greys as the dome's ground (graphics/skyDome.ts), so it can be taken out of the environment map exactly.
    const alb = [0.17, 0.16, 0.145], lamp = [0.094, 0.06, 0.035];
    C.sqGround.value.setRGB(...(alb.map((a, i) => (a * E[i] + lamp[i] * o.night) * l.fill) as [number, number, number]));
    // Façades: pale stone and brick, half of them in the sun, all of them under half a sky.
    const wall = [0.4, 0.37, 0.32], side = Math.sqrt(Math.max(0, 1 - up * up));
    C.sqWalls.value.setRGB(...(wall.map((a, i) => a * (l.sun[i] * (0.32 * side + 0.12 * up) + l.ambient[i] * 0.5) + lamp[i] * 0.35 * o.night) as [number, number, number]));
    C.sqLampCol.value.setRGB(1.85, 1.73, 1.58);
    for (let i = 0; i < AIR_COLUMNS; i++) C.sqAirCol.value[i].fromArray(l.air, i * 3);
    C.sqAirAz.value.copy(l.az);
    C.sqAirDir.value.copy(l.sky);
    // Haze between here and things in line with a low sun lights up.
    const low = Math.max(0, 1 - l.sky.y / 0.6), glow = (l.moon ? 0.05 : 0.14) * low * (1 - 0.8 * o.overcast);
    C.sqAirGlow.value.setRGB(l.sun[0] * glow, l.sun[1] * glow, l.sun[2] * glow);
    C.sqAir.value.set(0.00042 * o.haze, 0.012, o.far * 0.55, o.far * 0.97);
  }

  /** Every frame, before the city is drawn. `drift`: how far the wind has carried the clouds (SkyDome.wind). `now`: draw the whole field at once. */
  update(x: number, z: number, drift: { x: number; y: number }, now = false) {
    const l = this.light;
    if (!l) return;
    this.cloudShade(x, z, drift, l);
    const m = this.spec.m;
    if (!(Math.abs(x - this.centre.x) < m / 8 && Math.abs(z - this.centre.z) < m / 8)) this.dirty = true;
    if (this.dirty && !this.work.length) this.plan(x, z, l);
    if (!this.work.length) return;
    const r = this.renderer, was = r.getRenderTarget(), auto = r.autoClear, alpha = r.getClearAlpha();
    r.autoClear = false;
    r.getClearColor(this.oldClear);
    do {
      this.work.shift()!();
      this.passes++;
    } while (now && this.work.length);
    r.setClearColor(this.oldClear, alpha);
    r.setRenderTarget(was);
    r.autoClear = auto;
  }
  private oldClear = new THREE.Color();

  private draw(mat: THREE.Material, to: THREE.WebGLRenderTarget) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.quad, this.cam);
  }
  private wipe(to: THREE.WebGLRenderTarget) {
    this.renderer.setRenderTarget(to);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
  }

  /** Line up the passes for a field round (x, z). */
  private plan(x: number, z: number, l: RealLight) {
    this.dirty = false;
    const { px, m, strips } = this.spec, e = m / px;
    // Centred on whole texels: the same wall falls on the same texels, so nothing crawls as the map moves on.
    const cx = Math.round(x / e) * e, cz = Math.round(z / e) * e;
    this.centre = { x: cx, z: cz };
    const at = new THREE.Vector4(cx - m / 2, cz - m / 2, 1 / m, 1), flat = Math.hypot(l.dir.x, l.dir.z) || 1, sx = l.dir.x / flat, sz = l.dir.z / flat, slope = l.dir.y / flat;
    const w = this.work;
    w.push(() => {
      this.uMap.value.copy(at);
      this.uSun.value.set(sx, sz, slope, 0);
      this.wipe(this.h);
      this.renderer.render(this.heights, this.cam);
    });
    let from = this.h, k = 0;
    // As far as the tallest roof (~160 m) can throw a shadow, or across the map.
    for (let n = 1; n < px && n * e * slope < 160; n *= 2, k++) {
      const src = from, to = this.s[k & 1], step = n;
      w.push(() => {
        const u = this.sweepMat.uniforms;
        u.tH.value = src.texture;
        u.uStep.value.set((sx * step) / px, (sz * step) / px);
        u.uDrop.value = step * e * slope;
        this.draw(this.sweepMat, to);
      });
      from = to;
    }
    const shade = from;
    for (let i = 0; i < strips; i++)
      w.push(() => {
        const o = this.open, y0 = Math.floor((px * i) / strips), y1 = Math.floor((px * (i + 1)) / strips);
        this.openMat.uniforms.tH.value = this.h.texture;
        this.openMat.uniforms.tS.value = shade.texture;
        o.scissorTest = true;
        o.scissor.set(0, y0, px, y1 - y0);
        this.draw(this.openMat, o);
        o.scissorTest = false;
      });
    w.push(() => {
      this.blurA.uniforms.tA.value = this.open.texture;
      this.blurA.uniforms.uDir.value.set(4 / px, 0);
      this.draw(this.blurA, this.b[0]);
      this.blurB.uniforms.tA.value = this.b[0].texture;
      this.blurB.uniforms.uDir.value.set(0, 4 / px);
      this.draw(this.blurB, this.b[1]);
    });
    w.push(() => {
      this.wipe(this.glow[1]);
      this.renderer.render(this.glows, this.cam);
    });
    w.push(() => {
      const u = this.joinMat.uniforms;
      u.tS.value = shade.texture;
      u.tO.value = this.open.texture;
      u.tB.value = this.b[1].texture;
      this.draw(this.joinMat, this.field[1]);
      this.field.reverse();
      this.glow.reverse();
      CITY.sqField.value = this.field[0].texture;
      CITY.sqGlow.value = this.glow[0].texture;
      CITY.sqMap.value.copy(at);
      CITY.sqSun.value.set(sx, sz, slope, e * 1.5);
    });
  }

  /** The clouds' shadows on the city: a coarse grid round the player, worked out here (the same sum as the sky's shader) and blended across the streets. */
  private cloudShade(x: number, z: number, drift: { x: number; y: number }, l: RealLight) {
    const C = CITY, { cover, strength, data } = this.clouds, half = ((CLOUD_N - 1) * CLOUD_STEP) / 2;
    const ox = Math.round(x / 50) * 50 - half, oz = Math.round(z / 50) * 50 - half;
    C.sqClAt.value.set(ox, oz, 1 / CLOUD_STEP);
    // The ray to the light crosses the clouds' base this far off (not endlessly far for a low sun: its light comes in under them).
    const reach = Math.min(2600, CLOUD_BASE / Math.max(0.05, l.dir.y)), sx = l.dir.x * reach, sz = l.dir.z * reach;
    for (let j = 0; j < CLOUD_N; j++)
      for (let i = 0; i < CLOUD_N; i++) {
        const k = j * CLOUD_N + i;
        const g = data && cover > 0.01 ? cloudGather(data, ox + i * CLOUD_STEP + sx + drift.x, oz + j * CLOUD_STEP + sz + drift.y, cover) : 0;
        C.sqCl.value[k >> 2].setComponent(k & 3, 1 - strength * g);
      }
  }

  /** The exposure unlit things were drawn for (graphics/realCity.ts). */
  static unlit = 1;
  /** The city is drawn next at this exposure (true), or some other scene that shares its materials (false). */
  static drawing(city: boolean, exposure: number) {
    CITY.sqOn.value.x = city ? 1 : 0;
    CITY.sqUnlit.value = city ? CityLight.unlit / exposure : 1;
  }

  dispose() {
    for (const k of [...this.tiles.keys()]) this.remove(k);
    for (const t of [this.h, ...this.s, this.open, ...this.b, ...this.field, ...this.glow]) t.dispose();
    for (const m of [this.heightMat, this.lampMat, this.shadeMat, this.sweepMat, this.openMat, this.blurA, this.blurB, this.joinMat]) m.dispose();
    this.flat.dispose();
    this.quad.geometry.dispose();
    CITY.sqField.value = CITY.sqGlow.value = null;
    CITY.sqMap.value.set(0, 0, 0, 0);
    CITY.sqOn.value.set(0, 0, 0);
  }
}

/** Where clouds gather over a spot (0…1): graphics/skyDome.ts CLOUD_COVER in plain numbers. `data`: the 256 × 256 RGBA noise. */
export function cloudGather(data: Uint8Array, x: number, z: number, cover: number) {
  const S = 256;
  const read = (u: number, v: number, c: number) => {
    const fx = (((u % 1) + 1) % 1) * S - 0.5, fy = (((v % 1) + 1) % 1) * S - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    const at = (i: number, j: number) => data[((((j % S) + S) % S) * S + (((i % S) + S) % S)) * 4 + c] / 255;
    return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  };
  const wx = x + (read(z / 4100, x / 4100, 0) - 0.5) * 1100, wz = z + (read(z / 4100, x / 4100, 1) - 0.5) * 1100;
  let a = read((wx * 0.848 + wz * 0.53) / 16800, (wz * 0.848 - wx * 0.53) / 16800, 0) * 0.6 + read((wx * 0.616 - wz * 0.788) / 5200 + 0.37, (wx * 0.788 + wz * 0.616) / 5200 + 0.37, 1) * 0.4;
  a = Math.min(1, Math.max(0, (a - 0.5) * 2.4 + 0.5));
  const e = 1.02 - cover * 0.88, t = Math.min(1, Math.max(0, (a - (e - 0.17)) / 0.36));
  return t * t * (3 - 2 * t);
}
