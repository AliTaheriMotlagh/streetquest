// The sky worked out from physics: how air (Rayleigh), dust and smog (Mie) and ozone scatter
// and absorb the sun's light, with the light bounced around in the air more than once
// (Hillaire 2020, "A Scalable and Production Ready Sky and Atmosphere"). Everything that
// lights the 3D city comes from this one model — the sky you see, the colour and strength of
// the sun, the light from the sky, the far air's colour — so they always agree, at any hour.
// Pure: plain numbers in, plain arrays out (graphics/skyDome.ts puts them on the GPU, tests
// drive it directly). Distances in km, radiance for a sun of 1 above the air.

export type RGB = [number, number, number];

const RG = 6360, RT = 6460;
/** Scattering of clean air, of haze, and what ozone swallows (km⁻¹, at the ground / at its layer). */
const RAY: RGB = [5.802e-3, 13.558e-3, 33.1e-3], MIE_S = 3.996e-3, MIE_A = 4.4e-3, OZONE: RGB = [0.65e-3, 1.881e-3, 0.085e-3];
const H_RAY = 8, H_MIE = 1.2;
/** Where we stand (km): a little above the sea, so the horizon isn't a wall of dust. */
const EYE = 0.35;
/** How much of the light the ground sends back up. */
const GROUND = 0.25;

const dens = (h: number) => ({ r: Math.exp(-h / H_RAY), m: Math.exp(-h / H_MIE), o: Math.max(0, 1 - Math.abs(h - 25) / 15) });

/** Distance from a point at radius `r` along a ray (`mu` = cosine from straight up) to the top of the air, or to the ground if that comes first. */
export function rayLength(r: number, mu: number): { d: number; ground: boolean } {
  const disc = r * r * (mu * mu - 1);
  const g = disc + RG * RG;
  if (mu < 0 && g >= 0) {
    const d = -r * mu - Math.sqrt(g);
    if (d > 0) return { d, ground: true };
  }
  return { d: Math.max(0, -r * mu + Math.sqrt(Math.max(0, disc + RT * RT))), ground: false };
}

const NH = 24, NM = 96;
/** Table position ↔ height: finer near the ground, where the air is. */
const hOf = (i: number) => 100 * (i / (NH - 1)) ** 2;
/** …and ↔ cosine of the sun's angle: finer round the horizon. */
const muOf = (j: number) => {
  const x = (j / (NM - 1)) * 2 - 1;
  return Math.sign(x) * x * x;
};

/**
 * One kind of air: how hazy it is (`haze` 1 = a clear day over a clean city; 3 = Tehran under
 * its smog; 8 = overcast murk). Builds the table of how much sunlight reaches any height once.
 */
export class Air {
  private T = new Float32Array(NH * NM * 3);

  constructor(readonly haze = 1) {
    const ext = (MIE_S + MIE_A) * haze;
    for (let i = 0; i < NH; i++)
      for (let j = 0; j < NM; j++) {
        const r = RG + hOf(i), mu = muOf(j), { d } = rayLength(r, mu);
        let or = 0, om = 0, oo = 0;
        const N = 32;
        for (let k = 0; k < N; k++) {
          // Closer steps near the start: that's where the air is thick.
          const a = (k / N) ** 2 * d, b = ((k + 1) / N) ** 2 * d, t = (a + b) / 2;
          const h = Math.max(0, Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG), q = dens(h), ds = b - a;
          (or += q.r * ds), (om += q.m * ds), (oo += q.o * ds);
        }
        const o = (i * NM + j) * 3;
        for (let c = 0; c < 3; c++) this.T[o + c] = Math.exp(-(RAY[c] * or + ext * om + OZONE[c] * oo));
      }
  }

  /** How much of the sun's light gets to height `h` (km) with the sun at `mu` (cosine from overhead); 0 with the ground in the way. */
  sun(h: number, mu: number, out: RGB = [0, 0, 0]): RGB {
    const r = RG + Math.max(0, h);
    // The sun's disc is half a degree wide: it goes behind the ground over that, not at once.
    const horizon = -Math.sqrt(Math.max(0, 1 - (RG / r) ** 2));
    const seen = Math.min(1, Math.max(0, (mu - horizon + 0.0047) / 0.0094));
    if (seen <= 0) return (out[0] = out[1] = out[2] = 0), out;
    const x = Math.sqrt(Math.min(1, Math.max(0, h / 100))) * (NH - 1), y = ((Math.sign(mu) * Math.sqrt(Math.abs(mu)) + 1) / 2) * (NM - 1);
    const i = Math.min(NH - 2, Math.floor(x)), j = Math.min(NM - 2, Math.floor(y)), fx = x - i, fy = y - j, T = this.T;
    const a = (i * NM + j) * 3, b = a + 3, c = a + NM * 3, d = c + 3;
    for (let k = 0; k < 3; k++) out[k] = ((T[a + k] * (1 - fy) + T[b + k] * fy) * (1 - fx) + (T[c + k] * (1 - fy) + T[d + k] * fy) * fx) * seen;
    return out;
  }

  /** Sunlight at the ground (a white sun of 1 above the air). `sunY`: the sine of its height. */
  sunAtGround(sunY: number): RGB {
    return this.sun(EYE, sunY);
  }
}

const rayleigh = (c: number) => (3 / (16 * Math.PI)) * (1 + c * c);
/** Cornette–Shanks: haze scatters mostly forwards, so the sky glows round the sun. */
const G = 0.8;
const mie = (c: number) => ((3 / (8 * Math.PI)) * (1 - G * G) * (1 + c * c)) / ((2 + G * G) * Math.pow(Math.max(1e-4, 1 + G * G - 2 * G * c), 1.5));

const MS_H = [0, 1, 3, 7, 14, 25, 45, 80];
/** Light that has bounced around in the air more than once, at a few heights (Hillaire's closed form of all orders). */
function multiScatter(air: Air, sunY: number): Float32Array {
  const out = new Float32Array(MS_H.length * 3), T: RGB = [0, 0, 0];
  const sunX = Math.sqrt(Math.max(0, 1 - sunY * sunY));
  MS_H.forEach((h0, hi) => {
    const L2 = [0, 0, 0], F = [0, 0, 0], r0 = RG + Math.max(0.01, h0);
    const NT = 6, NP = 6, N = 14;
    for (let a = 0; a < NT; a++)
      for (let b = 0; b < NP; b++) {
        const mu = ((a + 0.5) / NT) * 2 - 1, ph = ((b + 0.5) / NP) * Math.PI, s = Math.sqrt(1 - mu * mu);
        const dx = s * Math.cos(ph), { d, ground } = rayLength(r0, mu);
        const tr = [1, 1, 1];
        for (let k = 0; k < N; k++) {
          const t0 = (k / N) ** 2 * d, t1 = ((k + 1) / N) ** 2 * d, t = (t0 + t1) / 2, ds = t1 - t0;
          const px = dx * t, py = r0 + mu * t, pz = s * Math.sin(ph) * t, r = Math.hypot(px, py, pz), h = Math.max(0, r - RG), q = dens(h);
          air.sun(h, (px * sunX + py * sunY) / r, T);
          for (let c = 0; c < 3; c++) {
            const sc = RAY[c] * q.r + MIE_S * air.haze * q.m, ex = sc + MIE_A * air.haze * q.m + OZONE[c] * q.o;
            const st = Math.exp(-ex * ds), w = tr[c] * (ex > 1e-9 ? (1 - st) / ex : ds);
            L2[c] += (sc * T[c] * w) / (4 * Math.PI);
            F[c] += sc * w;
            tr[c] *= st;
          }
        }
        if (ground) {
          const px = dx * d, py = r0 + mu * d, pz = s * Math.sin(ph) * d, r = Math.hypot(px, py, pz), up = Math.max(0, (px * sunX + py * sunY) / r);
          air.sun(0, (px * sunX + py * sunY) / r, T);
          for (let c = 0; c < 3; c++) L2[c] += (tr[c] * T[c] * up * GROUND) / Math.PI;
        }
      }
    const n = NT * NP;
    for (let c = 0; c < 3; c++) out[hi * 3 + c] = L2[c] / n / (1 - Math.min(0.95, F[c] / n));
  });
  return out;
}

/** Elevation (sine) of row `v` (0…1) in a baked sky: rows crowd towards the horizon, where the colours change fastest. */
export const rowSine = (v: number) => Math.sin(v * v * (Math.PI / 2));
/** The row a direction's sine of elevation falls on (the inverse; graphics/skyDome.ts does the same in GLSL). */
export const sineRow = (s: number) => Math.sqrt(Math.asin(Math.min(1, Math.max(0, s))) / (Math.PI / 2));

/**
 * The whole sky as a table: `W` columns of angle round from the sun (0…π — it's symmetrical),
 * `H` rows from the horizon up (rowSine), RGB each. `sunY`: the sine of the sun's height
 * (negative after sunset: the sky still glows from the light above the Earth's shadow).
 * Worked out a few rows at a time (`step`), so a phone never drops a frame over it.
 */
export class SkyBake {
  readonly out: Float32Array;
  private row = 0;
  private ms: Float32Array | null = null;

  constructor(readonly air: Air, readonly sunY: number, readonly W = 64, readonly H = 40, private steps = 22) {
    this.out = new Float32Array(W * H * 3);
  }

  get done() {
    return this.row >= this.H;
  }

  /** Work out the next `rows` rows; true once the whole sky is done. */
  step(rows = Infinity): boolean {
    const { air, sunY, W, H, steps, out } = this;
    this.ms ??= multiScatter(air, sunY);
    const ms = this.ms, T: RGB = [0, 0, 0], end = Math.min(H, this.row + rows);
    const sunX = Math.sqrt(Math.max(0, 1 - sunY * sunY)), r0 = RG + EYE, mieS = MIE_S * air.haze, mieA = MIE_A * air.haze;
    for (let y = this.row; y < end; y++) {
      const sy = Math.max(0.0015, rowSine(y / (H - 1))), cy = Math.sqrt(1 - sy * sy), { d } = rayLength(r0, sy);
      for (let x = 0; x < W; x++) {
        const az = (x / (W - 1)) * Math.PI, dx = cy * Math.cos(az), dz = cy * Math.sin(az), ct = dx * sunX + sy * sunY;
        const pr = rayleigh(ct), pm = mie(ct);
        let t0r = 1, t0g = 1, t0b = 1, lr = 0, lg = 0, lb = 0;
        for (let k = 0; k < steps; k++) {
          const a = (k / steps) ** 2 * d, b = ((k + 1) / steps) ** 2 * d, t = (a + b) / 2, ds = b - a;
          const px = dx * t, py = r0 + sy * t, pz = dz * t, r = Math.sqrt(px * px + py * py + pz * pz), h = Math.max(0, r - RG);
          const qr = Math.exp(-h / H_RAY), qm = Math.exp(-h / H_MIE), qo = Math.max(0, 1 - Math.abs(h - 25) / 15);
          air.sun(h, (px * sunX + py * sunY) / r, T);
          let mi = 0;
          while (mi < MS_H.length - 2 && h > MS_H[mi + 1]) mi++;
          const mk = Math.min(1, (h - MS_H[mi]) / (MS_H[mi + 1] - MS_H[mi])), m0 = mi * 3, me = mieS * qm;
          const mr = ms[m0] + (ms[m0 + 3] - ms[m0]) * mk, mg = ms[m0 + 1] + (ms[m0 + 4] - ms[m0 + 1]) * mk, mb = ms[m0 + 2] + (ms[m0 + 5] - ms[m0 + 2]) * mk;
          const r1 = RAY[0] * qr, g1 = RAY[1] * qr, b1 = RAY[2] * qr;
          const xr = r1 + me + mieA * qm + OZONE[0] * qo, xg = g1 + me + mieA * qm + OZONE[1] * qo, xb = b1 + me + mieA * qm + OZONE[2] * qo;
          const er = Math.exp(-xr * ds), eg = Math.exp(-xg * ds), eb = Math.exp(-xb * ds);
          lr += ((r1 * pr + me * pm) * T[0] + (r1 + me) * mr) * t0r * (xr > 1e-9 ? (1 - er) / xr : ds);
          lg += ((g1 * pr + me * pm) * T[1] + (g1 + me) * mg) * t0g * (xg > 1e-9 ? (1 - eg) / xg : ds);
          lb += ((b1 * pr + me * pm) * T[2] + (b1 + me) * mb) * t0b * (xb > 1e-9 ? (1 - eb) / xb : ds);
          (t0r *= er), (t0g *= eg), (t0b *= eb);
        }
        const o = (y * W + x) * 3;
        (out[o] = lr), (out[o + 1] = lg), (out[o + 2] = lb);
      }
    }
    this.row = end;
    return end >= H;
  }
}

/** A whole sky at once (see SkyBake). */
export function bakeSky(air: Air, sunY: number, W = 64, H = 40, steps = 22): Float32Array {
  const b = new SkyBake(air, sunY, W, H, steps);
  b.step();
  return b.out;
}

/** The light a baked sky throws on level ground (its cosine-weighted sum over the dome). */
export function skyIrradiance(sky: Float32Array, W: number, H: number): RGB {
  const out: RGB = [0, 0, 0];
  for (let y = 0; y < H - 1; y++) {
    // A band between two rows: its share of the dome seen from below is the difference of the sines squared.
    const s0 = rowSine(y / (H - 1)), s1 = rowSine((y + 1) / (H - 1)), w = (s1 * s1 - s0 * s0) / 2;
    for (let x = 0; x < W; x++) {
      const a = (y * W + x) * 3, b = a + W * 3, k = (w * 2 * Math.PI) / (W - 1) / (x === 0 || x === W - 1 ? 2 : 1);
      for (let c = 0; c < 3; c++) out[c] += ((sky[a + c] + sky[b + c]) / 2) * k;
    }
  }
  return out;
}

/** The average colour of a baked sky a little above the horizon, from azimuth `az0` to `az1` (0 = towards the sun … 1 = away from it): the far air's colour. */
export function horizonColour(sky: Float32Array, W: number, H: number, az0: number, az1: number, upTo = 0.12): RGB {
  const out: RGB = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < H && rowSine(y / (H - 1)) <= upTo; y++)
    for (let x = Math.floor(az0 * (W - 1)); x <= Math.ceil(az1 * (W - 1)); x++, n++) for (let c = 0; c < 3; c++) out[c] += sky[(y * W + x) * 3 + c];
  return out.map((v) => v / Math.max(1, n)) as RGB;
}
