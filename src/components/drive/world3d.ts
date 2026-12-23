"use client";
// Look and feel of the 3D city, in two styles:
//  - "real": physically based materials lit by the physical sky and the light field
//    (graphics/realCity.ts), asphalt, lane markings, street lamps with lit air under them;
//  - "toon": the storybook city — toon shading, pastel walls, lollipop trees.
// What each tier adds (graphics/quality.ts): relief, glossy glass and grime on façades,
// detailed asphalt and slabs that get wet with puddles in the rain, trees in the wind.
// Tile geometry arrives as plain arrays from the build workers (tileMesh.ts) and is only
// wrapped in meshes here: a handful of draw calls per neighbourhood, props instanced.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "@/lib/geo";
import { artFor } from "../art/emoji";
import { ICONS } from "../art/icons";
import { materialDefs, render } from "../art/kit";
import { after, displayReferred, mirrored, patchShader, swap } from "./graphics/shaders";
import { heightToNormal, surfaces } from "./graphics/surfaces";
import type { FieldTile } from "./graphics/cityLight";
import type { TreeSet } from "./graphics/trees";
import { FACADES, FLOOR_M, WINDOW_M, type Footprint, type Label, type PropKind, type Style, type TileArrays } from "./tileMesh";
import { nameLines, oneLine, tradeOf } from "./trades";
import { makeKitTemplates } from "./streetKit3d";

export type Phase = "night" | "dawn" | "day" | "dusk";
export type { Style };

// ---------------------------------------------------------------- the storybook city's light, per phase
// (The realistic city's light is worked out from the sun and the air: graphics/realCity.ts.)
export type Light = { top: string; horizon: string; ground: string; sun: string; sunI: number; hemi: number; hemiSky: string; fog: string; fogNear: number; fogFar: number; elev: number; exposure: number };
export const LIGHT: Record<Phase, Light> = {
  day: { top: "#5aa9ff", horizon: "#cfe9ff", ground: "#9bd27f", sun: "#fff3d6", sunI: 2.4, hemi: 1.1, hemiSky: "#ffffff", fog: "#cfe6ff", fogNear: 160, fogFar: 720, elev: 50, exposure: 1.05 },
  dawn: { top: "#6d7bd8", horizon: "#ffc6a8", ground: "#93c27a", sun: "#ffd2a0", sunI: 1.8, hemi: 0.9, hemiSky: "#ffffff", fog: "#f5cdb8", fogNear: 160, fogFar: 720, elev: 12, exposure: 1.05 },
  dusk: { top: "#4b3f9a", horizon: "#ff9e7a", ground: "#7fae6c", sun: "#ffb27a", sunI: 1.6, hemi: 0.8, hemiSky: "#ffffff", fog: "#e8a690", fogNear: 160, fogFar: 720, elev: 10, exposure: 1.05 },
  night: { top: "#141a4d", horizon: "#4b4a9a", ground: "#4f7d63", sun: "#b9c8ff", sunI: 1.25, hemi: 1.0, hemiSky: "#8a9cff", fog: "#3a3a7a", fogNear: 160, fogFar: 720, elev: 40, exposure: 1.05 },
};

// ---------------------------------------------------------------- textures
let gradient: THREE.DataTexture | null = null;
/** 3-step toon ramp, shared by every toon material. */
export function toonRamp() {
  if (gradient) return gradient;
  const data = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  gradient = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradient.minFilter = gradient.magFilter = THREE.NearestFilter;
  gradient.needsUpdate = true;
  return gradient;
}
export const toon = (o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ gradientMap: toonRamp(), ...o });

const canvas = (w: number, h = w) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return { c, g: c.getContext("2d")! };
};
const tex = (c: HTMLCanvasElement, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

/**
 * Façade: a 4×4 block of window bays (one bay = one texture repeat in tileMesh's UVs, so
 * the texture repeats at ¼). White where the wall is (the vertex colour paints it).
 * `lit`: the emissive mask — warm light in some windows, black elsewhere.
 */
function facade(style: Style, lit: boolean) {
  const S = 256, B = S / 4;
  const { c, g } = canvas(S);
  const r = rng(lit ? 11 : 7);
  g.fillStyle = lit ? "#000" : "#fff";
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      const bx = x * B, by = y * B;
      if (style === "toon") {
        const wx = bx + 16, wy = by + 18, ww = 32, wh = 28;
        if (lit) g.fillStyle = r() < 0.55 ? (r() < 0.5 ? "#ffd37a" : "#ffe9b0") : "#000";
        else g.fillStyle = "#7fa8d8";
        g.fillRect(wx, wy, ww, wh);
        if (!lit) (g.fillStyle = "rgba(255,255,255,.7)"), g.fillRect(wx + 4, wy + 4, 10, 8);
        continue;
      }
      const wx = bx + 15, wy = by + 13, ww = 34, wh = 38;
      if (lit) {
        const on = r() < 0.42;
        g.fillStyle = on ? (r() < 0.6 ? "#ffcf8a" : r() < 0.5 ? "#fff1d0" : "#cfe2ff") : "#000";
        g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        continue;
      }
      // Frame, glass with a sky reflection gradient, a sill, sometimes blinds.
      g.fillStyle = "#d9d6cf";
      g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const grd = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
      grd.addColorStop(0, "#5e7186");
      grd.addColorStop(0.55, "#2f3b48");
      grd.addColorStop(1, "#46566a");
      g.fillStyle = grd;
      g.fillRect(wx, wy, ww, wh);
      if (r() < 0.3) {
        g.fillStyle = "rgba(225,214,190,.85)";
        g.fillRect(wx, wy, ww, wh * (0.25 + r() * 0.5));
      }
      g.fillStyle = "#cfcac0";
      g.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      g.fillStyle = "#bdb8ae";
      g.fillRect(wx - 5, wy + wh + 2, ww + 10, 4);
    }
  const t = tex(c);
  t.repeat.set(0.25, 0.25);
  t.magFilter = style === "toon" ? THREE.NearestFilter : THREE.LinearFilter;
  return t;
}

/**
 * The real style's façades, one layer each in FACADES order (tileMesh.ts): plaster, brick,
 * Tehran's travertine stone, concrete panels, metal cladding, and a ground floor of shop
 * windows. Like `facade`, a 4×4 block of bays per layer. RGB is the picture; alpha says
 * where the vertex colour (the wall's paint) applies — the wall, never the glass, frames or
 * mortar. `lit`: the night mask, windows in the same places as the picture.
 */
function facadeLayers(lit: boolean, S = 256) {
  // Painted in units of a 256 px block, whatever the size it ends up.
  const L = 256, B = L / 4;
  const data = new Uint8Array(S * S * 4 * FACADES.length);
  // Surface (day layers only): per texel normal, roughness and metalness, from a relief
  // painted alongside the picture — R height, G glass, B window frame.
  const surf = lit ? null : new Uint8Array(S * S * 4 * FACADES.length);
  FACADES.forEach((kind, layer) => {
    const { g } = canvas(S);
    const mask = canvas(S);
    const m = mask.g;
    const relief = canvas(S).g;
    for (const q of [g, m, relief]) q.scale(S / L, S / L);
    const r = rng(lit ? 101 + layer : 31 + layer);
    g.fillStyle = lit ? "#000" : "#fff";
    g.fillRect(0, 0, L, L);
    m.fillStyle = "#000";
    m.fillRect(0, 0, L, L);
    relief.fillStyle = "rgb(200,0,0)";
    relief.fillRect(0, 0, L, L);
    /** Relief: `h` height (0–255, wall 200), glass and frame flags. */
    const hp = (x: number, y: number, w: number, h: number, height: number, glass = 0, frame = 0) => {
      relief.fillStyle = `rgb(${height},${glass},${frame})`;
      relief.fillRect(x, y, w, h);
    };
    /** Painted in its own colour, not the wall's (glass, frames, mortar). */
    const own = (x: number, y: number, w: number, h: number, col: string) => {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
      m.fillStyle = "#fff";
      m.fillRect(x, y, w, h);
    };
    if (!lit) {
      // The wall between the windows, around white so the paint colour shows through.
      if (kind === "plaster")
        for (let i = 0; i < 900; i++) {
          const x = r() * L, y = r() * L;
          g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.03})`;
          g.fillRect(x, y, 2, 2);
          hp(x, y, 2, 2, 186 + Math.floor(r() * 24));
        }
      // (Bricks and stone are laid in the shader, at their true size: MASONRY.)
      if (kind === "concrete") {
        for (let y = 0; y < L; y += 32) (g.fillStyle = "rgba(0,0,0,.16)"), g.fillRect(0, y, L, 2), hp(0, y, L, 2, 160);
        for (let x = 0; x < L; x += 64) (g.fillStyle = "rgba(0,0,0,.12)"), g.fillRect(x, 0, 2, L), hp(x, 0, 2, L, 160);
        for (let i = 0; i < 40; i++) (g.fillStyle = `rgba(60,60,60,${0.03 + r() * 0.05})`), g.fillRect(r() * L, r() * L, 3, 10 + r() * 30);
      }
      if (kind === "metal") for (let y = 0; y < L; y += 6) (g.fillStyle = "rgba(0,0,0,.13)"), g.fillRect(0, y, L, 2), hp(0, y, L, 2, 165, 0, 255);
      if (kind === "metal") for (let y = 0; y < L; y += 6) hp(0, y + 2, L, 4, 205, 0, 255);
    }
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        const bx = x * B, by = y * B;
        if (kind === "shopfront") {
          // A shop window under a sign band, a door in every other bay; all lit at night.
          const wx = bx + 4, wy = by + 15, ww = B - 8, wh = B - 17;
          if (lit) {
            g.fillStyle = r() < 0.85 ? "#ffe2a8" : "#cfe2ff";
            g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
            continue;
          }
          own(wx - 2, wy - 2, ww + 4, wh + 2, "#2b2f35");
          hp(wx - 2, wy - 2, ww + 4, wh + 2, 175, 0, 255);
          const grd = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
          grd.addColorStop(0, "#7d93a8");
          grd.addColorStop(0.6, "#3a4756");
          grd.addColorStop(1, "#58697c");
          g.fillStyle = grd;
          g.fillRect(wx, wy, ww, wh);
          hp(wx, wy, ww, wh, 125, 255);
          if (x % 2) own(wx + ww - 18, wy + 4, 14, wh - 4, "#22262b"), hp(wx + ww - 18, wy + 4, 14, wh - 4, 118, 255);
          continue;
        }
        if (kind === "metal") {
          // A strip of high windows, every other floor.
          if (y % 2) continue;
          const wx = bx + 6, wy = by + 10, ww = B - 12, wh = 12;
          if (lit) (g.fillStyle = r() < 0.5 ? "#dfe8ff" : "#000"), g.fillRect(wx, wy, ww, wh);
          else own(wx, wy, ww, wh, "#4a5868"), hp(wx, wy, ww, wh, 150, 255);
          continue;
        }
        const wx = bx + 15, wy = by + 13, ww = 34, wh = 38;
        if (lit) {
          const on = r() < 0.42;
          g.fillStyle = on ? (r() < 0.6 ? "#ffcf8a" : r() < 0.5 ? "#fff1d0" : "#cfe2ff") : "#000";
          g.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          continue;
        }
        // Frame (white on brick and plaster, dark aluminium on stone and concrete), glass, a sill.
        const dark = kind === "stone" || kind === "concrete";
        own(wx - 3, wy - 3, ww + 6, wh + 6, dark ? "#5c636b" : "#e4e0d8");
        hp(wx - 5, wy - 5, ww + 10, wh + 10, 160); // the reveal: the opening is set into the wall
        hp(wx - 3, wy - 3, ww + 6, wh + 6, 150, 0, 255);
        const grd = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
        grd.addColorStop(0, "#5e7186");
        grd.addColorStop(0.55, "#2f3b48");
        grd.addColorStop(1, "#46566a");
        g.fillStyle = grd;
        g.fillRect(wx, wy, ww, wh);
        hp(wx, wy, ww, wh, 105, 255);
        // Set back in the wall: the lintel and one side throw their shade on the glass and the frame.
        const shade = g.createLinearGradient(0, wy - 3, 0, wy + 7);
        shade.addColorStop(0, "rgba(0,0,0,.62)");
        shade.addColorStop(1, "rgba(0,0,0,0)");
        if (r() < 0.3) own(wx, wy, ww, wh * (0.25 + r() * 0.5), "rgba(225,214,190,.95)");
        own(wx + ww / 2 - 1, wy, 2, wh, dark ? "#4a5058" : "#cfcac0");
        hp(wx + ww / 2 - 1, wy, 2, wh, 135, 0, 255);
        g.fillStyle = shade;
        g.fillRect(wx - 3, wy - 3, ww + 6, 10);
        g.fillStyle = "rgba(0,0,0,.3)";
        g.fillRect(wx - 3, wy - 3, 2.5, wh + 6);
        own(wx - 5, wy + wh + 2, ww + 10, 4, kind === "brick" ? "#d8d2c6" : "#bdb8ae");
        hp(wx - 5, wy + wh + 2, ww + 10, 4, 240);
      }
    const rgb = g.getImageData(0, 0, S, S).data, a = m.getImageData(0, 0, S, S).data;
    const off = layer * S * S * 4;
    for (let i = 0; i < S * S; i++) {
      data[off + i * 4] = rgb[i * 4];
      data[off + i * 4 + 1] = rgb[i * 4 + 1];
      data[off + i * 4 + 2] = rgb[i * 4 + 2];
      data[off + i * 4 + 3] = lit ? 255 : 255 - a[i * 4];
    }
    if (surf) {
      const rel = relief.getImageData(0, 0, S, S).data;
      const h = new Float32Array(S * S);
      for (let i = 0; i < S * S; i++) h[i] = rel[i * 4] / 255;
      const n = heightToNormal(h, S, 9);
      const wallRough = { plaster: 0.9, brick: 0.86, stone: 0.5, concrete: 0.92, metal: 0.4, shopfront: 0.85 }[kind];
      const wallMetal = kind === "metal" ? 0.55 : 0;
      for (let i = 0; i < S * S; i++) {
        const glass = rel[i * 4 + 1] > 127, frame = rel[i * 4 + 2] > 127;
        const o = off + i * 4;
        surf[o] = Math.round((n[i * 2] * 0.5 + 0.5) * 255);
        surf[o + 1] = Math.round((n[i * 2 + 1] * 0.5 + 0.5) * 255);
        surf[o + 2] = Math.round((glass ? 0.04 : frame ? 0.42 : wallRough) * 255);
        surf[o + 3] = Math.round((glass ? 0 : frame ? (kind === "stone" || kind === "concrete" || kind === "shopfront" || kind === "metal" ? 0.7 : 0.05) : wallMetal) * 255);
      }
    }
  });
  const t = new THREE.DataArrayTexture(data, S, S, FACADES.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  if (!surf) return { tex: t, surf: null };
  const st = new THREE.DataArrayTexture(surf, S, S, FACADES.length);
  st.wrapS = st.wrapT = THREE.RepeatWrapping;
  st.colorSpace = THREE.NoColorSpace;
  st.minFilter = THREE.LinearMipmapLinearFilter;
  st.magFilter = THREE.LinearFilter;
  st.generateMipmaps = true;
  st.anisotropy = 4;
  st.needsUpdate = true;
  return { tex: t, surf: st };
}

// ---------------------------------------------------------------- shared uniforms
/** Uniforms every city material shares: the clock (wind), how wet the streets are, the wind's strength. */
export const WORLD = { time: { value: 0 }, wet: { value: 0 }, wind: { value: 1 } };

/** What the quality tier allows the materials (graphics/quality.ts Profile). `field`: the realistic city's light field is on (graphics/cityLight.ts): it lights the ground under the lamps. */
export type MaterialOpts = { surfaces: boolean; wind: boolean; lampPools: boolean; anisotropy: number; field?: boolean };
const PLAIN: MaterialOpts = { surfaces: false, wind: false, lampPools: false, anisotropy: 4 };

/**
 * The real walls read their façade from `facadeLayers` by each vertex's `fac` (geometry
 * without it is plaster, layer 0). `map` and `emissiveMap` stay set so three.js keeps the
 * bay UVs and their repeat; the arrays replace what is sampled. With `noise` (the surfaces
 * tier) the façade also gets its relief, glass that reflects the sky, metal frames, grime
 * toward the pavement, large soft weathering, and darkens when it rains.
 */
function wearFacades(mat: THREE.MeshStandardMaterial, noise: THREE.Texture | null, px: number) {
  const base = facadeLayers(false, px), lit = facadeLayers(true);
  mat.userData.textures = [base.tex, lit.tex, ...(base.surf ? [base.surf] : [])];
  const surf = noise ? base.surf : null;
  if (surf) {
    mat.normalMap = mat.map; // only so three.js builds the tangent frame; the array is sampled
    mat.roughness = 1;
    mat.metalness = 1;
    // The window glass mirrors the street (screen-space reflections, where on).
    mirrored(mat, "sqGlass * 0.3");
  }
  return patchShader(mat, surf ? "facade-surf-3" : "facade-layers-2", (sh) => {
    sh.uniforms.facadeMap = { value: base.tex };
    sh.uniforms.facadeLit = { value: lit.tex };
    sh.vertexShader = after(sh.vertexShader, "common", "attribute float fac;\nvarying float vFac;\nvarying vec3 vSqW;");
    sh.vertexShader = after(sh.vertexShader, "uv_vertex", "vFac = fac;");
    sh.vertexShader = after(sh.vertexShader, "project_vertex", "vSqW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    let f = after(sh.fragmentShader, "common", "uniform highp sampler2DArray facadeMap;\nuniform highp sampler2DArray facadeLit;\nvarying float vFac;\nvarying vec3 vSqW;\nvec4 facadeTexel;\nvec2 sqJoint = vec2(0.0);\n" + MASONRY);
    f = swap(f, "map_fragment", `float sqLayer = floor(vFac + 0.5);
facadeTexel = texture(facadeMap, vec3(vMapUv, sqLayer));
diffuseColor.rgb *= facadeTexel.rgb * mix(vec3(1.0), sqMasonry(vMapUv * vec2(${(4 * WINDOW_M).toFixed(1)}, ${(4 * FLOOR_M).toFixed(1)}), sqLayer), facadeTexel.a);` + (surf ? "\nvec4 facadeS = texture(facadeSurf, vec3(vMapUv, sqLayer));" : ""));
    f = swap(f, "color_fragment", "diffuseColor.rgb *= mix(vec3(1.0), vColor, facadeTexel.a);");
    f = swap(f, "emissivemap_fragment", "totalEmissiveRadiance *= texture(facadeLit, vec3(vEmissiveMapUv, floor(vFac + 0.5))).rgb;");
    if (surf) {
      sh.uniforms.facadeSurf = { value: surf };
      sh.uniforms.sqNoise = { value: noise };
      sh.uniforms.sqWet = WORLD.wet;
      f = after(f, "common", "uniform highp sampler2DArray facadeSurf;\nuniform sampler2D sqNoise;\nuniform float sqWet;");
      f = f.replace(
        "diffuseColor.rgb *= mix(vec3(1.0), vColor, facadeTexel.a);",
        `diffuseColor.rgb *= mix(vec3(1.0), vColor, facadeTexel.a);
float sqWall = facadeTexel.a;
float sqN = texture2D(sqNoise, vSqW.xz * 0.011 + vec2(vSqW.y * 0.006, 0.0)).r;
float sqGrime = (1.0 - smoothstep(0.2, 2.8, vSqW.y)) * 0.24 + max(sqN - 0.45, 0.0) * 0.34;
{
  // Rain has run off every sill and left its streaks under the ends.
  vec2 b = fract(vMapUv * 4.0); float run = texture2D(sqNoise, vec2(vMapUv.x * 5.3, vMapUv.y * 0.11)).b;
  sqGrime += 0.34 * smoothstep(0.42, 0.75, run) * smoothstep(0.0, 0.16, b.y) * (1.0 - smoothstep(0.15, 0.19, b.y)) * smoothstep(0.12, 0.2, b.x) * smoothstep(0.88, 0.8, b.x) * step(sqLayer, 3.5);
}
diffuseColor.rgb *= 1.0 - sqWall * (sqGrime + 0.2 * sqWet);`,
      );
      f = swap(f, "roughnessmap_fragment", "float roughnessFactor = mix(facadeS.b, 0.35, sqWet * sqWall * 0.6);");
      f = swap(f, "metalnessmap_fragment", "float metalnessFactor = facadeS.a;");
      f = swap(f, "normal_fragment_maps", "vec3 mapN = vec3(facadeS.xy * 2.0 - 1.0 + sqJoint * facadeTexel.a, 0.0);\nmapN.z = sqrt(max(1e-4, 1.0 - dot(mapN.xy, mapN.xy)));\nnormal = normalize(tbn * mapN);");
      // A room behind every window (interior mapping): see INTERIOR.
      sh.vertexShader = after(sh.vertexShader, "common", "varying vec3 vSqWN;");
      sh.vertexShader = after(sh.vertexShader, "project_vertex", "vSqWN = normalize(mat3(modelMatrix) * objectNormal);");
      f = after(f, "common", "varying vec3 vSqWN;");
      // Before main(): it reads varyings and uniforms declared after <common>.
      f = f.replace("void main() {", `${INTERIOR}\nvoid main() {`);
      f = f.replace("float sqWall = facadeTexel.a;", "float sqWall = facadeTexel.a;\nfloat sqGlass = 0.0; float sqRoomGlow = 1.0;\ndiffuseColor.rgb = sqInterior(diffuseColor.rgb, facadeS, facadeTexel.rgb, sqGlass, sqRoomGlow);");
      f = f.replace(/totalEmissiveRadiance \*= texture\(facadeLit[^;]*;/, (m) => `${m}\ntotalEmissiveRadiance *= sqRoomGlow;`);
    }
    sh.fragmentShader = f;
  });
}

/**
 * What a wall is laid of, at its true size: 21 × 6 cm bricks with sunk joints, travertine
 * slabs with their bedding, the fine sand of render. Worked out per pixel (sharp up close, no
 * texture), fading to its average colour before it could shimmer. `sqJoint`: how the surface
 * leans at a joint. `m`: metres along and up the wall.
 */
const MASONRY = /* glsl */ `
float sqH2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float sqVal(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sqH2(i), sqH2(i + vec2(1.0, 0.0)), f.x), mix(sqH2(i + vec2(0.0, 1.0)), sqH2(i + 1.0), f.x), f.y); }
vec3 sqMasonry(vec2 m, float layer) {
  vec2 w = fwidth(m); float wide = max(w.x, w.y);
  if (layer < 0.5) return vec3(1.0 + (sqVal(m * 38.0) - 0.5) * 0.16 * (1.0 - smoothstep(0.01, 0.03, wide)) + (sqVal(m * vec2(0.9, 0.5)) - 0.5) * 0.12);
  if (layer > 2.5) return vec3(1.0);
  bool brick = layer < 1.5;
  vec2 size = brick ? vec2(0.22, 0.072) : vec2(0.8, 0.4); float gap = brick ? 0.0055 : 0.003;
  vec2 q = m / size; q.x += 0.5 * mod(floor(q.y), 2.0);
  vec2 cell = floor(q), f = (q - cell) * size, d = min(f, size - f);
  float near_ = 1.0 - smoothstep(size.y * 0.16, size.y * 0.42, wide), e = min(d.x, d.y);
  float joint = 1.0 - smoothstep(gap - wide * 0.6, gap + wide * 0.6 + 0.001, e);
  float tone = sqH2(cell + 0.5), v;
  vec2 lean = d.x < d.y ? vec2(f.x < size.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < size.y * 0.5 ? -1.0 : 1.0);
  sqJoint = lean * (1.0 - smoothstep(gap, gap + (brick ? 0.007 : 0.004), e)) * near_ * (brick ? 0.55 : 0.35);
  if (brick) {
    // Some burnt darker, some paler; the fired face a little rough.
    v = 0.8 + 0.3 * tone - 0.22 * step(0.93, tone) + (sqVal(m * 90.0) - 0.5) * 0.14 * near_;
    return mix(vec3(0.945), mix(vec3(v, v * (0.97 + 0.05 * tone), v * 0.98), vec3(0.66, 0.65, 0.63), joint), near_);
  }
  // Travertine: beds of paler and darker stone, small holes along them.
  float bed = sqVal(vec2(m.x * 1.3 + tone * 40.0, m.y * 26.0 + tone * 17.0)), hole = smoothstep(0.72, 0.8, sqVal(vec2(m.x * 24.0, m.y * 95.0))) * (1.0 - smoothstep(0.004, 0.012, wide));
  v = 0.9 + 0.12 * tone + 0.13 * (bed - 0.5) - 0.16 * hole;
  return mix(vec3(0.95), mix(vec3(v, v * 0.99, v * 0.965), vec3(0.5, 0.48, 0.45), joint * 0.8), near_);
}`;

/**
 * The room behind a window, without any geometry (interior mapping, after van Dongen): the
 * view ray goes on through the glass into a box one bay wide, a storey high and ~4 m deep,
 * and whichever of its back wall, side walls, floor or ceiling it meets is what shows —
 * so rooms have depth and shift with the camera. Each room has its own paint, a wood or
 * stone floor, something dark along the back wall, often curtains drawn to the sides;
 * further in is darker. Lit at night (the façade's lit layer), the ceiling glows most.
 * Blinds and frames stay as painted.
 */
/** How deep the rooms behind the windows are (m). */
const ROOM_D = 4;
const INTERIOR = /* glsl */ `
vec3 sqInterior(vec3 base, vec4 surf, vec3 texel, out float glass, out float glow) {
  glass = (1.0 - smoothstep(0.05, 0.12, surf.b)) * (1.0 - smoothstep(0.4, 0.55, dot(texel, vec3(0.3333))));
  glow = 1.0;
  if (glass < 0.01) return base;
  vec3 N = normalize(vSqWN), T = vec3(-N.z, 0.0, N.x);
  vec2 bay = vMapUv * 4.0, cell = floor(bay);
  vec3 p = vec3(bay - cell, 0.0);
  vec3 V = normalize(vSqW - cameraPosition);
  // The ray in room units: the box is 1 × 1 × 1 (${WINDOW_M} m × ${FLOOR_M} m × ${ROOM_D} m).
  vec3 d = vec3(dot(V, T) / ${WINDOW_M.toFixed(2)}, V.y / ${FLOOR_M.toFixed(2)}, max(dot(V, -N), 0.04) / ${ROOM_D.toFixed(2)});
  vec3 tt = vec3(d.x > 0.0 ? (1.0 - p.x) / d.x : p.x / max(-d.x, 1e-5), d.y > 0.0 ? (1.0 - p.y) / d.y : p.y / max(-d.y, 1e-5), 1.0 / d.z);
  float t = min(tt.z, min(tt.x, tt.y));
  vec3 h = p + d * t;
  float r1 = fract(sin(dot(cell + N.xz * 7.13, vec2(12.9898, 78.233))) * 43758.5453), r2 = fract(r1 * 17.31 + 0.13), r3 = fract(r1 * 41.7 + 0.71);
  vec3 paint = mix(vec3(0.64, 0.56, 0.45), vec3(0.5, 0.56, 0.6), r1) * (0.72 + 0.38 * r2);
  vec3 c;
  if (t == tt.z) {
    c = paint;
    // Something along the back wall: a sofa, a cupboard, a desk.
    float w = 0.18 + 0.2 * r3, at = 0.25 + 0.5 * r2;
    if (abs(h.x - at) < w && h.y < 0.22 + 0.35 * step(0.7, r3)) c = mix(vec3(0.16, 0.12, 0.1), vec3(0.3, 0.33, 0.38), r1) ;
  } else if (t == tt.x) c = paint * 0.8;
  else if (d.y < 0.0) c = mix(vec3(0.26, 0.16, 0.09), vec3(0.45, 0.43, 0.4), step(0.55, r2));
  else { c = vec3(0.82, 0.8, 0.77); glow = 1.35; }
  // Curtains, drawn to the sides of the window just inside it.
  vec3 q = p + d * (0.05 / d.z);
  float edge = min(q.x - 0.234, 0.766 - q.x);
  if (r3 > 0.35 && edge < 0.04 + 0.1 * r2 && q.y > 0.18 && q.y < 0.82) c = mix(vec3(0.55, 0.42, 0.3), vec3(0.62, 0.6, 0.55), r1) * (0.8 + 0.2 * sin(q.x * 160.0));
  float dim = 1.0 - 0.55 * clamp(h.z, 0.0, 1.0);
  // Lit at night, each surface glows by how pale it is: bright walls and ceiling, a darker
  // floor, furniture and curtains in silhouette against them.
  glow = mix(1.0, glow * dim * (0.3 + 1.15 * dot(c, vec3(0.3333))), glass);
  return mix(base, c * dim * 0.42, glass);
}`;

/**
 * Leaves within a few metres of the camera aren't drawn (thinning out over the next metre),
 * so a chase camera down a street lined with trees never looks out from inside one.
 */
function clearNearCamera<T extends THREE.Material>(mat: T, r = 3.2) {
  return patchShader(mat, `clear-near-camera-${r}`, (sh) => {
    sh.vertexShader = after(sh.vertexShader, "common", "varying vec3 vNearW;");
    sh.vertexShader = after(sh.vertexShader, "project_vertex", "vec4 nearW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nnearW = instanceMatrix * nearW;\n#endif\nvNearW = (modelMatrix * nearW).xyz;");
    sh.fragmentShader = after(sh.fragmentShader, "common", "varying vec3 vNearW;");
    sh.fragmentShader = after(sh.fragmentShader, "void main() {", `float nearD = distance(vNearW, cameraPosition) - ${r.toFixed(2)};\nif (nearD < 0.0 || (nearD < 1.0 && fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) > nearD)) discard;`);
  });
}

/** Trees sway, each to its own beat (phase from where it stands), leaves flutter; stronger in the rain. */
function windy<T extends THREE.Material>(mat: T) {
  return patchShader(mat, "wind", (sh) => {
    sh.uniforms.sqTime = WORLD.time;
    sh.uniforms.sqWind = WORLD.wind;
    sh.vertexShader = after(sh.vertexShader, "common", "uniform float sqTime;\nuniform float sqWind;");
    sh.vertexShader = after(
      sh.vertexShader,
      "begin_vertex",
      `#ifdef USE_INSTANCING
vec2 sqRoot = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
#else
vec2 sqRoot = vec2(0.0);
#endif
float sqH = max(transformed.y - 2.0, 0.0);
float sqPh = dot(sqRoot, vec2(0.37, 0.23));
transformed.x += (sin(sqTime * 1.4 + sqPh) * 0.6 + sin(sqTime * 2.3 + sqPh * 1.7) * 0.4) * 0.035 * sqH * sqWind;
transformed.z += cos(sqTime * 1.1 + sqPh * 0.8) * 0.025 * sqH * sqWind;
transformed += 0.012 * sqH * sqWind * sin(sqTime * 6.0 + transformed.yzx * 3.0 + sqPh);`,
    );
  });
}

/**
 * Large-scale tone variation (so a park or a roof isn't one flat colour) and the rain: wet
 * surfaces darken and turn glossy. `macro`: world-space frequency of the variation (0: none).
 * `wear` (road paint, with `noise`): the light paint is worn through to the asphalt in
 * patches and where the tyres run, up to this much.
 */
function weathered<T extends THREE.MeshStandardMaterial>(mat: T, noise: THREE.Texture | null, o: { macro?: number; darken: number; rough: number; mirror?: number; wear?: number; grass?: boolean }) {
  const macro = noise && o.macro ? o.macro : 0, wear = noise && o.wear ? o.wear : 0;
  // Wet, it mirrors the street a little (screen-space reflections).
  if (o.mirror) mirrored(mat, `sqWet * ${o.mirror.toFixed(3)}`);
  return patchShader(mat, `weather-${macro}-${o.darken}-${o.rough}-${wear}${o.grass ? "-grass" : ""}`, (sh) => {
    sh.uniforms.sqWet = WORLD.wet;
    let v = sh.vertexShader, f = sh.fragmentShader;
    f = after(f, "common", "uniform float sqWet;");
    if (macro || wear) {
      sh.uniforms.sqNoise = { value: noise };
      v = after(v, "common", "varying vec3 vSqW;");
      v = after(v, "project_vertex", "vec4 sqW4 = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nsqW4 = instanceMatrix * sqW4;\n#endif\nvSqW = (modelMatrix * sqW4).xyz;");
      f = after(f, "common", "uniform sampler2D sqNoise;\nvarying vec3 vSqW;");
    }
    if (macro) f = after(f, "color_fragment", `diffuseColor.rgb *= 0.84 + 0.32 * texture2D(sqNoise, vSqW.xz * ${macro.toFixed(4)}).r;`);
    if (macro && o.grass)
      // Where the ground is green it's grass: blades light and dark, tufts, patches gone dry.
      f = after(
        f,
        "color_fragment",
        `{
  float g = clamp((diffuseColor.g - max(diffuseColor.r * 0.98, diffuseColor.b)) * 26.0, 0.0, 1.0), far = smoothstep(18.0, 70.0, distance(vSqW, cameraPosition));
  float fine = texture2D(sqNoise, vSqW.xz * 1.9).b, tuft = texture2D(sqNoise, vSqW.zx * 0.43).g, dry = texture2D(sqNoise, vSqW.xz * 0.045 + 0.3).r;
  diffuseColor.rgb *= mix(1.0, 0.42 + 0.72 * fine + 0.46 * tuft, g * (1.0 - 0.75 * far));
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.5, 1.12, 0.85), g * smoothstep(0.5, 0.75, dry) * 0.75);
}`,
      );
    if (wear)
      f = after(
        f,
        "color_fragment",
        `{
  // Only the paint wears (white and yellow; the iron of a manhole cover doesn't): broad
  // scuffed patches, and a fine crazing where the paint has flaked off.
  float sqPaint = smoothstep(0.2, 0.45, max(diffuseColor.r, diffuseColor.g));
  float sqBroad = texture2D(sqNoise, vSqW.xz * 0.09).g, sqFine = texture2D(sqNoise, vSqW.xz * 1.3 + 0.37).b;
  float sqWorn = clamp(smoothstep(0.5, 0.72, sqBroad) * 0.8 + smoothstep(0.55, 0.75, sqFine) * 0.55, 0.0, 1.0) * ${wear.toFixed(3)} * sqPaint;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.1, 0.102), sqWorn);
}`,
      );
    f = after(f, "color_fragment", `diffuseColor.rgb *= 1.0 - sqWet * ${o.darken.toFixed(3)};`);
    f = after(f, "roughnessmap_fragment", `roughnessFactor = mix(roughnessFactor, ${o.rough.toFixed(3)}, sqWet);`);
    sh.vertexShader = v;
    sh.fragmentShader = f;
  });
}

/**
 * Asphalt and pavements in detail: world-planar asphalt (aggregate, cracks, patches) on the
 * dark surfaces and 50 cm slabs on the light ones (the vertex colour tells them apart),
 * large-scale wear, and in the rain a wet sheen with puddles that mirror the sky.
 */
function streetSurface(mat: THREE.MeshStandardMaterial, s: { asphalt: THREE.Texture; paving: THREE.Texture; noise: THREE.Texture }) {
  return patchShader(mat, "street-surface-1", (sh) => {
    Object.assign(sh.uniforms, { sqAsph: { value: s.asphalt }, sqPave: { value: s.paving }, sqNoise: { value: s.noise }, sqWet: WORLD.wet });
    sh.vertexShader = after(sh.vertexShader, "common", "varying vec3 vSqW;");
    sh.vertexShader = after(sh.vertexShader, "project_vertex", "vSqW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    let f = after(sh.fragmentShader, "common", "uniform sampler2D sqAsph;\nuniform sampler2D sqPave;\nuniform sampler2D sqNoise;\nuniform float sqWet;\nvarying vec3 vSqW;");
    f = after(
      f,
      "color_fragment",
      `float sqLum = dot(vColor, vec3(0.2126, 0.7152, 0.0722));
float sqPaved = smoothstep(0.16, 0.3, sqLum);
vec4 sqS = mix(texture2D(sqAsph, vSqW.xz * 0.25), texture2D(sqPave, vSqW.xz * 0.5), sqPaved);
vec4 sqN = texture2D(sqNoise, vSqW.xz * 0.019);
diffuseColor.rgb *= sqS.a * 2.0 * (0.86 + 0.28 * sqN.r);
float sqPud = smoothstep(0.62, 0.68, sqN.g + (sqS.a - 0.5) * 0.15) * sqWet * (1.0 - 0.7 * sqPaved);
diffuseColor.rgb *= 1.0 - sqWet * 0.42 - sqPud * 0.15;`,
    );
    f = swap(f, "roughnessmap_fragment", "float roughnessFactor = sqS.b * (0.92 + 0.16 * sqN.b);\nroughnessFactor = mix(roughnessFactor, 0.3, sqWet * 0.8);\nroughnessFactor = mix(roughnessFactor, 0.06, sqPud);");
    f = after(
      f,
      "normal_fragment_maps",
      `vec3 sqUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
vec3 sqTx = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), sqTz = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
vec2 sqD = sqS.xy * 2.0 - 1.0;
vec3 sqP = normalize(sqTx * sqD.x + sqTz * sqD.y + sqUp * sqrt(max(1e-4, 1.0 - dot(sqD, sqD))));
normal = normalize(mix(normal, sqP, smoothstep(0.8, 0.95, dot(normal, sqUp)) * (1.0 - sqPud)));`,
    );
    sh.fragmentShader = f;
  });
}
/** How mirror-like the street is, wet: a sheen everywhere (less on paving slabs), a near mirror in the puddles. */
const STREET_MIRROR = "sqWet * 0.42 * (1.0 - 0.5 * sqPaved) + sqPud * 0.5";

/**
 * Stains on the asphalt (tileMesh's decals layer: oil, tyre rubber, patched trenches): the
 * vertex colour, at the opacity each vertex carries in `fac`, laid over the street without
 * touching the alpha channel — that holds how mirror-like the wet street under it is
 * (screen-space reflections). Oil is a little glossy; in the rain it all darkens with the road.
 */
function decalMaterial(mat: THREE.MeshStandardMaterial) {
  mat.blending = THREE.CustomBlending;
  mat.blendSrc = THREE.SrcAlphaFactor;
  mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = THREE.ZeroFactor;
  mat.blendDstAlpha = THREE.OneFactor;
  patchShader(mat, "decal-alpha", (sh) => {
    sh.vertexShader = after(sh.vertexShader, "common", "attribute float fac;\nvarying float vSqA;");
    sh.vertexShader = after(sh.vertexShader, "begin_vertex", "vSqA = fac;");
    sh.fragmentShader = after(sh.fragmentShader, "common", "varying float vSqA;");
    sh.fragmentShader = after(sh.fragmentShader, "color_fragment", "diffuseColor.a *= vSqA;");
  });
  return weathered(mat, null, { darken: 0.3, rough: 0.12 });
}

/**
 * The painted glow under the lamps, against the real lights (nightLights.ts): `near` how
 * much of it goes within the real lights' reach of the camera (they light that ground
 * themselves — both would double it), `far` the fog's far end, where it fades out with
 * everything else (an additive glow can't take the fog's colour, so it fades instead).
 */
export const POOLS = { near: { value: 0 }, far: { value: 900 } };
function poolFade<T extends THREE.Material>(mat: T) {
  return patchShader(mat, "pool-fade", (sh) => {
    sh.uniforms.sqPoolNear = POOLS.near;
    sh.uniforms.sqPoolFar = POOLS.far;
    sh.vertexShader = after(sh.vertexShader, "common", "varying vec3 vSqPW;");
    sh.vertexShader = after(sh.vertexShader, "project_vertex", "vec4 sqPW = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nsqPW = instanceMatrix * sqPW;\n#endif\nvSqPW = (modelMatrix * sqPW).xyz;");
    sh.fragmentShader = after(sh.fragmentShader, "common", "uniform float sqPoolNear;\nuniform float sqPoolFar;\nvarying vec3 vSqPW;");
    sh.fragmentShader = after(sh.fragmentShader, "dithering_fragment", "{ float d = distance(vSqPW, cameraPosition); gl_FragColor.a *= mix(1.0 - sqPoolNear, 1.0, smoothstep(45.0, 95.0, d)) * (1.0 - smoothstep(sqPoolFar * 0.45, sqPoolFar, d)); }");
  });
}

/** How far down a lamp's light reaches (m), and how wide it is there: the cone of lit air under it. */
const LAMP_H = 6.35, LAMP_CONE_R = 3.9;
/** A lamp's colour, by the street it stands in: the same half-sodium, half-white-LED mix the light field lights the ground with (graphics/cityLight.ts LAMP_V). `p`: a GLSL vec2, where it stands. */
const LAMP_TINT = (p: string) => `(fract(sin(dot(floor(${p} / 140.0), vec2(12.9898, 78.233))) * 43758.5453) < 0.62 ? vec3(1.0, 0.66, 0.34) : vec3(1.0, 0.93, 0.8))`;
/** Lit air under the street lamps (thicker in rain and haze: WORLD.air): soft cones, one draw call a tile. */
export const LAMPS = { air: { value: 1 }, far: { value: 900 }, on: { value: 0 } };
function lampAir() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    // The alpha channel says how mirror-like the street is (screen-space reflections): left alone.
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { uAir: LAMPS.air, uFar: LAMPS.far, uOn: LAMPS.on },
    vertexShader: /* glsl */ `uniform float uFar, uAir, uOn; varying vec3 vN, vV; varying float vH; varying vec3 vC;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vH = clamp(position.y / ${LAMP_H.toFixed(2)}, 0.0, 1.0);
  vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vec4 mv = viewMatrix * w; vV = mv.xyz;
  float d = length(mv.xyz);
  // A far one is thin haze over the street, a very far one nothing: the lamps themselves still show.
  vC = ${LAMP_TINT("(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz")} * uOn * uAir * 0.085 * (1.0 - smoothstep(uFar * 0.25, uFar * 0.7, d));
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `varying vec3 vN, vV; varying float vH; varying vec3 vC;
void main() {
  float rim = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
  gl_FragColor = vec4(vC * rim * (0.05 + 0.95 * vH * vH * vH), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
/** Every lamp of a tile as a point of light, for where the lamps themselves are too small to draw: strings of lights down the streets. */
function lampSparks() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    uniforms: { uFar: LAMPS.far, uOn: LAMPS.on, uPx: { value: 1 } },
    vertexShader: /* glsl */ `uniform float uFar, uOn, uPx; varying vec3 vC;
void main() {
  vec4 mv = viewMatrix * modelMatrix * vec4(position, 1.0);
  float d = length(mv.xyz);
  vC = ${LAMP_TINT("(modelMatrix * vec4(position, 1.0)).xz")} * uOn * 5.0 * smoothstep(60.0, 200.0, d) * exp(-d / (uFar * 0.9));
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPx * 420.0 / max(d, 1.0), 1.5 * uPx, 4.0 * uPx);
}`,
    fragmentShader: /* glsl */ `varying vec3 vC;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vC * smoothstep(1.0, 0.0, r), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}
/** A lamp head's own glow takes its street's colour at night. */
const lampTinted = <T extends THREE.Material>(mat: T) =>
  patchShader(mat, "lamp-tint", (sh) => {
    sh.uniforms.uOn = LAMPS.on;
    sh.vertexShader = after(sh.vertexShader, "common", "varying vec3 vLampC;");
    sh.vertexShader = after(sh.vertexShader, "project_vertex", `vLampC = vec3(1.0);\n#ifdef USE_INSTANCING\nvLampC = ${LAMP_TINT("(modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz")};\n#endif`);
    sh.fragmentShader = after(sh.fragmentShader, "common", "varying vec3 vLampC;\nuniform float uOn;");
    sh.fragmentShader = after(sh.fragmentShader, "color_fragment", "diffuseColor.rgb *= mix(vec3(1.0), vLampC, uOn);");
  });

/** A soft round glow for the light under a street lamp at night. */
function poolTexture() {
  const S = 128;
  const { c, g } = canvas(S);
  const grd = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  for (let i = 0; i <= 8; i++) grd.addColorStop(i / 8, `rgba(255,255,255,${Math.pow(1 - i / 8, 1.7).toFixed(3)})`);
  g.fillStyle = grd;
  g.fillRect(0, 0, S, S);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Glass curtain wall: panels and mullions; lit panels at night. */
function curtain(lit: boolean) {
  const S = 256, B = S / 4;
  const { c, g } = canvas(S);
  const r = rng(lit ? 5 : 3);
  g.fillStyle = lit ? "#000" : "#e8eef4";
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < 4; y++)
    for (let x = 0; x < 4; x++) {
      if (lit) {
        // Office lights: a few panes, and never the whole pane (blinds, desks, frames).
        g.fillStyle = r() < 0.28 ? (r() < 0.5 ? "#a8916a" : "#7f8ea8") : "#000";
        g.fillRect(x * B + 8, y * B + 10, B - 16, B - 22);
        continue;
      }
      const shade = 150 + Math.floor(r() * 50);
      g.fillStyle = `rgb(${shade - 20},${shade},${shade + 18})`;
      g.fillRect(x * B + 3, y * B + 3, B - 6, B - 6);
    }
  const t = tex(c);
  t.repeat.set(0.25, 0.25);
  return t;
}

/** Asphalt / ground grain: soft noise around white, so it only darkens the vertex colour. */
function grain(lo: number, speckle: number, seed: number) {
  const S = 256;
  const { c, g } = canvas(S);
  const img = g.createImageData(S, S);
  const r = rng(seed);
  for (let i = 0; i < S * S; i++) {
    let v = lo + (1 - lo) * r();
    if (r() < speckle) v *= 0.7;
    const b = Math.round(v * 255);
    img.data.set([b, b, b, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  // Blur a touch so it reads as texture, not static.
  g.globalAlpha = 0.5;
  g.drawImage(c, 1, 0);
  g.drawImage(c, 0, 1);
  return tex(c);
}

// ---------------------------------------------------------------- materials
export type Materials = ReturnType<typeof makeMaterials>;
export function makeMaterials(style: Style, opts: MaterialOpts = PLAIN) {
  const off = (f: number) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
  // The glow under each street lamp at night (both styles); invisible by day. Where the light field lights the ground, lit air instead.
  const field = style === "real" && !!opts.field;
  const pool: THREE.Material = field ? lampAir() : poolFade(new THREE.MeshBasicMaterial({ map: poolTexture(), color: "#ffc27a", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, ...off(-4) }));
  if (style === "toon") {
    const trees = clearNearCamera(toon({ vertexColors: true }));
    const m = {
      walls: toon({ map: facade("toon", false), vertexColors: true, emissiveMap: facade("toon", true), emissive: new THREE.Color("#ffcf6b"), emissiveIntensity: 0 }),
      glass: toon({ map: facade("toon", false), vertexColors: true }),
      roofs: toon({ vertexColors: true, side: THREE.DoubleSide }),
      roads: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...off(-2) }),
      marks: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...off(-3) }),
      ground: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...off(-1) }),
      water: new THREE.MeshPhongMaterial({ color: "#52b8ef", side: THREE.DoubleSide, shininess: 90, specular: new THREE.Color("#ffffff"), transparent: true, opacity: 0.92, ...off(-1) }),
      trees: opts.wind ? windy(trees) : trees,
      props: toon({ vertexColors: true }),
      glow: new THREE.MeshBasicMaterial({ color: "#fff2c0" }),
      pool,
      // (The storybook city has no stains on its streets; the layer is never built for it.)
      decals: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false }),
      sparks: null as THREE.ShaderMaterial | null,
    };
    return withDispose(m, { pools: opts.lampPools, field, release: () => {} });
  }
  const s = opts.surfaces ? surfaces(opts.anisotropy) : null;
  const noise = s?.noise ?? null;
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const m = {
    walls: wearFacades(std({ map: facade("real", false), vertexColors: true, roughness: 0.86, metalness: 0, emissiveMap: facade("real", true), emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 0 }), noise, s && opts.anisotropy >= 8 ? 512 : 256),
    // Curtain walls mirror the city around them (screen-space reflections, where on).
    glass: mirrored(weathered(std({ map: curtain(false), vertexColors: true, roughness: s ? 0.06 : 0.12, metalness: s ? 0.6 : 0.75, emissiveMap: curtain(true), emissive: new THREE.Color("#ffe6b8"), emissiveIntensity: 0, envMapIntensity: s ? 1.35 : 1.2 }), null, { darken: 0.05, rough: 0.04 }), "0.42"),
    roofs: weathered(std({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), noise, { macro: 0.03, darken: 0.3, rough: 0.4 }),
    roads: s
      ? mirrored(streetSurface(std({ vertexColors: true, roughness: 1, side: THREE.DoubleSide, ...off(-2) }), s), STREET_MIRROR)
      : std({ vertexColors: true, map: grain(0.8, 0.06, 21), roughness: 0.93, side: THREE.DoubleSide, ...off(-2) }),
    marks: weathered(std({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, ...off(-3) }), noise, { darken: 0.25, rough: 0.22, mirror: 0.22, wear: 0.75 }),
    ground: weathered(std({ vertexColors: true, map: grain(0.78, 0.02, 33), roughness: 1, side: THREE.DoubleSide, ...off(-1) }), noise, { macro: 0.012, darken: 0.32, rough: 0.6, grass: true }),
    water: std({ color: "#2f5f7c", roughness: 0.06, metalness: 0.35, side: THREE.DoubleSide, transparent: true, opacity: 0.94, ...off(-1) }),
    // (Its trees are graphics/trees.ts's.)
    trees: null as THREE.Material | null,
    props: weathered(std({ vertexColors: true, roughness: 0.55, metalness: 0.35 }), null, { darken: 0.15, rough: 0.25 }),
    glow: field ? lampTinted(new THREE.MeshBasicMaterial({ color: "#6b6150" })) : new THREE.MeshBasicMaterial({ color: "#6b6150" }),
    pool,
    sparks: field ? lampSparks() : null,
    decals: decalMaterial(std({ vertexColors: true, roughness: 0.38, metalness: 0, transparent: true, depthWrite: false, ...off(-2.5) })),
  };
  return withDispose(m, { pools: opts.lampPools || field, field, release: () => s?.release() });
}

function withDispose<T extends Record<string, THREE.Material | null>>(m: T, extra: { pools: boolean; field: boolean; release: () => void }) {
  return {
    ...m,
    /** Lamps throw light pools at night. */
    pools: extra.pools,
    /** The light field lights the streets (graphics/cityLight.ts): `pool` is the lit air under a lamp. */
    field: extra.field,
    dispose() {
      for (const mat of Object.values(m)) {
        if (!mat) continue;
        const s = mat as THREE.MeshStandardMaterial;
        s.map?.dispose();
        s.emissiveMap?.dispose();
        for (const tex of (s.userData.textures as THREE.Texture[] | undefined) ?? []) tex.dispose();
        mat.dispose();
      }
      extra.release();
    },
  };
}

/** Lit windows, street lamps and the light they throw: 0 by day, 1 at night. */
export function setNight(mats: Materials, style: Style, night: number) {
  mats.walls.emissiveIntensity = night * (style === "real" ? 1.6 : 1.1);
  if ("emissiveIntensity" in mats.glass) mats.glass.emissiveIntensity = night * 0.9;
  // Lamp heads glow brighter than white at night (the HDR pipeline blooms them).
  mats.glow.color.set(night > 0.3 ? (mats.field ? "#ffffff" : "#ffd58a") : style === "real" ? "#6b6150" : "#fff2c0");
  if (night > 0.3) mats.glow.color.multiplyScalar(1 + (mats.field ? 6 : 3) * night);
  LAMPS.on.value = THREE.MathUtils.smoothstep(night, 0.3, 0.8);
  if (mats.sparks) mats.sparks.visible = LAMPS.on.value > 0.01;
  mats.pool.opacity = Math.max(0, Math.min(1, (night - 0.3) / 0.6)) * (style === "real" ? 0.6 : 0.4);
  mats.pool.visible = mats.pool.opacity > 0.001;
}

// ---------------------------------------------------------------- sky
/** The storybook city's sky: a gradient dome with a soft sun, and stars at night. (The realistic one: graphics/skyDome.ts.) */
function gradientSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.4, 0.5, -0.6).normalize() }, sunCol: { value: new THREE.Color() }, stars: { value: 0 }, sunSize: { value: 600 } },
    vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform float stars; uniform float sunSize; varying vec3 vDir;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
      void main(){
        float h = clamp(vDir.y, 0.0, 1.0);
        vec3 c = mix(horizon, top, pow(h, 0.6));
        float s = max(dot(vDir, sunDir), 0.0);
        c += sunCol * (pow(s, sunSize) * 1.5 + pow(s, 12.0) * 0.25);
        vec3 g = floor(vDir * 260.0);
        float st = step(0.9965, hash(g)) * stars * smoothstep(0.05, 0.4, vDir.y);
        c += vec3(st);
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/** What the storybook sky needs for one moment: the (blended) light table, where the sun is, how dark and how grey it is. */
export type SkyState = { L: Light; sunDir: THREE.Vector3; night: number; overcast: number };

/** The storybook city's sky dome. `apply(state)` repaints it for the time of day and weather. */
export function makeSkySystem(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const grad = gradientSky();
  displayReferred(grad.mat, true);
  // The sky first, then the mountain skyline (renderOrder −1, skyline.ts), then the city.
  grad.mesh.renderOrder = -2;
  scene.add(grad.mesh);
  return {
    apply({ L, sunDir, night, overcast }: SkyState) {
      const u = grad.mat.uniforms;
      u.top.value.set(L.top);
      u.horizon.value.set(L.horizon);
      u.sunCol.value.set(L.sun);
      u.sunDir.value.copy(sunDir);
      u.stars.value = (Math.max(0, night - 0.6) / 0.4) * (1 - overcast);
      renderer.toneMappingExposure = L.exposure;
    },
    follow(p: THREE.Vector3) {
      grad.mesh.position.copy(p);
    },
    dispose() {
      grad.mat.dispose();
      grad.mesh.geometry.dispose();
    },
  };
}

export function makeClouds(n: number) {
  const group = new THREE.Group();
  const mat = toon({ color: "#ffffff", transparent: true, opacity: 0.95 });
  const parts: THREE.BufferGeometry[] = [];
  const r = rng(99);
  for (let k = 0; k < 5; k++) {
    const g = new THREE.IcosahedronGeometry(8 + r() * 6, 1);
    g.translate((k - 2) * 9 + r() * 4, r() * 4, r() * 6);
    parts.push(g.index ? g.toNonIndexed() : g);
  }
  const puff = mergeGeometries(parts, false)!;
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(puff, mat);
    m.position.set((r() - 0.5) * 1400, 140 + r() * 80, (r() - 0.5) * 1400);
    m.scale.setScalar(0.7 + r() * 0.9);
    m.userData.speed = 1.5 + r() * 2;
    group.add(m);
  }
  return { group, mat, geo: puff };
}

// ---------------------------------------------------------------- street furniture
/** Paint every vertex one colour and drop index/uv so pieces merge cleanly. */
export function paint(g: THREE.BufferGeometry, c: string) {
  const col = new THREE.Color(c);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  const out = g.index ? g.toNonIndexed() : g;
  out.deleteAttribute("uv");
  return out;
}
const at = (g: THREE.BufferGeometry, x: number, y: number, z: number) => (g.translate(x, y, z), g);

/** The lit air under a lamp head that hangs at (x, z) from its pole: an open cone down to the street. */
const lampCone = (x: number, z: number) => new THREE.CylinderGeometry(0.16, LAMP_CONE_R, LAMP_H, 20, 1, true).translate(x, LAMP_H / 2, z).deleteAttribute("uv") as THREE.BufferGeometry;

export type Templates = ReturnType<typeof makeTemplates>;
/**
 * One geometry per kind of prop, shared by every tile's instanced meshes.
 */
export function makeTemplates(style: Style, field = false) {
  const real = style === "real";
  // The storybook city's lollipop; the realistic one's trees are graphics/trees.ts's.
  const tree = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.22, 0.32, 2.4, 6), 0, 1.2, 0), "#b98a62"),
    paint(at(new THREE.IcosahedronGeometry(1.9, 1), 0, 3.6, 0), "#ffffff"),
    paint(at(new THREE.IcosahedronGeometry(1.25, 1), 0.3, 5.0, 0.2), "#f4fff0"),
  ])!;
  const metal = real ? "#4a4f55" : "#5b6080";
  // Lamps: pole on the pavement, arm reaching out over the street (+z), glowing head.
  const lamp = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.07, 0.11, 6.6, 6), 0, 3.3, 0), metal),
    paint(at(new THREE.BoxGeometry(0.09, 0.09, 1.7), 0, 6.55, 0.8), metal),
    paint(at(new THREE.BoxGeometry(0.42, 0.14, 0.62), 0, 6.5, 1.6), metal),
  ])!;
  const lampHead = paint(at(new THREE.BoxGeometry(0.34, 0.05, 0.52), 0, 6.41, 1.6), "#ffffff");
  // Where its light lands at night: a flat patch under the head, reaching a little into the street.
  const pool = field ? lampCone(0, 1.6) : new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(0, 0.3, 2.0);
  // Traffic light: a pole and a head facing the road (+z); its three lamps are separate
  // (white, tinted per light by paintSignals) so they can show the phase.
  const signal = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 6), 0, 1.8, 0), "#3a3d42"),
    paint(at(new THREE.BoxGeometry(0.36, 1.05, 0.3), 0, 3.95, 0), "#25272b"),
  ])!;
  const signalLamps = [4.28, 3.95, 3.62].map((y) => paint(at(new THREE.BoxGeometry(0.2, 0.2, 0.05), 0, y, 0.17), "#ffffff"));
  // Bus shelter: open toward the road (−z), back panel and roof.
  const bus = mergeGeometries([
    paint(at(new THREE.BoxGeometry(3.2, 0.1, 1.5), 0, 2.45, 0), real ? "#5d636b" : "#ff7a59"),
    paint(at(new THREE.BoxGeometry(3.2, 2.2, 0.06), 0, 1.3, 0.7), real ? "#9fb6c4" : "#bfe8ff"),
    paint(at(new THREE.BoxGeometry(0.08, 2.4, 0.08), -1.55, 1.2, -0.65), metal),
    paint(at(new THREE.BoxGeometry(0.08, 2.4, 0.08), 1.55, 1.2, -0.65), metal),
    paint(at(new THREE.BoxGeometry(2.2, 0.08, 0.45), 0, 0.5, 0.4), "#7a5a3a"),
    paint(at(new THREE.BoxGeometry(0.5, 0.5, 0.06), 1.1, 2.75, -0.7), "#2e7dd1"),
  ])!;
  // Park bench, seat facing the road (+z).
  const wood = real ? "#8a6a48" : "#c98a52";
  const bench = mergeGeometries([
    paint(at(new THREE.BoxGeometry(1.7, 0.06, 0.42), 0, 0.45, 0), wood),
    paint(at(new THREE.BoxGeometry(1.7, 0.36, 0.05), 0, 0.72, -0.2), wood),
    paint(at(new THREE.BoxGeometry(0.06, 0.45, 0.4), -0.75, 0.22, 0), metal),
    paint(at(new THREE.BoxGeometry(0.06, 0.45, 0.4), 0.75, 0.22, 0), metal),
  ])!;
  const bin = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.24, 0.2, 0.75, 8), 0, 0.42, 0), real ? "#3f6b4a" : "#42b883"),
    paint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 6), 0, 0.04, 0), metal),
  ])!;
  const hydrant = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.13, 0.15, 0.62, 8), 0, 0.31, 0), "#d33a2c"),
    paint(at(new THREE.SphereGeometry(0.13, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.62, 0), "#d33a2c"),
    paint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 6).rotateZ(Math.PI / 2), 0, 0.42, 0), "#b8b8b0"),
  ])!;
  // Drinking fountain: a steel water-cooler cabinet with a bowl on top, as on Tehran pavements.
  const fountain = mergeGeometries([
    paint(at(new THREE.BoxGeometry(0.55, 1.0, 0.45), 0, 0.5, 0), real ? "#b9bec4" : "#7fc8ff"),
    paint(at(new THREE.CylinderGeometry(0.2, 0.14, 0.12, 10), 0, 1.06, 0.05), "#d9dde1"),
  ])!;
  // Charity box (صندوق صدقات) on its post: blue, a yellow top, the slot facing the road (+z).
  const charity = mergeGeometries([
    paint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.78, 6), 0, 0.39, 0), metal),
    paint(at(new THREE.BoxGeometry(0.36, 0.5, 0.3), 0, 1.02, 0), real ? "#1e5fb4" : "#3d8bff"),
    paint(at(new THREE.BoxGeometry(0.39, 0.13, 0.33), 0, 1.33, 0), real ? "#f2c230" : "#ffd166"),
    paint(at(new THREE.BoxGeometry(0.16, 0.025, 0.04), 0, 1.2, 0.15), "#141414"),
  ])!;
  // Newspaper kiosk (دکه): a green booth, its window and counter of magazines and snacks to the road (+z).
  const kiosk = mergeGeometries([
    paint(at(new THREE.BoxGeometry(1.8, 2.2, 1.3), 0, 1.1, 0), real ? "#2f6b4f" : "#4cc38a"),
    paint(at(new THREE.BoxGeometry(2.1, 0.12, 1.7), 0, 2.27, 0.12), real ? "#e9e6dc" : "#ffffff"),
    paint(at(new THREE.BoxGeometry(1.5, 0.9, 0.05), 0, 1.5, 0.66), real ? "#9fb6c4" : "#cfefff"),
    paint(at(new THREE.BoxGeometry(1.6, 0.06, 0.36), 0, 0.98, 0.82), "#c9a46a"),
    paint(at(new THREE.BoxGeometry(1.4, 0.12, 0.26), 0, 1.07, 0.82), "#ff6a13"),
    ...[-0.5, 0, 0.5].map((x, i) => paint(at(new THREE.BoxGeometry(0.3, 0.4, 0.03), x, 1.45, 0.7), ["#e8384f", "#f2c230", "#1f6feb"][i])),
  ])!;
  // Iran's street kit (streetKit3d.ts): the galvanised waste container, bags, post box, cabinets, payphone,
  // saqakhaneh, median railings and footbridges.
  const kit = makeKitTemplates();
  const dumpster = kit.dumpster;
  const tpl = {
    tree, lamp, lampHead, pool, signal, signalRed: signalLamps[0], signalAmber: signalLamps[1], signalGreen: signalLamps[2], bus, bench, bin, hydrant, fountain, charity, kiosk, ...kit, dumpster,
    /** Real models are in. */
    modelled: false,
    /** Lamps have a cone of lit air instead of a painted pool (see makeMaterials `field`). */
    field,
    dispose() {
      for (const v of Object.values(tpl)) if ((v as THREE.BufferGeometry)?.isBufferGeometry) (v as THREE.BufferGeometry).dispose();
    },
  };
  return tpl;
}

/** The kinds a real model can stand in for (scripts/props.ts builds them). */
const MODELLED = ["lamp", "bus", "bench", "bin", "hydrant"] as const;

/**
 * Real street furniture (drive/propModels.ts) in place of the drawn templates. Returns the
 * drawn geometries it replaced, for the caller to swap on tiles already built (their
 * instanced meshes carry `userData.prop`) and then dispose.
 */
export function adoptModels(tpl: Templates, models: Partial<Record<string, THREE.BufferGeometry>>, lampTop: [number, number, number] | null) {
  const old: THREE.BufferGeometry[] = [];
  for (const k of MODELLED) {
    const g = models[k];
    if (!g) continue;
    old.push(tpl[k]);
    tpl[k] = g;
  }
  // The lamp's glow and its pool of light go where the model's head is.
  if (models.lamp && lampTop) {
    const [x, y, z] = lampTop;
    old.push(tpl.lampHead, tpl.pool);
    tpl.lampHead = paint(at(new THREE.BoxGeometry(0.3, 0.04, 0.46), x, y - 0.12, z), "#ffffff");
    tpl.pool = tpl.field ? lampCone(x, z) : new THREE.PlaneGeometry(24, 24).rotateX(-Math.PI / 2).translate(x, 0.3, z + 0.4);
  }
  tpl.modelled = true;
  return old;
}


// ---------------------------------------------------------------- a tile's meshes
export type TileMeshes = {
  group: THREE.Group;
  /** Street furniture: hidden when the tile is far away. */
  detail: THREE.Group;
  footprints: Footprint[];
  obstacles: Footprint[];
  roads: Float32Array[];
  roadWidths: number[];
  roadKinds: TileArrays["roadKinds"];
  roadNames: (string | null)[];
  roadDrawn: boolean[];
  labels: Label[];
  /** Where the traffic lights stand, and whether their street runs north–south (cars in traffic.ts stop at them). */
  signals: { x: number; z: number; ns: boolean }[];
  /** Where the street lamps stand (x, z pairs): at night the nearest ones get real lights (nightLights.ts). */
  streetLamps: Float32Array;
  /** The lights' red, amber and green lamps (paintSignals colours them). */
  lamps: THREE.InstancedMesh[];
  /** What the light field is drawn from (graphics/cityLight.ts). */
  field: FieldTile;
  /** The realistic city's trees: graphics/trees.ts draws them. */
  trees: TreeSet | null;
  real: boolean;
  dispose: () => void;
};

const SIGNAL_MAT = new THREE.MeshBasicMaterial({ color: "#ffffff" });
const LIT = [new THREE.Color("#ff3b30"), new THREE.Color("#ffb020"), new THREE.Color("#34d058")];
const DIM = LIT.map((c) => c.clone().multiplyScalar(0.18));

/** Show each traffic light's phase (lib/traffic.ts signalPhase) on its lamps. */
export function paintSignals(m: TileMeshes, phase: (ns: boolean) => number) {
  if (!m.lamps.length) return;
  const ph = m.signals.map((s) => phase(s.ns));
  m.lamps.forEach((mesh, li) => {
    const lamp = li % 3; // red, amber, green
    const cols = mesh.instanceColor!;
    for (let i = 0; i < ph.length; i++) (lamp === 2 - ph[i] ? LIT[lamp] : DIM[lamp]).toArray(cols.array, i * 3);
    cols.needsUpdate = true;
  });
}

export function tileMeshes(a: TileArrays, mats: Materials, tpl: Templates, opts: { shadows: boolean }): TileMeshes {
  const group = new THREE.Group();
  const detail = new THREE.Group();
  group.add(detail);
  const geoms: THREE.BufferGeometry[] = [];
  for (const l of a.layers) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(l.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(l.nor, 3));
    g.setAttribute("color", new THREE.BufferAttribute(l.col, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(l.uv, 2));
    if (l.fac) g.setAttribute("fac", new THREE.BufferAttribute(l.fac, 1));
    g.setIndex(new THREE.BufferAttribute(l.idx, 1));
    // Measured in the build worker (a tile's walls are ~100k points: too long a loop for the frame).
    if (l.bs) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(l.bs[0], l.bs[1], l.bs[2]), l.bs[3]);
    else g.computeBoundingSphere();
    geoms.push(g);
    // Balconies and rooftop kit are drawn like roofs, kerbs and pavements like the street,
    // and only up close (with the other detail).
    const trim = l.name === "trim" || l.name === "kerbs" || l.name === "decals";
    const mesh = new THREE.Mesh(g, l.name === "trim" ? mats.roofs : l.name === "kerbs" ? mats.roads : mats[l.name]);
    const solid = l.name === "walls" || l.name === "glass" || l.name === "roofs";
    mesh.castShadow = opts.shadows && solid;
    mesh.receiveShadow = opts.shadows && l.name !== "water";
    mesh.matrixAutoUpdate = false;
    (trim ? detail : group).add(mesh);
  }
  const insts: THREE.InstancedMesh[] = [];
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, p: { mats: Float32Array; cols: Float32Array | null }, shadow: boolean, prop?: string) => {
    const n = p.mats.length / 16;
    const m = new THREE.InstancedMesh(geo, mat, n);
    // Which template it draws, so real models can take over on tiles already built.
    if (prop) m.userData.prop = prop;
    m.instanceMatrix = new THREE.InstancedBufferAttribute(p.mats, 16);
    if (p.cols) m.instanceColor = new THREE.InstancedBufferAttribute(p.cols, 3);
    m.castShadow = shadow && opts.shadows;
    m.computeBoundingSphere();
    m.matrixAutoUpdate = false;
    detail.add(m);
    insts.push(m);
  };
  const byKind: Record<PropKind, THREE.BufferGeometry> = {
    tree: tpl.tree, lamp: tpl.lamp, signal: tpl.signal, bus: tpl.bus, bench: tpl.bench, bin: tpl.bin, hydrant: tpl.hydrant, fountain: tpl.fountain, charity: tpl.charity, kiosk: tpl.kiosk, dumpster: tpl.dumpster,
    bags: tpl.bags, postbox: tpl.postbox, power: tpl.power, telecom: tpl.telecom, phone: tpl.phone, saqa: tpl.saqa, rail: tpl.rail, bridgeDeck: tpl.bridgeDeck, bridgeStair: tpl.bridgeStair,
    cone: tpl.cone, chair: tpl.chair,
  };
  for (const p of a.props) {
    if (p.kind === "tree" && p.kinds) continue; // the grove's (graphics/trees.ts)
    inst(byKind[p.kind], (p.kind === "tree" && mats.trees) || mats.props, p, p.kind === "tree", p.kind);
    if (p.kind === "lamp") inst(tpl.lampHead, mats.glow, { mats: p.mats, cols: null }, false, "lampHead");
    if (p.kind === "lamp" && mats.pools) inst(tpl.pool, mats.pool, { mats: p.mats, cols: null }, false, "pool");
  }
  const lamps: THREE.InstancedMesh[] = [];
  for (const p of a.props)
    if (p.kind === "signal") for (const g of [tpl.signalRed, tpl.signalAmber, tpl.signalGreen]) (inst(g, SIGNAL_MAT, { mats: p.mats, cols: new Float32Array((p.mats.length / 16) * 3) }, false), lamps.push(insts[insts.length - 1]));
  // A light faces across its street (+z of the head): facing east or west means the street runs north–south.
  const signals: { x: number; z: number; ns: boolean }[] = [];
  for (const p of a.props) if (p.kind === "signal") for (let i = 0; i < p.mats.length; i += 16) signals.push({ x: p.mats[i + 12], z: p.mats[i + 14], ns: Math.abs(p.mats[i + 8]) > Math.abs(p.mats[i + 10]) });
  tpl.lampHead.computeBoundingBox();
  const matsOf = (k: PropKind) => a.props.find((p) => p.kind === k)?.mats ?? null;
  const field: FieldTile = { roofs: geoms[a.layers.findIndex((l) => l.name === "roofs")] ?? null, lamps: matsOf("lamp"), trees: matsOf("tree"), head: tpl.lampHead.boundingBox!.getCenter(new THREE.Vector3()).toArray() };
  const grown = a.props.find((p) => p.kind === "tree" && p.kinds);
  const trees: TreeSet | null = grown ? { mats: grown.mats, cols: grown.cols, kinds: grown.kinds! } : null;
  const streetLamps: number[] = [];
  for (const p of a.props) if (p.kind === "lamp") for (let i = 0; i < p.mats.length; i += 16) streetLamps.push(p.mats[i + 12], p.mats[i + 14]);
  if (mats.sparks && field.lamps) {
    // The far lamps as points of light: in the tile itself, so they're there when its furniture isn't.
    const n = field.lamps.length / 16, pos = new Float32Array(n * 3), head = new THREE.Vector3(), m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) head.fromArray(field.head).applyMatrix4(m.fromArray(field.lamps, i * 16)).toArray(pos, i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.computeBoundingSphere();
    const pts = new THREE.Points(g, mats.sparks);
    pts.matrixAutoUpdate = false;
    group.add(pts);
    geoms.push(g);
  }
  return {
    group,
    detail,
    streetLamps: new Float32Array(streetLamps),
    signals,
    lamps,
    field,
    trees,
    footprints: a.footprints,
    obstacles: a.obstacles,
    roads: a.roads,
    roadWidths: a.roadWidths,
    roadKinds: a.roadKinds,
    roadNames: a.roadNames,
    roadDrawn: a.roadDrawn,
    labels: a.labels,
    real: a.real,
    dispose() {
      for (const g of geoms) g.dispose();
      for (const m of insts) m.dispose();
      group.clear();
    },
  };
}

// ---------------------------------------------------------------- icons, signs, labels
const EMOJI_FONT = `"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
const TEXT_FONT = `system-ui, -apple-system, "Segoe UI", Vazirmatn, sans-serif`;

const artImages = new Map<string, Promise<HTMLImageElement | null>>();
/** The game's drawn art for an emoji (art kit), as an image — or null if there's none. */
function artImage(emoji: string): Promise<HTMLImageElement | null> {
  const key = artFor(emoji);
  if (!key || !ICONS[key]) return Promise.resolve(null);
  let p = artImages.get(key);
  if (!p) {
    p = new Promise((resolve) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 72 72" width="160" height="160"><defs>${materialDefs()}</defs>${render(ICONS[key])}</svg>`;
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    artImages.set(key, p);
  }
  return p;
}

/** Draw an emoji now, and swap in its art-kit drawing when that's ready. */
export function drawIcon(g: CanvasRenderingContext2D, emoji: string, x: number, y: number, size: number, done: () => void) {
  g.save();
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `${Math.round(size * 0.8)}px ${EMOJI_FONT}`;
  g.fillText(emoji, x, y + size * 0.05);
  g.restore();
  void artImage(emoji).then((img) => {
    if (!img) return;
    g.clearRect(x - size / 2, y - size / 2, size, size);
    g.drawImage(img, x - size / 2, y - size / 2, size, size);
    done();
  });
}

/** A big icon floating over a beacon or marker. */
export function makeIcon(emoji: string) {
  const { c, g } = canvas(160);
  g.shadowColor = "rgba(0,0,0,.35)";
  g.shadowBlur = 10;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  drawIcon(g, emoji, 80, 80, 140, () => (t.needsUpdate = true));
  const mat = new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(4.2, 4.2, 1);
  return { sprite: s, dispose: () => (t.dispose(), mat.dispose()) };
}

/** Icon + text on a rounded pill, as a camera-facing sprite. */
export function makeSign(emoji: string, text: string, color: string, opts: { big?: boolean; sub?: string } = {}) {
  const H = opts.big ? 96 : 64;
  const font = `800 ${Math.round(H * 0.4)}px ${TEXT_FONT}`;
  const probe = canvas(4).g;
  probe.font = font;
  const flat = oneLine(text);
  const label = flat.length > 28 ? `${flat.slice(0, 27)}…` : flat;
  const w = Math.min(1024, Math.ceil(probe.measureText(label).width + H * 1.5));
  const { c, g } = canvas(w, H);
  const r = H / 2;
  g.fillStyle = "rgba(18,18,30,.82)";
  g.beginPath();
  if (g.roundRect) g.roundRect(2, 2, w - 4, H - 4, r - 2);
  else g.rect(2, 2, w - 4, H - 4);
  g.fill();
  g.lineWidth = 4;
  g.strokeStyle = color;
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (emoji) drawIcon(g, emoji, H * 0.5, H / 2, H * 0.72, () => (t.needsUpdate = true));
  g.font = font;
  g.fillStyle = "#fff";
  g.textBaseline = "middle";
  g.direction = /[؀-ۿ]/.test(label) ? "rtl" : "ltr";
  g.textAlign = g.direction === "rtl" ? "right" : "left";
  g.fillText(label, g.direction === "rtl" ? w - H * 0.3 : emoji ? H * 0.95 : H * 0.4, H / 2 + 1);
  const mat = new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false });
  // Nearer than 20 m a sign stops growing on the screen: someone standing right beside your car has a name tag, not a billboard.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("vec2 alignedPosition", "scale *= clamp(-mvPosition.z / 20.0, 0.0, 1.0);\n\tvec2 alignedPosition");
  };
  mat.customProgramCacheKey = () => "sign-near";
  const s = new THREE.Sprite(mat);
  const scale = opts.big ? 3.4 : 2.2;
  s.scale.set((w / H) * scale, scale, 1);
  s.renderOrder = 5;
  return { sprite: s, dispose: () => (t.dispose(), mat.dispose()) };
}

/** A street's name painted flat on the asphalt, the way navigation apps show it. */
export function makeStreetLabel(text: string, roadW: number, style: Style) {
  const [main, second] = nameLines(text);
  // One line 64 px tall; a second name goes underneath, smaller.
  const L1 = 64, L2 = second ? 42 : 0, H = L1 + L2;
  const font1 = `700 ${Math.round(L1 * 0.62)}px ${TEXT_FONT}`, font2 = `600 ${Math.round(L2 * 0.62)}px ${TEXT_FONT}`;
  const probe = canvas(4).g;
  probe.font = font1;
  let tw = probe.measureText(main).width;
  if (second) (probe.font = font2), (tw = Math.max(tw, probe.measureText(second).width));
  const w = Math.min(1024, Math.ceil(tw + 24));
  const { c, g } = canvas(w, H);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 6;
  g.strokeStyle = style === "real" ? "rgba(0,0,0,.55)" : "rgba(40,40,80,.6)";
  g.fillStyle = style === "real" ? "rgba(255,255,255,.92)" : "#ffffff";
  const line = (tx: string, font: string, y: number) => {
    g.font = font;
    g.direction = /[؀-ۿ]/.test(tx) ? "rtl" : "ltr";
    g.strokeText(tx, w / 2, y, w - 8);
    g.fillText(tx, w / 2, y, w - 8);
  };
  line(main, font1, L1 / 2 + 2);
  if (second) line(second, font2, L1 + L2 / 2 - 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: true });
  const height = Math.min(3.2, Math.max(1.6, roadW * 0.34)) * (H / L1);
  const geo = new THREE.PlaneGeometry((w / H) * height, height);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.order = "YXZ";
  mesh.renderOrder = 2;
  return { mesh, dispose: () => (t.dispose(), mat.dispose(), geo.dispose()) };
}

// ---------------------------------------------------------------- party game pieces
/** A checkpoint gate across the road: a glowing ring you drive through, with its number. */
export function makeGate(n: number) {
  const group = new THREE.Group();
  const geo = new THREE.TorusGeometry(7, 0.55, 10, 40);
  const mat = new THREE.MeshBasicMaterial({ color: "#f0c05a", transparent: true, opacity: 0.9 });
  const torus = new THREE.Mesh(geo, mat);
  torus.position.y = 6.2;
  const num = makeSign("🏁", `${n}`, "#f0c05a");
  num.sprite.position.y = 14.6;
  group.add(torus, num.sprite);
  return {
    group,
    set(state: "next" | "later" | "done") {
      mat.color.set(state === "next" ? "#f0c05a" : state === "done" ? "#5bd38c" : "#9aa3b5");
      mat.opacity = state === "later" ? 0.35 : state === "done" ? 0.25 : 0.95;
      num.sprite.visible = state !== "done";
    },
    tick(t: number) {
      torus.rotation.z = Math.sin(t * 1.5) * 0.05;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      num.dispose();
    },
  };
}

let coinGeo: THREE.CylinderGeometry | null = null;
/** A spinning gold coin for Coin Rush. */
export function makeCoin() {
  coinGeo ??= (() => {
    const g = new THREE.CylinderGeometry(1.3, 1.3, 0.28, 24);
    g.rotateX(Math.PI / 2);
    return g;
  })();
  const mat = new THREE.MeshStandardMaterial({ color: "#ffcf3a", metalness: 0.85, roughness: 0.25, emissive: new THREE.Color("#7a5200"), emissiveIntensity: 0.6 });
  const mesh = new THREE.Mesh(coinGeo, mat);
  mesh.position.y = 1.8;
  return {
    mesh,
    tick(t: number) {
      mesh.rotation.y = t * 3 + mesh.position.x;
      mesh.position.y = 1.8 + Math.sin(t * 2.5 + mesh.position.z) * 0.25;
    },
    dispose: () => mat.dispose(),
  };
}

// ---------------------------------------------------------------- storefronts
const SIGN_FONT = `Vazirmatn, "Vazir", Tahoma, system-ui, -apple-system, "Segoe UI", sans-serif`;
const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

export type Board = { group: THREE.Group; mat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial; dispose: () => void };

/**
 * A shop's sign board: the trade's colours, its icon and the real name (right-to-left
 * for Persian), on a slim box against the wall — lit from inside at night.
 */
export function makeShopSign(text: string, cls: string | undefined, width: number, style: Style, opts: { pole?: boolean } = {}): Board {
  const tr = tradeOf(cls);
  const H = 1.0, W = width;
  const ch = 128, cw = Math.min(1024, Math.round((W / H) * ch));
  const { c, g } = canvas(cw, ch);
  const grd = g.createLinearGradient(0, 0, 0, ch);
  grd.addColorStop(0, tr.bg[0]);
  grd.addColorStop(1, tr.bg[1]);
  g.fillStyle = grd;
  g.fillRect(0, 0, cw, ch);
  g.strokeStyle = "rgba(255,255,255,.35)";
  g.lineWidth = 4;
  g.strokeRect(4, 4, cw - 8, ch - 8);
  const rtl = /[\u0590-\u08ff]/.test(nameLines(text)[0]);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  // Icon on the reading side's start, name filling the rest (shrunk to fit).
  const iconX = rtl ? cw - ch * 0.55 : ch * 0.55;
  drawIcon(g, tr.emoji, iconX, ch / 2, ch * 0.62, () => (t.needsUpdate = true));
  // The name fills the rest (shrunk to fit); a second name runs underneath, smaller.
  const [main, second] = nameLines(text);
  const room = cw - ch * 1.25, mid = rtl ? (cw - ch * 1.05) / 2 : ch * 1.05 + (cw - ch * 1.05) / 2;
  const fit = (tx: string, start: number, min: number) => {
    let size = start;
    g.font = `800 ${size}px ${SIGN_FONT}`;
    while (g.measureText(tx).width > room && size > min) g.font = `800 ${(size -= 2)}px ${SIGN_FONT}`;
  };
  g.fillStyle = tr.fg;
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.shadowColor = "rgba(0,0,0,.35)";
  g.shadowBlur = 4;
  g.direction = /[\u0590-\u08ff]/.test(main) ? "rtl" : "ltr";
  fit(main, second ? ch * 0.4 : ch * 0.5, ch * 0.22);
  g.fillText(main, mid, second ? ch * 0.36 : ch / 2 + 2, room);
  if (second) {
    g.direction = /[\u0590-\u08ff]/.test(second) ? "rtl" : "ltr";
    fit(second, ch * 0.26, ch * 0.16);
    g.fillText(second, mid, ch * 0.74, room);
  }
  const geo = new THREE.PlaneGeometry(W, H);
  const mat = style === "real" ? new THREE.MeshStandardMaterial({ map: t, emissive: new THREE.Color("#ffffff"), emissiveMap: t, emissiveIntensity: 0.15, roughness: 0.5 }) : new THREE.MeshBasicMaterial({ map: t });
  const face = new THREE.Mesh(geo, mat);
  face.position.z = 0.07;
  const boxGeo = new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.12);
  const boxMat = new THREE.MeshStandardMaterial({ color: "#1d2126", roughness: 0.6, metalness: 0.4 });
  const box = new THREE.Mesh(boxGeo, boxMat);
  const group = new THREE.Group();
  group.add(box, face);
  const extra: { dispose: () => void }[] = [];
  if (opts.pole) {
    // Two-sided on a pole: a second face on the back, and the pole itself.
    const back = face.clone();
    back.rotation.y = Math.PI;
    back.position.z = -0.07;
    group.add(back);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 2.1, 8);
    poleGeo.translate(0, -H / 2 - 1.05, 0);
    group.add(new THREE.Mesh(poleGeo, boxMat));
    extra.push(poleGeo);
  }
  return { group, mat, dispose: () => (t.dispose(), mat.dispose(), geo.dispose(), boxGeo.dispose(), boxMat.dispose(), extra.forEach((e) => e.dispose())) };
}

let poleGeo: THREE.CylinderGeometry | null = null, poleMat: THREE.MeshStandardMaterial | null = null, plateGeo: THREE.PlaneGeometry | null = null;

/**
 * A street-name sign on its pole at a corner: one plate per street (both faces read the
 * same), blue enamel in the real city, green in the storybook one, each plate turned
 * along its street. `angle`s are world yaws; the group itself stays unrotated.
 */
export function makeCornerSign(plates: { text: string; angle: number }[], style: Style, tehran = false): Board & { plates: THREE.Mesh[] } {
  poleGeo ??= (() => {
    const g = new THREE.CylinderGeometry(0.06, 0.07, 4.2, 8);
    g.translate(0, -2.1, 0);
    return g;
  })();
  poleMat ??= new THREE.MeshStandardMaterial({ color: "#5b6168", roughness: 0.5, metalness: 0.6 });
  plateGeo ??= new THREE.PlaneGeometry(1, 1);
  const group = new THREE.Group();
  group.add(new THREE.Mesh(poleGeo, poleMat));
  const bg = tehran ? "#394045" : style === "real" ? "#1d4f91" : "#2f9e5b";
  const owned: { dispose: () => void }[] = [];
  const meshes: THREE.Mesh[] = [];
  let top = 0;
  for (const p of plates) {
    const [main, second] = nameLines(p.text);
    // Tehran's plate: charcoal, a white rule between the Persian and the English, and a
    // wrought-iron scroll under it (drawn into the same picture, cut out by alphaTest).
    const orn = tehran ? 34 : 0;
    const body = second ? 112 : 72, ch = body + orn;
    const probe = canvas(4).g;
    probe.font = `800 44px ${SIGN_FONT}`;
    let tw = probe.measureText(main).width;
    if (second) (probe.font = `600 28px ${SIGN_FONT}`), (tw = Math.max(tw, probe.measureText(second).width));
    const cw = Math.min(768, Math.max(200, Math.ceil(tw + 40)));
    const { c, g } = canvas(cw, ch);
    g.fillStyle = bg;
    g.beginPath();
    if (g.roundRect) g.roundRect(2, 2, cw - 4, body - 4, 10);
    else g.rect(2, 2, cw - 4, body - 4);
    g.fill();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 4;
    if (tehran) {
      g.beginPath();
      if (g.roundRect) g.roundRect(9, 9, cw - 18, body - 18, 7);
      else g.rect(9, 9, cw - 18, body - 18);
    }
    g.stroke();
    if (tehran && second) {
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(cw * 0.1, 62);
      g.lineTo(cw * 0.9, 62);
      g.stroke();
    }
    if (orn) {
      g.strokeStyle = "#1c1f22";
      g.lineWidth = 4;
      for (const k of [-1, 1]) {
        const mx = cw / 2;
        g.beginPath();
        g.moveTo(mx, body);
        g.bezierCurveTo(mx + k * cw * 0.12, body + orn * 0.9, mx + k * cw * 0.24, body + orn * 0.1, mx + k * cw * 0.34, body + orn * 0.55);
        g.bezierCurveTo(mx + k * cw * 0.38, body + orn * 0.85, mx + k * cw * 0.43, body + orn * 0.5, mx + k * cw * 0.4, body + orn * 0.35);
        g.stroke();
        g.beginPath();
        g.arc(mx + k * cw * 0.2, body + orn * 0.45, 6, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = "#1c1f22";
      g.fillRect(cw / 2 - 5, body - 2, 10, orn - 2);
    }
    g.fillStyle = "#ffffff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `800 44px ${SIGN_FONT}`;
    g.direction = /[\u0590-\u08ff]/.test(main) ? "rtl" : "ltr";
    g.fillText(main, cw / 2, second ? 40 : ch / 2 + 2, cw - 24);
    if (second) {
      g.font = `600 28px ${SIGN_FONT}`;
      g.direction = /[\u0590-\u08ff]/.test(second) ? "rtl" : "ltr";
      g.fillText(second, cw / 2, 84, cw - 24);
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map: t, ...(orn ? { alphaTest: 0.5 } : {}) });
    // Pixels → metres: 72 px of plate is 0.55 m (real ones are ~0.25 m; game-sized to read at speed).
    const H = (ch / 72) * 0.55, W = (cw / ch) * H;
    const mesh = new THREE.Mesh(plateGeo, mat);
    mesh.scale.set(W, H, 1);
    mesh.position.y = top - H / 2;
    mesh.rotation.y = p.angle;
    // A second face turned around, so the name reads right from behind too (not mirrored).
    const back = new THREE.Mesh(plateGeo, mat);
    back.scale.set(W, H, 1);
    back.position.copy(mesh.position);
    back.rotation.y = p.angle + Math.PI;
    group.add(mesh, back);
    meshes.push(mesh, back);
    top -= H + 0.06;
    owned.push(t, mat);
  }
  return { group, mat: meshes[0]?.material as THREE.MeshBasicMaterial, plates: meshes, dispose: () => owned.forEach((o) => o.dispose()) };
}

/** A house-number plaque: Tehran's blue enamel plate with white digits. */
export function makePlaque(num: string, persianDigits: boolean): Board {
  const text = persianDigits ? num.replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]) : num;
  const { c, g } = canvas(128, 96);
  g.fillStyle = "#1c4fa0";
  g.beginPath();
  if (g.roundRect) g.roundRect(3, 3, 122, 90, 12);
  else g.rect(3, 3, 122, 90);
  g.fill();
  g.strokeStyle = "#ffffff";
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = `800 52px ${SIGN_FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 64, 52, 110);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.42, 0.32);
  const mat = new THREE.MeshBasicMaterial({ map: t });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(geo, mat));
  return { group, mat, dispose: () => (t.dispose(), mat.dispose(), geo.dispose()) };
}
