// Canvas art for the 3D mall (mall3d.ts), painted once when the mall opens — no downloads: the marble floor, the
// eight-pointed-star medallion round the fountain, Persian tiles (kashi), a medallion carpet, the tiled iwan at the
// far end (Kish: the sea and the Greek ship in it), lightbox posters of Iran (Isfahan's Si-o-se-pol, Kish's Greek
// ship, Persepolis, Yazd's windcatchers), the season's banners (Yalda, Nowruz), the shop signs (one atlas), and the
// soft sprites for glows, light shafts and the light shop windows throw on the polished floor.
import * as THREE from "three";
import type { MallSeason } from "@/lib/mall";

export const FONT = `Vazirmatn, "Vazir", Tahoma, system-ui, -apple-system, "Segoe UI", sans-serif`;
const rtl = (s: string) => /[֐-ࣿ]/.test(s);
type G = CanvasRenderingContext2D;

/** A small seeded random (the same art every time). */
export const rnd = (s: number) => {
  let a = s >>> 0 || 1;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
};

export function canvasTex(w: number, h: number, draw: (g: G, w: number, h: number) => void, o: { srgb?: boolean; repeat?: boolean; aniso?: number } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (o.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = o.aniso ?? 4;
  return t;
}

/** An n-pointed star (outer radius R, inner r), as a path. */
function star(g: G, cx: number, cy: number, R: number, r: number, n = 8, rot = 0) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, rr = i % 2 ? r : R;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  }
  g.closePath();
}
const disc = (g: G, cx: number, cy: number, r: number, fill: string) => {
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
};
function text(g: G, s: string, x: number, y: number, px: number, color: string, weight = 700, max?: number) {
  g.font = `${weight} ${px}px ${FONT}`;
  g.direction = rtl(s) ? "rtl" : "ltr";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = color;
  g.fillText(s, x, y, max);
}

const COBALT = "#173a8a", TURQ = "#1fa7b5", GOLD = "#d9a441", CREAM = "#f2e6cc", WHITE = "#fbf7ee";

/** Cream marble in big tiles (two by two per texture: one repeat = 2.4 m). */
export function marbleTex(lite: boolean) {
  const S = lite ? 256 : 512;
  return canvasTex(
    S,
    S,
    (g, w, h) => {
      const r = rnd(7);
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 2; j++) {
          const x = (i * w) / 2, y = (j * h) / 2, tone = 188 + r() * 20;
          g.fillStyle = `rgb(${tone | 0},${(tone - 10) | 0},${(tone - 26) | 0})`;
          g.fillRect(x, y, w / 2, h / 2);
          g.save();
          g.beginPath();
          g.rect(x, y, w / 2, h / 2);
          g.clip();
          for (let v = 0; v < 6; v++) {
            g.strokeStyle = `rgba(140,122,104,${0.06 + r() * 0.14})`;
            g.lineWidth = 0.5 + r() * 1.8;
            g.beginPath();
            let px = x + r() * (w / 2), py = y - 4;
            g.moveTo(px, py);
            for (let s = 0; s < 9; s++) (px += (r() - 0.5) * w * 0.1), (py += h / 16), g.lineTo(px, py);
            g.stroke();
          }
          g.restore();
        }
      g.strokeStyle = "rgba(92,78,64,.8)";
      g.lineWidth = 3;
      g.strokeRect(1, 1, w - 2, h - 2);
      g.beginPath();
      g.moveTo(w / 2, 0);
      g.lineTo(w / 2, h);
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
    },
    { repeat: true },
  );
}

/** The inlaid medallion round the fountain: rings of cobalt, gold and turquoise, a band of small stars, the big star. */
export function medallionTex(lite: boolean) {
  const S = lite ? 512 : 1024;
  return canvasTex(S, S, (g, w) => {
    const c = w / 2;
    disc(g, c, c, w * 0.5, COBALT);
    disc(g, c, c, w * 0.475, GOLD);
    disc(g, c, c, w * 0.462, CREAM);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2, x = c + Math.cos(a) * w * 0.41, y = c + Math.sin(a) * w * 0.41;
      star(g, x, y, w * 0.032, w * 0.016, 8, a);
      g.fillStyle = k % 2 ? TURQ : COBALT;
      g.fill();
      disc(g, x, y, w * 0.007, GOLD);
    }
    disc(g, c, c, w * 0.36, GOLD);
    disc(g, c, c, w * 0.35, "#0f2c6b");
    // The big eight-pointed star (two squares), its rays in gold.
    star(g, c, c, w * 0.34, w * 0.2, 8, Math.PI / 8);
    g.fillStyle = TURQ;
    g.fill();
    g.lineWidth = w * 0.008;
    g.strokeStyle = GOLD;
    g.stroke();
    g.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = Math.PI / 8 + (k * Math.PI) / 8;
      g.moveTo(c, c);
      g.lineTo(c + Math.cos(a) * w * (k % 2 ? 0.2 : 0.34), c + Math.sin(a) * w * (k % 2 ? 0.2 : 0.34));
    }
    g.lineWidth = w * 0.003;
    g.stroke();
    star(g, c, c, w * 0.17, w * 0.1, 8, 0);
    g.fillStyle = CREAM;
    g.fill();
    star(g, c, c, w * 0.09, w * 0.05, 8, Math.PI / 8);
    g.fillStyle = GOLD;
    g.fill();
    disc(g, c, c, w * 0.03, COBALT);
  });
}

/** Persian tiles: cobalt with a turquoise star in each, cream quarter-stars at the corners (one tile per repeat). */
export function tileTex(lite: boolean) {
  const S = lite ? 128 : 256;
  return canvasTex(
    S,
    S,
    (g, w) => {
      g.fillStyle = COBALT;
      g.fillRect(0, 0, w, w);
      for (const [x, y] of [[0, 0], [w, 0], [0, w], [w, w]]) {
        star(g, x, y, w * 0.3, w * 0.18, 8, Math.PI / 8);
        g.fillStyle = CREAM;
        g.fill();
        disc(g, x, y, w * 0.07, GOLD);
      }
      star(g, w / 2, w / 2, w * 0.33, w * 0.19, 8, Math.PI / 8);
      g.fillStyle = TURQ;
      g.fill();
      g.strokeStyle = WHITE;
      g.lineWidth = w * 0.02;
      g.stroke();
      star(g, w / 2, w / 2, w * 0.13, w * 0.07, 8, 0);
      g.fillStyle = WHITE;
      g.fill();
      disc(g, w / 2, w / 2, w * 0.04, GOLD);
    },
    { repeat: true },
  );
}

/** A Persian medallion carpet: red field, a navy lozenge medallion, corner pieces, a border of rosettes, fringes. */
export function carpetTex(lite: boolean) {
  const W = lite ? 256 : 512, H = W * 1.5;
  return canvasTex(W, H, (g, w, h) => {
    const r = rnd(3);
    g.fillStyle = "#f3ead8";
    g.fillRect(0, 0, w, h);
    for (let x = 2; x < w; x += 5) (g.fillStyle = "#e8dcc0"), g.fillRect(x, 0, 2, h * 0.03), g.fillRect(x, h * 0.97, 2, h * 0.03);
    const b = w * 0.04, inn = w * 0.13;
    g.fillStyle = "#1c2b5a";
    g.fillRect(b, h * 0.03, w - 2 * b, h * 0.94);
    for (let i = 0; i < 26; i++) {
      const t = i / 26, edge = (x: number, y: number) => (disc(g, x, y, w * 0.022, i % 2 ? "#c8902e" : "#a8282a"), disc(g, x, y, w * 0.008, CREAM));
      edge(b + (w - 2 * b) * t + w * 0.02, h * 0.03 + w * 0.045);
      edge(b + (w - 2 * b) * t + w * 0.02, h * 0.97 - w * 0.045);
      edge(b + w * 0.045, h * 0.03 + (h * 0.94) * t + w * 0.02);
      edge(w - b - w * 0.045, h * 0.03 + (h * 0.94) * t + w * 0.02);
    }
    g.fillStyle = CREAM;
    g.fillRect(inn - 4, h * 0.03 + inn - 4 - w * 0.04, w - 2 * inn + 8, h * 0.94 - 2 * inn + 8 + w * 0.08);
    const fx = inn, fy = h * 0.03 + inn - w * 0.04, fw = w - 2 * inn, fh = h * 0.94 - 2 * inn + w * 0.08;
    g.fillStyle = "#8e1b1f";
    g.fillRect(fx, fy, fw, fh);
    // A faint lattice of small flowers across the field.
    for (let y = fy + 10; y < fy + fh; y += w * 0.07)
      for (let x = fx + 10; x < fx + fw; x += w * 0.07) disc(g, x + (r() - 0.5) * 3, y, w * 0.008, r() < 0.5 ? "#c8902e" : "#e6c9a0");
    const cx = w / 2, cy = h / 2;
    const loz = (rx: number, ry: number, fill: string) => {
      g.beginPath();
      g.moveTo(cx, cy - ry);
      g.quadraticCurveTo(cx + rx * 0.55, cy - ry * 0.55, cx + rx, cy);
      g.quadraticCurveTo(cx + rx * 0.55, cy + ry * 0.55, cx, cy + ry);
      g.quadraticCurveTo(cx - rx * 0.55, cy + ry * 0.55, cx - rx, cy);
      g.quadraticCurveTo(cx - rx * 0.55, cy - ry * 0.55, cx, cy - ry);
      g.fillStyle = fill;
      g.fill();
    };
    loz(fw * 0.42, fh * 0.32, "#1c2b5a");
    loz(fw * 0.36, fh * 0.27, "#c8902e");
    loz(fw * 0.32, fh * 0.24, "#1c2b5a");
    star(g, cx, cy, fw * 0.14, fw * 0.08, 8, Math.PI / 8);
    g.fillStyle = CREAM;
    g.fill();
    disc(g, cx, cy, fw * 0.04, "#a8282a");
    for (const [x, y] of [[fx, fy], [fx + fw, fy], [fx, fy + fh], [fx + fw, fy + fh]]) {
      g.save();
      g.beginPath();
      g.rect(fx, fy, fw, fh);
      g.clip();
      disc(g, x, y, fw * 0.22, "#1c2b5a");
      disc(g, x, y, fw * 0.17, "#c8902e");
      disc(g, x, y, fw * 0.14, "#1c2b5a");
      g.restore();
    }
  });
}

/** The Greek ship aground off Kish, at sunset, with its reflection. */
function greekShip(g: G, x: number, y: number, s: number) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.06);
  g.fillStyle = "#3a1f14";
  g.beginPath();
  g.moveTo(-s * 0.5, 0);
  g.lineTo(s * 0.46, 0);
  g.lineTo(s * 0.52, -s * 0.12);
  g.lineTo(-s * 0.44, -s * 0.1);
  g.closePath();
  g.fill();
  g.fillRect(-s * 0.4, -s * 0.2, s * 0.18, s * 0.11);
  g.fillRect(-s * 0.36, -s * 0.27, s * 0.1, s * 0.08);
  g.fillRect(s * 0.1, -s * 0.16, s * 0.1, s * 0.06);
  g.fillRect(-s * 0.08, -s * 0.38, s * 0.012, s * 0.28);
  g.fillRect(s * 0.3, -s * 0.33, s * 0.012, s * 0.22);
  g.restore();
}
function dolphin(g: G, x: number, y: number, s: number) {
  g.beginPath();
  g.moveTo(x - s, y);
  g.quadraticCurveTo(x - s * 0.2, y - s * 0.9, x + s, y - s * 0.1);
  g.quadraticCurveTo(x, y - s * 0.45, x - s, y);
  g.fillStyle = "#24343f";
  g.fill();
}
function sunset(g: G, w: number, h: number, horizon: number, top = "#3a3a8a", mid = "#ff8f5a") {
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, top);
  sky.addColorStop(0.7, mid);
  sky.addColorStop(1, "#ffd08a");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, horizon);
  const sea = g.createLinearGradient(0, horizon, 0, h);
  sea.addColorStop(0, "#d78a5a");
  sea.addColorStop(1, "#1f3f66");
  g.fillStyle = sea;
  g.fillRect(0, horizon, w, h - horizon);
}

/** The tiled iwan (a pointed arch two storeys high) at the far end; Kish's has the Persian Gulf in it. */
export function archTex(lite: boolean, kish: boolean, words: { welcome: string; gulf: string }) {
  const S = lite ? 512 : 1024;
  return canvasTex(S, S, (g, w, h) => {
    g.fillStyle = COBALT;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += w / 16) for (let x = 0; x < w; x += w / 16) (star(g, x, y, w / 40, w / 70, 8, Math.PI / 8), (g.fillStyle = (x + y) % (w / 8) ? TURQ : CREAM), g.fill());
    const arch = (inset: number) => {
      const l = w * 0.14 + inset, rr = w * 0.86 - inset, top = h * 0.08 + inset, spring = h * 0.45;
      g.beginPath();
      g.moveTo(l, h);
      g.lineTo(l, spring);
      g.quadraticCurveTo(l, top + (spring - top) * 0.25, w / 2, top);
      g.quadraticCurveTo(rr, top + (spring - top) * 0.25, rr, spring);
      g.lineTo(rr, h);
      g.closePath();
    };
    arch(-w * 0.03);
    g.fillStyle = GOLD;
    g.fill();
    arch(-w * 0.015);
    g.fillStyle = WHITE;
    g.fill();
    arch(0);
    g.save();
    g.clip();
    if (kish) {
      sunset(g, w, h, h * 0.62, "#2f5fa8", "#ff9e6a");
      disc(g, w * 0.62, h * 0.55, w * 0.06, "#ffe2a0");
      greekShip(g, w * 0.42, h * 0.635, w * 0.42);
      dolphin(g, w * 0.7, h * 0.74, w * 0.05);
      dolphin(g, w * 0.76, h * 0.77, w * 0.035);
      g.fillStyle = "rgba(255,226,160,.35)";
      for (let i = 0; i < 14; i++) g.fillRect(w * 0.58 + (i % 3) * 6, h * 0.64 + i * 8, w * 0.07 - i * 2, 2);
      text(g, words.gulf, w / 2, h * 0.9, w * 0.06, "#fff8e6", 800);
    } else {
      g.fillStyle = "#0f2c6b";
      g.fillRect(0, 0, w, h);
      // Muqarnas, suggested: rows of small arched cells under the apex.
      for (let row = 0; row < 7; row++) {
        const y = h * 0.12 + row * h * 0.045, n = 3 + row * 2, cw = (w * 0.12 + row * w * 0.09) / n;
        for (let i = 0; i < n; i++) {
          const x = w / 2 - (n * cw) / 2 + i * cw;
          g.beginPath();
          g.moveTo(x, y + h * 0.045);
          g.quadraticCurveTo(x + cw / 2, y - h * 0.02, x + cw, y + h * 0.045);
          g.closePath();
          g.fillStyle = (i + row) % 2 ? TURQ : CREAM;
          g.fill();
          g.strokeStyle = GOLD;
          g.lineWidth = 1.5;
          g.stroke();
        }
      }
      star(g, w / 2, h * 0.66, w * 0.16, w * 0.095, 8, Math.PI / 8);
      g.fillStyle = TURQ;
      g.fill();
      g.strokeStyle = GOLD;
      g.lineWidth = w * 0.008;
      g.stroke();
      star(g, w / 2, h * 0.66, w * 0.07, w * 0.04, 8, 0);
      g.fillStyle = GOLD;
      g.fill();
      text(g, words.welcome, w / 2, h * 0.9, w * 0.07, GOLD, 800);
    }
    g.restore();
  });
}

export type PosterKind = "isfahan" | "kish" | "persepolis" | "yazd";
/** A lightbox poster of a place in Iran, its name in Persian and English. */
export function posterTex(lite: boolean, kind: PosterKind) {
  const W = lite ? 256 : 512, H = W * 1.5;
  return canvasTex(W, H, (g, w, h) => {
    const hz = h * 0.6;
    if (kind === "isfahan") {
      sunset(g, w, h, hz, "#4a3a8f", "#ff9a5a");
      disc(g, w * 0.7, hz - h * 0.08, w * 0.07, "#ffe0a0");
      // Si-o-se-pol: a long brick bridge, two rows of arches, mirrored in the river.
      for (const flip of [1, -1]) {
        g.save();
        if (flip < 0) (g.translate(0, hz * 2 + h * 0.02), g.scale(1, -1), (g.globalAlpha = 0.45));
        g.fillStyle = "#5b3420";
        g.fillRect(0, hz - h * 0.12, w, h * 0.12);
        for (let i = 0; i < 7; i++) {
          const x = w * (0.04 + i * 0.14), aw = w * 0.09;
          g.fillStyle = flip > 0 ? "#ffcf8f" : "#c98a5a";
          g.beginPath();
          g.moveTo(x, hz);
          g.lineTo(x, hz - h * 0.05);
          g.quadraticCurveTo(x + aw / 2, hz - h * 0.09, x + aw, hz - h * 0.05);
          g.lineTo(x + aw, hz);
          g.fill();
          g.fillRect(x + aw * 0.3, hz - h * 0.11, aw * 0.4, h * 0.02);
        }
        g.restore();
      }
    } else if (kind === "kish") {
      sunset(g, w, h, hz, "#2f5fa8", "#ff9e6a");
      disc(g, w * 0.66, hz - h * 0.04, w * 0.08, "#ffe2a0");
      greekShip(g, w * 0.46, hz + h * 0.01, w * 0.8);
      dolphin(g, w * 0.78, hz + h * 0.1, w * 0.06);
    } else if (kind === "persepolis") {
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, "#3d78c0");
      sky.addColorStop(1, "#f3d29a");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#b98a5a";
      g.fillRect(0, hz, w, h - hz);
      g.fillStyle = "#8a6440";
      g.fillRect(0, hz - h * 0.02, w, h * 0.04);
      const tall = [0.42, 0.38, 0.42, 0.2, 0.42, 0.33];
      tall.forEach((t, i) => {
        const x = w * (0.1 + i * 0.16), ch = h * t;
        g.fillStyle = "#a07850";
        g.fillRect(x, hz - ch, w * 0.04, ch);
        if (t > 0.35) g.fillRect(x - w * 0.025, hz - ch - h * 0.025, w * 0.09, h * 0.025);
      });
    } else {
      const sky = g.createLinearGradient(0, 0, 0, hz);
      sky.addColorStop(0, "#1f2f66");
      sky.addColorStop(1, "#f0a860");
      g.fillStyle = sky;
      g.fillRect(0, 0, w, h);
      g.fillStyle = "#c9955f";
      g.fillRect(0, hz, w, h - hz);
      // Windcatchers (badgir) over mud-brick roofs, a dome between them.
      g.fillStyle = "#9a6a3e";
      g.fillRect(0, hz - h * 0.08, w, h * 0.08);
      for (const [x, t] of [[0.12, 0.3], [0.38, 0.22], [0.76, 0.34]]) {
        g.fillStyle = "#a8774a";
        g.fillRect(w * x, hz - h * t, w * 0.12, h * t);
        g.fillStyle = "#4a2f1c";
        for (let k = 0; k < 3; k++) g.fillRect(w * x + w * (0.015 + k * 0.035), hz - h * t + h * 0.02, w * 0.018, h * 0.08);
      }
      g.beginPath();
      g.arc(w * 0.6, hz - h * 0.08, w * 0.1, Math.PI, 0);
      g.fillStyle = "#b5845a";
      g.fill();
    }
    const names: Record<PosterKind, [string, string]> = { isfahan: ["اصفهان", "Isfahan · Si-o-se-pol"], kish: ["کیش", "Kish · the Greek ship"], persepolis: ["تخت جمشید", "Persepolis"], yazd: ["یزد", "Yazd · windcatchers"] };
    const band = g.createLinearGradient(0, h * 0.78, 0, h);
    band.addColorStop(0, "rgba(10,14,30,0)");
    band.addColorStop(0.35, "rgba(10,14,30,.75)");
    band.addColorStop(1, "rgba(10,14,30,.9)");
    g.fillStyle = band;
    g.fillRect(0, h * 0.74, w, h * 0.26);
    text(g, names[kind][0], w / 2, h * 0.86, w * 0.14, "#fff3d6", 800);
    text(g, names[kind][1], w / 2, h * 0.94, w * 0.055, "#e8dcc4", 600);
    g.strokeStyle = GOLD;
    g.lineWidth = w * 0.02;
    g.strokeRect(0, 0, w, h);
  });
}

/** A hanging fabric banner for the season (pomegranates for Yalda, sprouts and a goldfish for Nowruz). */
export function bannerTex(lite: boolean, season: MallSeason, words: { a: string; b: string }) {
  const W = lite ? 128 : 256, H = W * 3;
  return canvasTex(W, H, (g, w, h) => {
    const bg = season === "yalda" ? ["#7a0f1c", "#4a0710"] : season === "nowruz" ? ["#1f7a44", "#0f4a28"] : [COBALT, "#0f2c6b"];
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, bg[0]);
    grd.addColorStop(1, bg[1]);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = GOLD;
    g.lineWidth = w * 0.03;
    g.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
    text(g, words.a, w / 2, h * 0.14, w * 0.17, GOLD, 800, w * 0.84);
    const cx = w / 2, cy = h * 0.47;
    if (season === "yalda") {
      disc(g, cx, cy, w * 0.27, "#c0182c");
      disc(g, cx - w * 0.08, cy - w * 0.08, w * 0.07, "rgba(255,255,255,.25)");
      star(g, cx, cy - w * 0.27, w * 0.08, w * 0.04, 5, -Math.PI / 2);
      g.fillStyle = "#8a0f1c";
      g.fill();
      // A watermelon slice under it.
      g.beginPath();
      g.arc(cx, cy + w * 0.5, w * 0.3, Math.PI, 0);
      g.fillStyle = "#2e7d32";
      g.fill();
      g.beginPath();
      g.arc(cx, cy + w * 0.5, w * 0.25, Math.PI, 0);
      g.fillStyle = "#e53950";
      g.fill();
      for (let i = 0; i < 6; i++) disc(g, cx - w * 0.15 + i * w * 0.06, cy + w * 0.4 + (i % 2) * w * 0.04, w * 0.012, "#1b1b1b");
    } else if (season === "nowruz") {
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = i % 2 ? "#7ed957" : "#4caf50";
        g.lineWidth = w * 0.02;
        g.beginPath();
        g.moveTo(cx - w * 0.22 + i * w * 0.017, cy + w * 0.12);
        g.lineTo(cx - w * 0.24 + i * w * 0.019, cy - w * 0.2);
        g.stroke();
      }
      g.fillStyle = "#fff3d6";
      g.fillRect(cx - w * 0.28, cy + w * 0.1, w * 0.56, w * 0.08);
      g.beginPath();
      g.ellipse(cx, cy + w * 0.52, w * 0.12, w * 0.06, 0, 0, Math.PI * 2);
      g.fillStyle = "#ff8a1f";
      g.fill();
    } else {
      star(g, cx, cy, w * 0.3, w * 0.18, 8, Math.PI / 8);
      g.fillStyle = TURQ;
      g.fill();
      star(g, cx, cy, w * 0.14, w * 0.08, 8, 0);
      g.fillStyle = GOLD;
      g.fill();
    }
    text(g, words.b, w / 2, h * 0.86, w * 0.15, "#fff3d6", 800, w * 0.84);
  });
}

/** The tablecloth (termeh) under the Haft-sin: deep red with rows of gold paisleys. */
export function termehTex() {
  return canvasTex(
    256,
    256,
    (g, w) => {
      g.fillStyle = "#7a1420";
      g.fillRect(0, 0, w, w);
      for (let y = 16; y < w; y += 42)
        for (let x = 16 + ((y / 42) % 2) * 21; x < w; x += 42) {
          g.beginPath();
          g.moveTo(x, y + 12);
          g.bezierCurveTo(x - 12, y + 6, x - 8, y - 12, x + 4, y - 10);
          g.quadraticCurveTo(x + 10, y - 4, x + 6, y + 2);
          g.quadraticCurveTo(x + 2, y + 8, x, y + 12);
          g.fillStyle = (x + y) % 3 ? GOLD : "#2a7f72";
          g.fill();
        }
      g.strokeStyle = GOLD;
      g.lineWidth = 6;
      g.strokeRect(3, 3, w - 6, w - 6);
    },
    { repeat: true },
  );
}

/** What's outside the glass doors: bright daylight over a plaza (Kish: palms and the sea). */
export function outsideTex(lite: boolean, kish: boolean) {
  const W = lite ? 256 : 512;
  return canvasTex(W, W / 2, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#9fd0ff");
    sky.addColorStop(0.62, "#f4fbff");
    sky.addColorStop(0.63, kish ? "#7fd6e0" : "#e6e1d6");
    sky.addColorStop(1, kish ? "#f1e2b8" : "#cfc7b6");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    if (kish)
      for (const x of [0.12, 0.3, 0.72, 0.9]) {
        g.strokeStyle = "#6a5a40";
        g.lineWidth = w * 0.012;
        g.beginPath();
        g.moveTo(w * x, h);
        g.quadraticCurveTo(w * (x + 0.02), h * 0.6, w * x, h * 0.3);
        g.stroke();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          g.strokeStyle = "#3f7a3a";
          g.lineWidth = w * 0.01;
          g.beginPath();
          g.moveTo(w * x, h * 0.3);
          g.quadraticCurveTo(w * x + Math.cos(a) * w * 0.05, h * 0.26, w * x + Math.cos(a) * w * 0.07, h * 0.3 + Math.abs(Math.sin(a)) * h * 0.08);
          g.stroke();
        }
      }
    else
      for (let i = 0; i < 9; i++) (g.fillStyle = `rgba(180,175,165,${0.4 + (i % 3) * 0.15})`), g.fillRect(w * (i / 9), h * (0.35 + (i % 4) * 0.05), w * 0.09, h * 0.3);
  });
}

/** The escalator's steps: grooved metal with a yellow edge (scrolled as they move). */
export function stepsTex() {
  return canvasTex(
    64,
    64,
    (g, w) => {
      g.fillStyle = "#3b3f45";
      g.fillRect(0, 0, w, w);
      for (let x = 2; x < w; x += 4) (g.fillStyle = "#23262a"), g.fillRect(x, 0, 2, w);
      g.fillStyle = "#e5b522";
      g.fillRect(0, 0, w, 4);
    },
    { repeat: true },
  );
}

/** A round soft glow (sparkles, dust, lamps), white: tinted by the material. */
export function glowTex() {
  return canvasTex(
    64,
    64,
    (g, w) => {
      const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      r.addColorStop(0, "rgba(255,255,255,1)");
      r.addColorStop(0.25, "rgba(255,255,255,.55)");
      r.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = r;
      g.fillRect(0, 0, w, w);
    },
    { srgb: false },
  );
}

/** A shaft of sunlight: bright at the top (v = 1), gone at the bottom, soft at its sides. Also the floor's light pools. */
export function shaftTex() {
  return canvasTex(
    64,
    256,
    (g, w, h) => {
      const img = g.createImageData(w, h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const u = x / (w - 1), v = 1 - y / (h - 1), side = Math.sin(u * Math.PI) ** 1.6, a = side * v ** 1.4;
          const i = (y * w + x) * 4;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
          img.data[i + 3] = Math.round(a * 255);
        }
      g.putImageData(img, 0, 0);
    },
    { srgb: false },
  );
}

export type SignCell = { u0: number; v0: number; u1: number; v1: number };
/** Every shop's sign on one atlas (one draw for all of them): its emoji and name, lit, on the shop's colour. */
export function signAtlas(lite: boolean, signs: { name: string; emoji: string; color: string }[]): { tex: THREE.CanvasTexture; cells: SignCell[] } {
  const cw = lite ? 256 : 512, ch = cw / 5, cols = 2, rows = Math.ceil(signs.length / cols);
  const H = THREE.MathUtils.ceilPowerOfTwo(Math.max(1, rows) * ch), W = cw * cols;
  const cells: SignCell[] = [];
  const tex = canvasTex(W, H, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, W, H);
    signs.forEach((s, i) => {
      const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      const c = new THREE.Color(s.color), dark = `#${c.clone().multiplyScalar(0.35).getHexString()}`;
      const grd = g.createLinearGradient(0, y, 0, y + ch);
      grd.addColorStop(0, dark);
      grd.addColorStop(1, "#0b0b10");
      g.fillStyle = grd;
      g.fillRect(x, y, cw, ch);
      g.fillStyle = s.color;
      g.fillRect(x, y + ch - 5, cw, 5);
      g.font = `${ch * 0.62}px ${FONT}`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(s.emoji, x + ch * 0.55, y + ch * 0.5);
      text(g, s.name, x + ch * 1.1 + (cw - ch * 1.25) / 2, y + ch * 0.5, ch * 0.42, "#fff6e0", 800, cw - ch * 1.4);
      cells.push({ u0: x / W, u1: (x + cw) / W, v0: 1 - (y + ch) / H, v1: 1 - y / H });
    });
  });
  return { tex, cells };
}
