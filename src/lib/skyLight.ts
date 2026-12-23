// What the sky model (skyModel.ts) means for the 3D city at one moment: the strength and
// colour of the light that casts shadows (the sun, or the moon at night), the finished sky
// table (sun + moon + the city's own glow on the haze at night), the far air's colour
// towards and away from the light, and the camera's exposure — metered from how much light
// there really is, like an eye that has got used to it. Pure; tests drive it.
import { rowSine, skyIrradiance, type RGB } from "./skyModel";

/** Sunlight above the air, in the renderer's units (a white wall in the midday sun comes out just under 1). */
export const SUN_POWER = 5;
/** The moon next to the sun: hugely brighter than life, or a street without lamps would be black. */
export const MOON_POWER = 0.075;
/** The camera's white balance, set for midday: sunlit white stone looks white, shade blue, and a low sun as warm as it is. */
export const WHITE: RGB = [0.94, 1, 1.1];
/** Sodium and LED street light on the haze over a big city, at the horizon; and the night's own deep blue, which a photograph always shows more of than the eye. */
const CITY_GLOW: RGB = [0.052, 0.034, 0.022], NIGHT_BLUE: RGB = [0.0045, 0.008, 0.017];

export type LightIn = {
  /** Sine of the sun's height; of the moon's (used once the sun is down). */
  sunY: number;
  moonY: number;
  /** 0 day … 1 night (lib/daylight.ts). */
  night: number;
  /** 0 clear … 1 overcast, and how much of the direct light still gets through. */
  overcast: number;
  direct: number;
};
export type SkyLight = {
  /** The light that casts shadows: what a surface facing it receives, RGB. */
  sun: RGB;
  /** Is it the moon? */
  moon: boolean;
  /** Light from the whole sky on level ground (with `fill`). */
  ambient: RGB;
  /** What the sky's light is multiplied by when it lights things (skyFill). */
  fill: number;
  /** The air far away, looking towards the light and away from it. */
  airSun: RGB;
  airAway: RGB;
  exposure: number;
};

export const lum = (c: RGB) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The sky next to the model's: more of the light that has bounced between ground and haze, which matters most when the sun is low. */
const skyGain = (sunY: number) => 1.7 + 0.35 * (1 - smooth(0.02, 0.45, sunY));
/**
 * How much stronger the sky lights the ground than it looks. Measured, a low sun leaves the sky
 * giving over twice what the sun does on level ground; a sky painted that bright would only be
 * white. So shade is filled in more than the picture of the sky says — most at dusk and at night.
 */
export const skyFill = (sunY: number, night: number) => 1.12 + 0.55 * (1 - smooth(0.03, 0.5, sunY)) + 0.6 * night;

/** How far the light has gone over from the sun to the moon: they swap while both are faint, just after sunset. */
export const moonShare = (sunY: number) => 1 - smooth(-0.1, -0.03, sunY);

/**
 * The finished sky: the sun's and the moon's skies (each a table for a light of 1, W × H,
 * column 0 towards the light — the moon stands opposite the sun, so its table is read
 * backwards), the city's glow low over the roofs at night, and under cloud the even grey of
 * an overcast sky. RGB radiance.
 */
export function composeSky(sunSky: Float32Array, moonSky: Float32Array | null, W: number, H: number, o: LightIn): Float32Array {
  const out = new Float32Array(W * H * 3), gain = skyGain(o.sunY), m = moonSky ? moonShare(o.sunY) * MOON_POWER * gain : 0, s = SUN_POWER * gain;
  const glow = o.night * o.night * (1 + 1.3 * o.overcast);
  for (let y = 0; y < H; y++) {
    const up = rowSine(y / (H - 1)), g = glow * (0.05 + 0.95 * Math.exp(-up * 6.5)), n = o.night * o.night;
    for (let x = 0; x < W; x++) {
      const a = (y * W + x) * 3, b = (y * W + (W - 1 - x)) * 3;
      for (let c = 0; c < 3; c++) out[a + c] = sunSky[a + c] * s * WHITE[c] + (m ? moonSky![b + c] * m : 0) + CITY_GLOW[c] * g + NIGHT_BLUE[c] * n;
    }
  }
  if (o.overcast > 0) {
    // Closed cloud: the same light, spread evenly and dimmed by the cloud's thickness, slightly
    // blue-grey, brightest overhead. (Measured overcast skies drop to a third at the horizon;
    // over a city the bright murk in front of it fills most of that back in.)
    const E = skyIrradiance(out, W, H), sunE = Math.max(0, o.sunY) * SUN_POWER, k = o.overcast;
    const L = (lum(E) * 0.9 + sunE * (0.34 - 0.16 * k)) / (Math.PI * 0.9);
    for (let y = 0; y < H; y++) {
      const v = L * (0.7 + 0.3 * rowSine(y / (H - 1)));
      for (let x = 0; x < W; x++) {
        const a = (y * W + x) * 3;
        for (let c = 0; c < 3; c++) out[a + c] += (v * [0.95, 1, 1.06][c] - out[a + c]) * k;
      }
    }
  }
  // The very horizon is the far air itself: the lowest rows run into the colour the city melts into
  // (airRing), so there is never an edge between the last roofs and the sky.
  const low = airRing(out, W, H, W), rows = airRows(H);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) out[(y * W + x) * 3 + c] += (low[x * 3 + c] - out[(y * W + x) * 3 + c]) * (1 - (y / rows) ** 2);
  return out;
}

/** Everything the scene's lights need, from a finished sky and how much of the sun the air lets through (`sunT`, `moonT`). */
export function lightFor(sky: Float32Array, W: number, H: number, sunT: RGB, moonT: RGB, o: LightIn): SkyLight {
  const moon = moonShare(o.sunY);
  const isMoon = moon >= 0.5;
  // The two never shine together: each fades to nothing as they swap.
  const swap = Math.abs(moon * 2 - 1);
  const src = isMoon ? moonT : sunT, power = (isMoon ? MOON_POWER * 1.9 : SUN_POWER) * swap * o.direct;
  // Moonlight looks blue-silver to the eye.
  const tint: RGB = isMoon ? [0.72, 0.86, 1.18] : WHITE;
  const sun = src.map((v, i) => v * power * tint[i]) as RGB;
  const fill = skyFill(o.sunY, o.night), ambient = skyIrradiance(sky, W, H).map((v) => v * fill) as RGB;
  const band = (x0: number, x1: number): RGB => {
    const c: RGB = [0, 0, 0];
    let n = 0;
    for (let y = 1; y < H && rowSine(y / (H - 1)) < 0.075; y++) for (let x = x0; x <= x1; x++, n++) for (let k = 0; k < 3; k++) c[k] += sky[(y * W + x) * 3 + k];
    return c.map((v) => v / Math.max(1, n)) as RGB;
  };
  const q = Math.round((W - 1) * 0.16);
  const airSun = isMoon ? band(W - 1 - q, W - 1) : band(0, q), airAway = isMoon ? band(0, Math.round((W - 1) * 0.6)) : band(Math.round((W - 1) * 0.4), W - 1);
  // Metering: what level ground receives, plus a share of what upright walls facing the light do. An eye only
  // partly makes up for the dark, so dusk stays dusk; street lamps set the floor at night. (Where the picture
  // itself is metered — lib/eye.ts — this is only where it starts from.)
  const upY = Math.max(0.02, isMoon ? o.moonY : o.sunY);
  const E = lum(sun) * (upY * 0.75 + 0.25 * Math.sqrt(1 - upY * upY)) + lum(ambient);
  const lamps = 0.5 * o.night;
  const exposure = Math.min(3, Math.max(0.9, 1.12 * Math.pow(3.4 / Math.max(0.05, E + lamps), 0.55)));
  return { sun, moon: isMoon, ambient, fill, airSun, airAway, exposure };
}

/** How many of the table's rows count as the far air: up to about three degrees. */
const airRows = (H: number) => {
  let rows = 1;
  while (rows < H - 1 && rowSine(rows / (H - 1)) < 0.05) rows++;
  return rows;
};
/**
 * The far air's colour all the way round, for fog that melts into the sky behind it: `n`
 * colours from straight towards the light's side (column 0) to straight away from it, each
 * the sky just above the horizon there.
 */
export function airRing(sky: Float32Array, W: number, H: number, n: number): Float32Array {
  const out = new Float32Array(n * 3), rows = airRows(H);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * (W - 1), x0 = Math.min(W - 2, Math.floor(x)), f = x - x0;
    for (let y = 1; y <= rows; y++)
      for (let c = 0; c < 3; c++) out[i * 3 + c] += (sky[(y * W + x0) * 3 + c] * (1 - f) + sky[(y * W + x0 + 1) * 3 + c] * f) / rows;
  }
  return out;
}

/** The moon's phase angle on a date (radians): 0 full, ±π new; negative while it is waning. Good to a few hours. */
export function moonPhase(date: Date): number {
  const days = date.getTime() / 86_400_000 - 10_962.76; // since the new moon of 6 January 2000
  const age = (((days / 29.530588853) % 1) + 1) % 1; // 0 new … 0.5 full … 1 new
  return (0.5 - age) * 2 * Math.PI;
}
