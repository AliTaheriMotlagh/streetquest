// The camera's automatic exposure, worked like an eye: out of a dark alley the square is
// dazzling for a moment, under a bridge the shade slowly opens up. The renderer measures the
// picture (a tiny copy of it, graphics/post.ts), this decides how far to open up — part of
// the way only, so a dark street stays darker than a bright one — and how fast. Pure; tests
// drive it.

/** The size of the metered copy of the picture. */
export const METER_W = 16, METER_H = 9;
/** The meter writes the logarithm of the light in two bytes: from 2^LO, over SPAN stops. */
export const METER_LO = -12, METER_SPAN = 18;

/** How the scene is metered: `key` is the light (after exposure) an average picture should have; `pull` how much of the way there the eye goes; `min`, `max` the furthest it stops down or opens up. */
export type EyeLook = { key: number; pull: number; min: number; max: number };

/** How much each spot counts: the middle most, the sky (the upper part) less than the street, so clouds don't black out the road. */
export function meterWeight(x: number, y: number): number {
  const u = (x + 0.5) / METER_W - 0.5, v = (y + 0.5) / METER_H - 0.45, up = Math.min(1, Math.max(0, ((y + 0.5) / METER_H - 0.55) / 0.3));
  return Math.exp(-(u * u * 5 + v * v * 6)) * (1 - 0.65 * up);
}
const WEIGHTS = Float32Array.from({ length: METER_W * METER_H }, (_, i) => meterWeight(i % METER_W, Math.floor(i / METER_W)));

/** The picture's light from the meter's pixels (RGBA8, bottom row first): a weighted geometric mean, so one lamp or window doesn't decide it. */
export function meterLight(px: ArrayLike<number>): number {
  let s = 0, w = 0;
  for (let i = 0; i < WEIGHTS.length; i++) {
    s += ((px[i * 4] + px[i * 4 + 1] / 255) / 255) * WEIGHTS[i];
    w += WEIGHTS[i];
  }
  return Math.pow(2, METER_LO + (s / w) * METER_SPAN);
}

/** What the exposure should be multiplied by for a picture this bright. */
export function eyeGain(light: number, exposure: number, look: EyeLook): number {
  const seen = Math.max(1e-6, light * exposure);
  return Math.min(look.max, Math.max(look.min, Math.pow(look.key / seen, look.pull)));
}

/** Seconds for the eye to cover most of the way: quick into the light, slow into the dark. */
const TO_BRIGHT = 0.45, TO_DARK = 1.3;

export class Eye {
  /** What the exposure is multiplied by now. */
  gain = 1;
  private want = 1;
  private fresh = true;

  /** A new measurement. After a cut the eye is there at once. */
  see(light: number, exposure: number, look: EyeLook) {
    this.want = eyeGain(light, exposure, look);
    if (this.fresh) this.gain = this.want;
    this.fresh = false;
  }
  /** Another view altogether (a respawn, another time of day): the next measurement counts at once. */
  cut() {
    this.fresh = true;
  }
  /** Leave it alone (a scene with its own fixed exposure). */
  rest() {
    this.gain = this.want = 1;
    this.fresh = true;
  }
  step(dt: number): number {
    const a = Math.log(this.gain), b = Math.log(this.want), k = 1 - Math.exp(-dt / (b < a ? TO_BRIGHT : TO_DARK));
    return (this.gain = Math.exp(a + (b - a) * k));
  }
}
