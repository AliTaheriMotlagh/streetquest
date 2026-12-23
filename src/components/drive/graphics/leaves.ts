"use client";
// The trees' one texture, painted once in the browser: sprays of plane leaves, of small street-tree
// leaves, of pine needles and of cypress, then the plane's mottled bark and a rough one — six
// layers of one array, so a tree of any kind is a single draw. Colours are a leaf's own (dull:
// light and shine come from the shader); each leaf its own age, which the seasons read.
import * as THREE from "three";
import { stream } from "@/lib/treeShape";

/** Layers: leaves by kind of tree (TREE_KINDS), then bark. */
export const BARK_PLANE = 4, BARK_ROUGH = 5;
const LAYERS = 6;

type G = CanvasRenderingContext2D;
type RGB = [number, number, number];
const css = (c: RGB, k = 1) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v * k)))).join(",")})`;
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Half a plane leaf's outline, stalk to tip (x out from the midrib, y along it): five pointed lobes. */
const PLANE: [number, number][] = [[0.05, 0.02], [0.2, -0.1], [0.4, -0.04], [0.3, 0.12], [0.6, 0.2], [0.72, 0.36], [0.4, 0.38], [0.5, 0.58], [0.46, 0.78], [0.24, 0.6], [0.14, 0.82], [0, 1]];
const OVAL: [number, number][] = [[0.1, 0.03], [0.24, 0.16], [0.31, 0.36], [0.28, 0.58], [0.18, 0.79], [0.07, 0.94], [0, 1]];

/** One leaf from (x, y), pointing along `rot`, `len` long: its shadow on the leaves below, its blade, its veins. */
function leaf(g: G, half: [number, number][], x: number, y: number, rot: number, len: number, wide: number, c: RGB, veins: number) {
  const outline = () => {
    g.beginPath();
    g.moveTo(0, 0);
    for (const [a, b] of half) g.lineTo(a * wide, b);
    for (let i = half.length - 2; i >= 0; i--) g.lineTo(-half[i][0] * wide, half[i][1]);
    g.closePath();
  };
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(len, len);
  // (Only onto leaves already there: the gaps stay clean.)
  g.save();
  g.globalCompositeOperation = "source-atop";
  g.translate(0.05, -0.07);
  g.globalAlpha = 0.45;
  g.fillStyle = "#0c1206";
  outline();
  g.fill();
  g.restore();
  const f = g.createLinearGradient(-0.5 * wide, 0, 0.5 * wide, 1);
  f.addColorStop(0, css(c, 0.82));
  f.addColorStop(0.5, css(c, 1.02));
  f.addColorStop(1, css(c, 1.14));
  g.fillStyle = f;
  outline();
  g.fill();
  g.strokeStyle = css(mix(c, [206, 208, 150], 0.4));
  g.globalAlpha = 0.6;
  g.lineWidth = 0.022;
  g.beginPath();
  g.moveTo(0, -0.16);
  g.lineTo(0, 0.93);
  for (let i = 0; i < veins; i++) {
    const v = 0.1 + (i / veins) * 0.62, out = (0.5 - 0.3 * (i / veins)) * wide;
    g.moveTo(0, v), g.lineTo(out, v + 0.2), g.moveTo(0, v), g.lineTo(-out, v + 0.2);
  }
  g.stroke();
  g.restore();
}

/** Twigs from the bottom middle, forking up. */
function twigs(g: G, R: () => number, n: number, width: number, c: string) {
  g.strokeStyle = c;
  g.lineCap = "round";
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(0.5, 1);
  g.quadraticCurveTo(0.47, 0.7, 0.51, 0.3);
  g.stroke();
  g.lineWidth = width * 0.6;
  for (let i = 0; i < n; i++) {
    const y = 0.88 - (i / n) * 0.5, s = i % 2 ? 1 : -1;
    g.beginPath();
    g.moveTo(0.49, y);
    g.quadraticCurveTo(0.5 + s * 0.12, y - 0.04, 0.5 + s * (0.2 + 0.16 * R()), y - 0.14 - 0.1 * R());
    g.stroke();
  }
}

/** Each paints one layer on a unit square: the spray grows from the bottom middle and stays clear of the edges. */
const PAINT: ((g: G) => void)[] = [
  // Plane: big ragged leaves, a few turning already.
  (g) => {
    const R = stream(3);
    twigs(g, R, 5, 0.012, "#6e5d47");
    const n = 40;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = R() * 6.283, r = 0.335 * Math.sqrt(R()), x = 0.5 + Math.cos(a) * r, y = 0.46 + Math.sin(a) * r;
      const c = mix(mix([60, 82, 38], [96, 122, 52], t * 0.8 + 0.2 * R()), [138, 134, 60], R() ** 4);
      leaf(g, PLANE, x, y, -Math.atan2(x - 0.5, y - 1.05) + (R() - 0.5) * 2.1, 0.13 + 0.075 * R(), 0.92 + 0.2 * R(), c, 3);
    }
  },
  // Ash, mulberry, elm: many small leaves.
  (g) => {
    const R = stream(8);
    twigs(g, R, 8, 0.01, "#665646");
    const n = 130;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = R() * 6.283, r = 0.385 * Math.sqrt(R()), x = 0.5 + Math.cos(a) * r, y = 0.46 + Math.sin(a) * r;
      const c = mix(mix([58, 84, 36], [104, 130, 54], t * 0.8 + 0.2 * R()), [146, 142, 62], R() ** 5);
      leaf(g, OVAL, x, y, -Math.atan2(x - 0.5, y - 1.05) + (R() - 0.5) * 2.4, 0.075 + 0.045 * R(), 1 + 0.3 * R(), c, 0);
    }
  },
  // Pine: tufts of long needles at the ends of the shoots.
  (g) => {
    const R = stream(4);
    twigs(g, R, 7, 0.016, "#5d4d3f");
    g.lineCap = "round";
    const n = 26;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = R() * 6.283, r = 0.27 * Math.sqrt(R()), x = 0.5 + Math.cos(a) * r, y = 0.52 + Math.sin(a) * r, up = Math.atan2(x - 0.5, 1.15 - y);
      for (let k = 0; k < 54; k++) {
        const w = up + (R() - 0.5) * 2.5, l = 0.1 + 0.085 * R(), x1 = x + Math.sin(w) * l, y1 = y - Math.cos(w) * l;
        g.strokeStyle = css(mix(mix([42, 62, 34], [84, 108, 56], t * 0.7 + 0.3 * R()), [128, 118, 64], R() ** 7));
        g.lineWidth = 0.0052 + 0.003 * R();
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo((x + x1) / 2 + (R() - 0.5) * 0.02, (y + y1) / 2 + 0.008, x1, y1);
        g.stroke();
      }
    }
  },
  // Cypress: dense feathery fronds, all standing up.
  (g) => {
    const R = stream(9), n = 460;
    for (let i = 0; i < n; i++) {
      const t = i / n, a = R() * 6.283, r = Math.sqrt(R()), x = 0.5 + Math.cos(a) * r * 0.3, y = 0.55 + Math.sin(a) * r * 0.41;
      const c = mix([34, 52, 30], [80, 104, 54], t * 0.75 + 0.25 * R());
      leaf(g, OVAL, x, y, Math.PI + (x - 0.5) * 1.6 + (R() - 0.5) * 0.7, 0.06 + 0.055 * R(), 0.5, c, 0);
    }
  },
  // The plane's bark: pale plates left where the old bark flaked off.
  (g) => {
    const R = stream(6);
    g.fillStyle = "#a79d86";
    g.fillRect(0, 0, 1, 1);
    const plate = (cx: number, cy: number, r: number, c: string) => {
      g.fillStyle = c;
      // Drawn wrapped round the edges, so the bark repeats without a seam.
      const k = Array.from({ length: 9 }, () => 0.65 + 0.6 * R());
      for (const ox of [-1, 0, 1]) for (const oy of [-1, 0, 1]) {
        g.beginPath();
        k.forEach((q, i) => {
          const a = (i / k.length) * 6.283, x = cx + ox + Math.cos(a) * r * q * 0.75, y = cy + oy + Math.sin(a) * r * q * 1.25;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        });
        g.closePath();
        g.fill();
      }
    };
    const tones = ["#8c8168", "#c9c1a8", "#7a705b", "#b4b295", "#d8d1ba", "#969077", "#6d6450"];
    for (let i = 0; i < 74; i++) plate(R(), R(), 0.035 + 0.1 * R() * R() + 0.02, tones[Math.floor(R() * tones.length)]);
  },
  // Rough bark: ridges and dark cracks up the trunk.
  (g) => {
    const R = stream(2);
    g.fillStyle = "#6b5b4b";
    g.fillRect(0, 0, 1, 1);
    for (let i = 0; i < 330; i++) {
      const x = R(), y = R(), l = 0.06 + 0.17 * R(), w = 0.006 + 0.016 * R(), bend = (R() - 0.5) * 0.05;
      g.strokeStyle = ["#4a3d31", "#3a2f26", "#84735f", "#95836c", "#5a4b3d"][Math.floor(R() * 5)];
      g.lineWidth = w;
      for (const ox of [-1, 0, 1]) for (const oy of [-1, 0]) {
        g.beginPath();
        g.moveTo(x + ox, y + oy);
        g.quadraticCurveTo(x + ox + bend, y + oy + l / 2, x + ox, y + oy + l);
        g.stroke();
      }
    }
  },
];

let shared: { size: number; tex: THREE.DataArrayTexture } | null = null;
/** The leaf array at `size` × `size` a layer: made once, kept (it is the same whoever asks). */
export function leafTexture(size: 256 | 512, anisotropy: number): THREE.DataArrayTexture {
  if (shared && shared.size >= size) return shared.tex;
  shared?.tex.dispose();
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d", { willReadFrequently: true })!, data = new Uint8Array(size * size * 4 * LAYERS);
  PAINT.forEach((paint, li) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, size, size);
    g.scale(size, size);
    paint(g);
    const px = g.getImageData(0, 0, size, size).data;
    // Under the gaps the leaves' average colour, so nothing dark bleeds in as they shrink with distance.
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) (sum[0] += px[i]), (sum[1] += px[i + 1]), (sum[2] += px[i + 2]), n++;
    const avg = sum.map((v) => v / Math.max(1, n));
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3], k = a / 255;
      for (let j = 0; j < 3; j++) px[i + j] = Math.round(avg[j] + (px[i + j] - avg[j]) * k);
    }
    data.set(px, li * size * size * 4);
  });
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  shared = { size, tex: t };
  return t;
}
