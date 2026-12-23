"use client";
// The realistic city's trees. A shape (lib/treeShape.ts) becomes geometry at three levels:
//  - near: trunk, limbs, twigs and two crossed cards of painted leaves at every spray;
//  - middle: trunk, limbs and fewer, bigger cards — also what casts the shadows, leaf by leaf;
//  - far: a dozen cards that turn to the camera on a bare trunk, one draw call for all of a
//    tile's trees whatever their kind, out to the end of the haze.
// The first two follow the player: one instanced mesh a kind, refilled as you move. Neighbouring
// levels melt into each other pixel by pixel, so nothing pops.
//
// Leaves are lit as games light them: normals pointing out from the crown (a volume, not a heap
// of cards), light coming through them when the sun is behind, shade deep inside, edges kept by
// coverage at any distance. They sway branch by branch, thin out where they hang between the
// camera and you, and follow the calendar (lib/season.ts).
import * as THREE from "three";
import type { Season } from "@/lib/season";
import { spread, stream, treeShape, TREE_KINDS, type TreeKind, type TreeShape, type V3 } from "@/lib/treeShape";
import { BARK_PLANE, BARK_ROUGH, leafTexture } from "./leaves";
import type { TreeSpec } from "./quality";
import { after, patchShader, swap } from "./shaders";

/** What every tree shares; RealCity sets them. */
const U = {
  sqTime: { value: 0 }, sqWind: { value: 1 }, sqWet: { value: 0 },
  uLeaves: { value: null as THREE.DataArrayTexture | null },
  uLeafPx: { value: 512 },
  /** autumn, leaves left, spring. */
  uSeason: { value: new THREE.Vector3(0, 1, 0) },
  /** Towards the sun or moon. */
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  /** Who the camera follows: leaves between the two thin out. w: how much (0: nobody). */
  uFocus: { value: new THREE.Vector4(0, 0, 0, 0) },
};
/** The city's clock, wind and rain (world3d.ts WORLD): one set of numbers for everything that moves. */
export function treesShare(w: { time: { value: number }; wind: { value: number }; wet: { value: number } }) {
  (U.sqTime = w.time), (U.sqWind = w.wind), (U.sqWet = w.wet);
}

// ---------------------------------------------------------------- shapes to geometry
type Out = { pos: number[]; nor: number[]; uv: number[]; col: number[]; leaf: number[]; idx: number[] };
const fresh = (): Out => ({ pos: [], nor: [], uv: [], col: [], leaf: [], idx: [] });
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** A round, tapering branch. `flare`: the trunk's foot spreads where it meets the ground. */
function tube(o: Out, pts: V3[], r: [number, number], sides: number, layer: number, flare: boolean) {
  const base = o.pos.length / 3, n = pts.length;
  let len = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const s = unit(cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s);
    if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    const rad = (r[0] + (r[1] - r[0]) * (i / (n - 1))) * (flare && i === 0 ? 1.55 : 1);
    for (let k = 0; k <= sides; k++) {
      const w = (k / sides) * Math.PI * 2, c = Math.cos(w), q = Math.sin(w), m: V3 = [s[0] * c + t[0] * q, s[1] * c + t[1] * q, s[2] * c + t[2] * q];
      o.pos.push(pts[i][0] + m[0] * rad, pts[i][1] + m[1] * rad, pts[i][2] + m[2] * rad);
      o.nor.push(...m);
      o.uv.push((k / sides) * Math.max(1, Math.round(r[0] * 7)), len / 1.5);
      o.col.push(1, 1, 1);
      o.leaf.push(layer, 0, 0, 1);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = base + i * (sides + 1) + k, b = a + sides + 1;
    o.idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
}

/** How a point of the crown is lit: which way it looks, and how much of the sky reaches it. */
function volume(s: TreeShape, p: V3): { n: V3; ao: number } {
  const q: V3 = [p[0] / s.crown.rx, (p[1] - s.crown.y) / s.crown.ry, p[2] / s.crown.rx], d = Math.hypot(...q);
  const n = unit([p[0] / s.crown.rx, ((p[1] - s.crown.y) / s.crown.ry) * 0.62 + 0.3, p[2] / s.crown.rx]);
  const deep = Math.min(1, Math.max(0, (d - 0.3) / 0.6));
  return { n, ao: (0.6 + 0.4 * deep) * (0.84 + 0.16 * Math.min(1, Math.max(0, 0.5 + q[1] * 0.6))) };
}

/** A card of leaves: grows from `p` along `up`, `side` across it. */
function card(o: Out, s: TreeShape, p: V3, up: V3, side: V3, size: number, layer: number, rnd: number, tone: number) {
  const base = o.pos.length / 3, face = unit(cross(side, up));
  for (const [x, y] of [[-0.5, -0.32], [0.5, -0.32], [0.5, 0.68], [-0.5, 0.68]]) {
    const at: V3 = [p[0] + (side[0] * x + up[0] * y) * size, p[1] + (side[1] * x + up[1] * y) * size, p[2] + (side[2] * x + up[2] * y) * size];
    const { n, ao } = volume(s, at), f = face[0] * n[0] + face[1] * n[1] + face[2] * n[2] < 0 ? -0.35 : 0.35;
    o.pos.push(...at);
    o.nor.push(...unit([n[0] + face[0] * f, n[1] + face[1] * f, n[2] + face[2] * f]));
    o.uv.push(x + 0.5, 0.68 - y);
    o.col.push(tone * ao, tone * ao, tone * ao);
    o.leaf.push(layer, rnd, 0.4 + 0.6 * (y + 0.32), 1);
  }
  o.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

const build = (o: Out) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(o.nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute("color", new THREE.Float32BufferAttribute(o.col, 3));
  g.setAttribute("aLeaf", new THREE.Float32BufferAttribute(o.leaf, 4));
  g.setIndex(o.idx);
  g.computeBoundingSphere();
  return g;
};

/** One kind of tree. `level` 0: under your nose; 1: across the street (and every shadow). */
export function treeGeometry(kind: TreeKind, level: 0 | 1): THREE.BufferGeometry {
  const s = treeShape(kind), o = fresh(), layer = TREE_KINDS.indexOf(kind), bark = kind === "plane" ? BARK_PLANE : BARK_ROUGH, R = stream(40 + layer);
  for (const l of s.limbs) {
    if (level && l.level === 2) continue;
    const pts = level ? (l.level ? [l.pts[0], l.pts[Math.floor(l.pts.length / 2)], l.pts[l.pts.length - 1]] : l.pts.filter((_, i) => i % 2 === 0 || i === l.pts.length - 1)) : l.pts;
    tube(o, pts, l.r, level ? (l.level ? 3 : 5) : [8, 5, 3][l.level], bark, l.level === 0);
  }
  if (!level)
    for (const q of s.sprays) {
      const any = unit([R() - 0.5, R() - 0.5, R() - 0.5]), side = unit(cross(q.dir, any)), other = cross(q.dir, side), rnd = R();
      card(o, s, q.p, q.dir, side, q.size, layer, rnd, 0.86 + 0.28 * R());
      card(o, s, q.p, q.dir, other, q.size * 0.94, layer, (rnd * 7.31 + 0.13) % 1, 0.86 + 0.28 * R());
    }
  else {
    const n = kind === "plane" ? 50 : kind === "young" ? 30 : 38, grow = Math.min(2.1, Math.sqrt((s.sprays.length * 1.75) / n));
    for (const q of spread(s, n)) {
      // Facing out of the crown, more or less, so the fewer cards still close it.
      const { n: out } = volume(s, q.p), tilt: V3 = [out[0] + (R() - 0.5) * 0.9, out[1] + (R() - 0.5) * 0.9, out[2] + (R() - 0.5) * 0.9], side = unit(cross(q.dir, unit(tilt)));
      card(o, s, q.p, q.dir, side, q.size * grow, layer, R(), 0.88 + 0.24 * R());
    }
  }
  return build(o);
}

/** How many cards a far tree is drawn with. */
const FAR_CARDS = 11;
/** The far trees' one geometry: cards without a place yet (the shader looks them up by the tree's kind) and a three-sided trunk. */
function farGeometry() {
  const o = fresh();
  for (let i = 0; i < FAR_CARDS; i++) {
    const base = o.pos.length / 3;
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) {
      o.pos.push(x, y, 0);
      o.nor.push(0, 1, 0);
      o.uv.push(x + 0.5, 0.5 - y);
      o.col.push(1, 1, 1);
      o.leaf.push(0, (i * 0.618) % 1, 0.7, i);
    }
    o.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const base = o.pos.length / 3;
  for (const y of [0, 1]) for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    o.pos.push(Math.cos(a), y, Math.sin(a));
    o.nor.push(Math.cos(a), 0, Math.sin(a));
    o.uv.push(k, y * 2);
    o.col.push(1, 1, 1);
    o.leaf.push(BARK_ROUGH, 0, 0, -1);
  }
  for (let k = 0; k < 3; k++) {
    const a = base + k, b = base + ((k + 1) % 3);
    o.idx.push(a, a + 3, b, a + 3, b + 3, b);
  }
  return build(o);
}
/** Where a far tree's cards stand, by kind: middle and size; then each kind's crown and trunk. */
function farTables() {
  const cards: THREE.Vector4[] = [], crowns: THREE.Vector4[] = [], trunks: THREE.Vector4[] = [];
  for (const k of TREE_KINDS) {
    const s = treeShape(k), size = k === "cypress" ? 2.3 : Math.min(3.9, s.crown.rx * 1.02);
    for (const q of spread(s, FAR_CARDS)) {
      // In from the edge by half a card: the card's own leaves reach it.
      const pull = Math.max(0, 1 - (size * 0.33) / Math.max(0.1, s.crown.rx)), pully = Math.max(0, 1 - (size * 0.33) / s.crown.ry);
      cards.push(new THREE.Vector4(q.p[0] * pull, s.crown.y + (q.p[1] - s.crown.y) * pully, q.p[2] * pull, size));
    }
    crowns.push(new THREE.Vector4(s.crown.y, s.crown.rx, s.crown.ry, 0));
    trunks.push(new THREE.Vector4(s.trunkR, s.crown.y, 0, 0));
  }
  return { cards, crowns, trunks };
}

// ---------------------------------------------------------------- shaders
const VERT = /* glsl */ `
attribute vec4 aLeaf;
uniform float sqTime, sqWind; uniform vec3 uSeason;
varying vec4 vLeaf; // uv, layer, its own random number
float sqSpot(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
bool sqGone(float layer, float rnd, float tree) {
  // Leaves come and go tree by tree, spray by spray; the evergreens keep theirs.
  float left = uSeason.y + (tree - 0.5) * 2.2 * uSeason.y * (1.0 - uSeason.y);
  return layer < 1.5 && rnd > left;
}
vec3 sqSway(vec3 p, vec2 root, float flex, float rnd) {
  float ph = dot(root, vec2(0.37, 0.23)), gust = 0.55 + 0.45 * sin(sqTime * 0.45 + dot(root, vec2(0.021, 0.034)));
  float h = max(p.y - 0.6, 0.0), k = 0.0011 * h * h * sqWind * gust;
  p.x += (sin(sqTime * 1.15 + ph) * 0.65 + sin(sqTime * 2.1 + ph * 1.7) * 0.35 + 0.5) * k;
  p.z += (cos(sqTime * 0.95 + ph * 0.8) * 0.65 + 0.25) * k;
  // Each spray on its twig, each leaf on its stalk.
  p += flex * sqWind * gust * (0.055 * sin(sqTime * vec3(2.3, 2.9, 2.1) + rnd * 37.0 + ph) + 0.018 * sin(sqTime * vec3(7.3, 8.1, 6.7) + p.zxy * 5.0));
  return p;
}`;
/** The near and middle trees' own points, in the picture and in the shadow map. */
const BEND = /* glsl */ `
vec2 sqRoot = instanceMatrix[3].xz; float sqTree = sqSpot(sqRoot);
vLeaf = vec4(uv, aLeaf.x, fract(aLeaf.y + sqTree));
transformed = sqSway(transformed, sqRoot, aLeaf.z, aLeaf.y);
if (sqGone(aLeaf.x, vLeaf.w, sqTree)) transformed = vec3(0.0, -4.0, 0.0);`;

/** Cut a leaf out of its card: kept as wide as it is at any distance; `sqCover` is how much of this pixel it covers. */
const CUT = /* glsl */ `
vec4 sqTexel = texture(uLeaves, vLeaf.xyz);
bool sqIsLeaf = vLeaf.z < 3.5; float sqCover = 1.0;
{
  vec2 dx = dFdx(vLeaf.xy) * uLeafPx, dy = dFdy(vLeaf.xy) * uLeafPx;
  float a = sqTexel.a * (1.0 + 0.3 * max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))))), w = max(fwidth(a), 0.02);
  if (sqIsLeaf) sqCover = clamp((a - 0.4) / w + 0.5, 0.0, 1.0);
}`;

/** The city's trees' material. `far`: cards that face the camera, placed by kind. */
function treeMaterial(band: THREE.Vector4, far: ReturnType<typeof farTables> | null, coverage: boolean) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide });
  if (coverage) {
    mat.alphaToCoverage = true;
    // The target's alpha says how mirror-like a wet street is (shaders.ts `mirrored`): a leaf is no mirror, whatever share of the pixel it covers.
    Object.assign(mat, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
  }
  const uBand = { value: band };
  return patchShader(mat, `tree-1${far ? "-far" : ""}${coverage ? "-cover" : ""}`, (sh) => {
    Object.assign(sh.uniforms, U, { uBand });
    if (far) Object.assign(sh.uniforms, { uCards: { value: far.cards }, uCrowns: { value: far.crowns }, uTrunks: { value: far.trunks } });
    let v = after(sh.vertexShader, "common", `${VERT}
uniform vec4 uBand; uniform vec3 uSunDir; varying vec2 vMelt; varying vec3 vTreeW, vWhim; // vWhim: the tree's own random number, height up it, whitewashed?
attribute float aKind;
${far ? `uniform vec4 uCards[${far.cards.length}], uCrowns[${TREE_KINDS.length}], uTrunks[${TREE_KINDS.length}];\nfloat sqShade = 1.0;` : ""}`);
    if (far)
      // Normals come before positions in three.js's vertex shader: place the card first, light it as part of the crown.
      v = after(v, "beginnormal_vertex", `
vec2 sqRoot = instanceMatrix[3].xz; float sqTree = sqSpot(sqRoot);
int sqK = int(mod(aKind + 0.5, 4.0)); vec4 sqC = uCrowns[sqK];
vec3 sqPos = position; float sqLayer = float(sqK);
if (aLeaf.w >= 0.0) {
  vec4 q = uCards[sqK * ${FAR_CARDS} + int(aLeaf.w + 0.5)];
  // The camera's own right and up, seen from the tree (turned and scaled as it is).
  mat3 im = mat3(instanceMatrix); vec3 s2 = vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
  vec3 w = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * position.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * position.y;
  sqPos = q.xyz + (w * im) / sqrt(s2) * q.w;
  vec3 n = vec3(sqPos.x / sqC.y, (sqPos.y - sqC.x) / sqC.z, sqPos.z / sqC.y);
  sqShade = 0.76 + 0.24 * clamp(0.5 + 0.55 * n.y, 0.0, 1.0);
  objectNormal = normalize(n * vec3(1.0, 0.62, 1.0) + vec3(0.0, 0.3, 0.0));
} else {
  sqPos = position * vec3(uTrunks[sqK].x, uTrunks[sqK].y, uTrunks[sqK].x);
  sqLayer = sqK == 0 ? ${BARK_PLANE.toFixed(1)} : ${BARK_ROUGH.toFixed(1)}; sqShade = 0.75;
}`);
    v = after(v, "begin_vertex", far
      ? `transformed = sqSway(sqPos, sqRoot, aLeaf.z, aLeaf.y);
vColor.rgb *= sqShade;
vLeaf = vec4(uv, sqLayer, fract(aLeaf.y + sqTree));
if (aLeaf.w >= 0.0 && sqGone(sqLayer, vLeaf.w, sqTree)) transformed = vec3(0.0, -4.0, 0.0);`
      : BEND);
    // Which level this tree is drawn at, by how far it stands from the camera.
    v = after(v, "project_vertex", `
vTreeW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
{
  float d = distance(cameraPosition, vec3(instanceMatrix[3].x, instanceMatrix[3].y + 4.0, instanceMatrix[3].z));
  vMelt = vec2(uBand.y > 0.0 ? smoothstep(uBand.x, uBand.y, d) : 1.0, smoothstep(uBand.z, uBand.w, d));
  if (vMelt.x <= 0.0 || vMelt.y >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
vWhim = vec3(sqTree, transformed.y, step(3.5, aKind));`);
    // Leaves take their shadow a step towards the sun: their own spray would only speckle them.
    v = after(v, "worldpos_vertex", "#ifdef USE_SHADOWMAP\nworldPosition.xyz += uSunDir * 0.7 * step(vLeaf.z, 3.5);\n#endif");
    sh.vertexShader = v;

    let f = after(sh.fragmentShader, "common", `
uniform highp sampler2DArray uLeaves; uniform float uLeafPx, sqWet; uniform vec3 uSeason; uniform vec4 uFocus;
varying vec4 vLeaf; varying vec2 vMelt; varying vec3 vTreeW, vWhim;
/** An even scatter of thresholds over the pixels: what melts away does it without a pattern. */
float sqGrain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`);
    f = swap(f, "map_fragment", `${CUT}
{
  float g = sqGrain(gl_FragCoord.xy);
  // Nothing hangs in front of the lens, nor between it and you.
  float keep = clamp(distance(vTreeW, cameraPosition) - 2.4, 0.0, 1.0);
  if (uFocus.w > 0.0) {
    vec3 a = vTreeW - cameraPosition, b = uFocus.xyz - cameraPosition; float t = clamp(dot(a, b) / dot(b, b), 0.0, 1.0);
    if (t < 0.97) keep = min(keep, 0.08 + 0.92 * smoothstep(0.7, 2.1, length(a - b * t)));
  }
  if (sqCover ${coverage ? "<= 0.0" : "< 0.5"} || g >= vMelt.x || g < vMelt.y || g > keep) discard;
}
vec3 sqC = sqTexel.rgb;
if (sqIsLeaf) {
  // The colour of the season, each leaf at its own age (its painted hue says which).
  if (vLeaf.z < 1.5) {
    float age = clamp((sqTexel.r / max(sqTexel.g, 0.01) - 0.5) * 2.2, 0.0, 1.0), l = dot(sqTexel.rgb, vec3(0.25, 0.65, 0.1)) / 0.125;
    float turned = clamp(uSeason.x * 2.1 - 0.45 * vWhim.x - 0.35 * vLeaf.w + 0.3 * age - 0.25, 0.0, 1.0) * step(0.001, uSeason.x);
    vec3 gold = mix(vec3(0.34, 0.205, 0.025), vec3(0.215, 0.085, 0.022), clamp(vWhim.x * 0.7 + 0.5 * age + 0.6 * (1.0 - uSeason.y), 0.0, 1.0));
    sqC = mix(sqC, gold * l, turned);
    sqC = mix(sqC, sqC * vec3(1.22, 1.3, 0.8), uSeason.z * 0.8);
  }
} else if (vWhim.z > 0.5) {
  // Lime wash up to the waist, its edge as the brush left it.
  float top = 1.12 + 0.05 * sin(vTreeW.x * 23.0 + vTreeW.z * 19.0) + 0.06 * vWhim.x;
  sqC = mix(sqC, vec3(0.66, 0.65, 0.6) * (0.82 + 0.18 * sqTexel.r / 0.4), 1.0 - smoothstep(top - 0.03, top + 0.02, vWhim.y));
}
diffuseColor.rgb *= sqC * (1.0 - 0.22 * sqWet);
diffuseColor.a = ${coverage ? "sqCover" : "1.0"};`);
    // The crown is a volume: its normals point out of it on both sides of a card.
    f = after(f, "normal_fragment_begin", "if (sqIsLeaf) nonPerturbedNormal = normal = normalize(vNormal);");
    f = swap(f, "roughnessmap_fragment", "float roughnessFactor = sqIsLeaf ? mix(0.72, 0.42, sqWet) : mix(0.92, 0.6, sqWet);");
    // Light through the leaves: a glow when the sun is behind them, the shaded side never black.
    f = after(f, "lights_fragment_begin", `
#if NUM_DIR_LIGHTS > 0
if (sqIsLeaf) {
  float back = max(0.0, 0.35 - 0.65 * dot(geometryNormal, directLight.direction));
  float into = pow(max(0.0, dot(-geometryViewDir, directLight.direction)), 5.0);
  vec3 tint = mix(vec3(1.35, 1.55, 0.55), vec3(1.7, 1.25, 0.5), uSeason.x);
  reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * tint * (RECIPROCAL_PI * (0.8 * back + 1.5 * into));
}
#endif`);
    sh.fragmentShader = f;
  });
}

/** The shadow the middle trees throw: leaf by leaf, moving with them. */
function shadowMaterial() {
  const mat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  return patchShader(mat, "tree-depth-1", (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = after(after(sh.vertexShader, "common", VERT), "begin_vertex", BEND);
    sh.fragmentShader = swap(after(sh.fragmentShader, "common", "uniform highp sampler2DArray uLeaves; uniform float uLeafPx; varying vec4 vLeaf;"), "map_fragment", `${CUT}\nif (sqCover < 0.5) discard;`);
  });
}

// ---------------------------------------------------------------- the trees round you
/** A tile's trees: where they stand (4 × 4 matrices), their tint, their kind (lib/treeShape.ts treeKindAt). */
export type TreeSet = { mats: Float32Array; cols: Float32Array | null; kinds: Uint8Array };
type Slot = TreeSet & { far: THREE.InstancedMesh; x0: number; x1: number; z0: number; z1: number };
/** Refill the near trees after this many metres. */
const STEP_M = 3;

export class Grove {
  readonly group = new THREE.Group();
  private slots = new Map<string, Slot>();
  private near: THREE.InstancedMesh[] = [];
  private mid: THREE.InstancedMesh[] = [];
  private farGeo = farGeometry();
  private farMat: THREE.Material;
  private mats: THREE.Material[] = [];
  private depth = shadowMaterial();
  private at = { x: Infinity, z: Infinity };
  private stale = true;

  constructor(private spec: TreeSpec, o: { msaa: boolean; shadows: boolean; shadowRange: number; anisotropy: number }) {
    const { near, mid } = spec, melt = (d: number) => d * 0.14 + 2;
    U.uLeaves.value = leafTexture(spec.leafPx, Math.min(4, o.anisotropy));
    U.uLeafPx.value = spec.leafPx;
    this.reach = Math.max(mid + melt(mid), o.shadows ? o.shadowRange * 1.7 + 6 : 0) + STEP_M;
    const bandNear = new THREE.Vector4(-2, -1, near - melt(near), near), bandMid = new THREE.Vector4(near ? near - melt(near) : -2, near ? near : -1, mid - melt(mid), mid);
    this.farMat = treeMaterial(new THREE.Vector4(mid - melt(mid), mid, 1e5, 2e5), farTables(), o.msaa);
    const nearMat = near ? treeMaterial(bandNear, null, o.msaa) : null, midMat = treeMaterial(bandMid, null, o.msaa);
    this.mats.push(this.farMat, midMat, ...(nearMat ? [nearMat] : []));
    TREE_KINDS.forEach((k, i) => {
      if (nearMat) this.near.push(this.pool(treeGeometry(k, 0), nearMat, 24, i, false));
      this.mid.push(this.pool(treeGeometry(k, 1), midMat, 96, i, o.shadows));
    });
    this.group.name = "trees";
    this.group.matrixAutoUpdate = false;
  }
  private reach: number;

  private pool(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number, kind: number, shadow: boolean) {
    geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.InstancedMesh(geo, mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false; // they stand all round you
    m.castShadow = shadow;
    m.receiveShadow = true;
    m.customDepthMaterial = this.depth;
    m.matrixAutoUpdate = false;
    m.userData.kind = kind;
    this.group.add(m);
    return m;
  }

  add(key: string, t: TreeSet | null | undefined) {
    this.remove(key);
    const n = t ? t.mats.length / 16 : 0;
    if (!t || !n) return;
    // Its own attributes for the kinds, the shared card geometry otherwise.
    const g = new THREE.BufferGeometry();
    for (const k of ["position", "normal", "uv", "color", "aLeaf"]) g.setAttribute(k, this.farGeo.getAttribute(k));
    g.setIndex(this.farGeo.getIndex());
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 6, 0), 8);
    g.setAttribute("aKind", new THREE.InstancedBufferAttribute(Float32Array.from(t.kinds), 1));
    const far = new THREE.InstancedMesh(g, this.farMat, n);
    far.instanceMatrix = new THREE.InstancedBufferAttribute(t.mats, 16);
    if (t.cols) far.instanceColor = new THREE.InstancedBufferAttribute(t.cols, 3);
    far.receiveShadow = true;
    far.matrixAutoUpdate = false;
    far.computeBoundingSphere();
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 12; i < t.mats.length; i += 16) (x0 = Math.min(x0, t.mats[i])), (x1 = Math.max(x1, t.mats[i])), (z0 = Math.min(z0, t.mats[i + 2])), (z1 = Math.max(z1, t.mats[i + 2]));
    this.slots.set(key, { ...t, far, x0, x1, z0, z1 });
    this.group.add(far);
    this.stale = true;
  }

  remove(key: string) {
    const s = this.slots.get(key);
    if (!s) return;
    this.slots.delete(key);
    this.group.remove(s.far);
    // Only its own attributes: the cards belong to every tile.
    for (const k of ["position", "normal", "uv", "color", "aLeaf"]) s.far.geometry.deleteAttribute(k);
    s.far.geometry.setIndex(null);
    s.far.geometry.dispose();
    s.far.dispose();
    this.stale = true;
  }

  /** The day's look: where the light comes from, the season. */
  light(dir: THREE.Vector3, season: Season) {
    U.uSunDir.value.copy(dir);
    U.uSeason.value.set(season.autumn, season.leaves, season.spring);
  }

  /** Every frame, with the camera and who it follows (null: nobody, as in a free view). */
  update(cam: THREE.Vector3, focus: { x: number; y: number; z: number } | null) {
    if (focus) U.uFocus.value.set(focus.x, focus.y + 0.9, focus.z, 1);
    else U.uFocus.value.w = 0;
    if (!this.stale && Math.hypot(cam.x - this.at.x, cam.z - this.at.z) < STEP_M) return;
    this.stale = false;
    this.at = { x: cam.x, z: cam.z };
    const { reach } = this, close = this.spec.near + STEP_M + 1, lists = [this.near, this.mid].map((l) => l.map((m) => ({ m, n: 0 })));
    // How many of each there are, then room for them, then the trees themselves.
    for (const pass of [0, 1]) {
      for (const s of this.slots.values()) {
        if (s.x0 > cam.x + reach || s.x1 < cam.x - reach || s.z0 > cam.z + reach || s.z1 < cam.z - reach) continue;
        for (let i = 0, k = 0; k < s.kinds.length; i += 16, k++) {
          const dx = s.mats[i + 12] - cam.x, dz = s.mats[i + 14] - cam.z, d2 = dx * dx + dz * dz;
          if (d2 > reach * reach) continue;
          const kind = s.kinds[k] & 3;
          for (const level of d2 < close * close && this.near.length ? [0, 1] : [1]) {
            const l = lists[level][kind];
            if (pass) {
              const { m } = l, j = l.n;
              (m.instanceMatrix.array as Float32Array).set(s.mats.subarray(i, i + 16), j * 16);
              if (s.cols) (m.instanceColor!.array as Float32Array).set(s.cols.subarray(k * 3, k * 3 + 3), j * 3);
              else (m.instanceColor!.array as Float32Array).fill(1, j * 3, j * 3 + 3);
              (m.geometry.getAttribute("aKind").array as Float32Array)[j] = s.kinds[k];
            }
            l.n++;
          }
        }
      }
      if (!pass) {
        lists.forEach((l, li) => l.forEach((q, i) => {
          if (q.n > q.m.instanceMatrix.count) q.m = [this.near, this.mid][li][i] = this.widen(q.m, Math.ceil(q.n * 1.4));
          q.n = 0;
        }));
      }
    }
    for (const l of lists) for (const { m, n } of l) {
      m.count = n;
      for (const a of [m.instanceMatrix, m.instanceColor!, m.geometry.getAttribute("aKind") as THREE.BufferAttribute]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }
  /** The same mesh with room for more trees. */
  private widen(m: THREE.InstancedMesh, cap: number) {
    this.group.remove(m);
    m.dispose();
    return this.pool(m.geometry, m.material as THREE.Material, cap, m.userData.kind, m.castShadow);
  }

  dispose() {
    for (const k of [...this.slots.keys()]) this.remove(k);
    for (const m of [...this.near, ...this.mid]) (m.geometry.dispose(), m.dispose());
    this.farGeo.dispose();
    for (const m of this.mats) m.dispose();
    this.depth.dispose();
    this.group.removeFromParent();
  }
}
