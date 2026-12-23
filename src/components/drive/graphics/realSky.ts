"use client";
// The realistic city's sky and light, run from one place. Give it a moment — where the sun
// is, the weather — and it works out the whole look from the physical model: the sky table
// (lib/skyModel.ts, a few rows a frame, so a phone never drops a frame over it), the sun or
// moon that casts the shadows, the air's colour, the exposure (lib/skyLight.ts), the dome
// with its clouds (skyDome.ts) and the environment map everything reflects. All of it from
// the same numbers, so the sky, the light on the walls and the far haze always agree.
import * as THREE from "three";
import { Air, SkyBake, type RGB } from "@/lib/skyModel";
import { airRing, composeSky, lightFor, WHITE, type LightIn, type SkyLight } from "@/lib/skyLight";
import { sunVector } from "@/lib/daylight";
import type { CloudSpec } from "./quality";
import { SKY_H, SKY_W, SkyDome } from "./skyDome";

export type Moment = {
  /** Where the sun is (degrees; azimuth clockwise from north). */
  elevation: number;
  azimuth: number;
  /** 0 day … 1 night. */
  night: number;
  overcast: number;
  /** How much of the direct light the weather lets through. */
  direct: number;
  /** How much of the sky the clouds cover, 0…1. */
  cover: number;
  /** How hazy the air is (1 = a clean day). */
  haze: number;
  /** The moon's phase angle (rad): 0 full, π new. */
  moonPhase: number;
};

/** Colours of the far air round the horizon (graphics/cityLight.ts reads them for the fog). */
export const AIR_COLUMNS = 8;

export type RealLight = SkyLight & {
  /** Towards the light that casts the shadows (never quite level: a shadow has to end somewhere). */
  dir: THREE.Vector3;
  /** Where the sun or moon really stands in the sky. */
  sky: THREE.Vector3;
  /** The far air's colour from the sun's side of the horizon (`az`, a unit x/z vector) round to the opposite one, AIR_COLUMNS × RGB. */
  air: Float32Array;
  az: THREE.Vector2;
};

/** The moon's height (degrees) — it stands opposite the sun, high enough to light the streets. */
const MOON_EL = 36;
/** The light that casts shadows never sinks below this (its sine; about 6°). */
const LOWEST = 0.105;

export class RealSky {
  readonly dome: SkyDome;
  light: RealLight | null = null;
  /** Called when a new light is worked out (at once for a jump, a few frames later as the sun moves). */
  onLight: (l: RealLight) => void = () => {};
  private airs = new Map<number, Air>();
  private skies = new Map<string, SkyBake>();
  private want: { m: Moment; bakes: SkyBake[] } | null = null;
  private last: Moment | null = null;
  private pmrem: THREE.PMREMGenerator;
  private env: THREE.WebGLRenderTarget | null = null;
  private envKey = "";
  private sunDir = new THREE.Vector3();
  private moonDir = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, private scene: THREE.Scene, noise: THREE.Texture, o: { clouds: CloudSpec | null; stars: number }) {
    this.dome = new SkyDome(renderer, noise, o);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    scene.add(this.dome.group);
  }

  private bake(haze: number, sine: number) {
    // A hair's breadth of sun height doesn't show: tables are shared within it, and the last few kept.
    const h = Math.round(haze * 4) / 4, y = Math.round(sine * 400) / 400, key = h + "|" + y;
    let b = this.skies.get(key);
    if (!b) {
      let air = this.airs.get(h);
      if (!air) this.airs.set(h, (air = new Air(h)));
      this.skies.set(key, (b = new SkyBake(air, y, SKY_W, SKY_H)));
      if (this.skies.size > 8) this.skies.delete(this.skies.keys().next().value!);
    }
    return b;
  }

  /** A new moment. `now`: work it all out at once (the first one, or the player picked another time or weather). */
  set(m: Moment, now: boolean) {
    const sine = Math.sin(THREE.MathUtils.degToRad(m.elevation)), bakes = [this.bake(m.haze, sine)];
    // The moon's sky only where some of it can be seen.
    if (sine < -0.03) bakes.push(this.bake(m.haze, Math.sin(THREE.MathUtils.degToRad(MOON_EL))));
    this.want = { m, bakes };
    this.last = m;
    if (now) this.finish(Infinity);
  }

  /** The GPU lost its textures (a restored context): paint and bake it all again. */
  rebuild() {
    this.dome.rebuild();
    this.env = null;
    this.envKey = "";
    if (this.last) this.set(this.last, true);
  }

  private finish(rows: number): boolean {
    const w = this.want;
    if (!w) return false;
    for (const b of w.bakes) if (!b.done && !b.step(rows)) return false;
    this.want = null;
    const { m } = w, [sunSky, moonSky] = w.bakes, v = [0, 0, 0];
    sunVector(m.elevation, m.azimuth, v);
    this.sunDir.set(v[0], v[1], v[2]);
    sunVector(MOON_EL, (m.azimuth + 180) % 360, v);
    this.moonDir.set(v[0], v[1], v[2]);
    const o: LightIn = { sunY: this.sunDir.y, moonY: this.moonDir.y, night: m.night, overcast: m.overcast, direct: m.direct };
    const table = composeSky(sunSky.out, moonSky?.out ?? null, SKY_W, SKY_H, o);
    const sunT = sunSky.air.sunAtGround(this.sunDir.y), moonT = sunSky.air.sunAtGround(this.moonDir.y);
    const l = lightFor(table, SKY_W, SKY_H, sunT, moonT, o), from = l.moon ? this.moonDir : this.sunDir;
    const dir = from.clone().setY(Math.max(from.y, LOWEST)).normalize();
    this.light = { ...l, dir, sky: from.clone(), air: airRing(table, SKY_W, SKY_H, AIR_COLUMNS), az: new THREE.Vector2(this.sunDir.x, this.sunDir.z).normalize() };

    const col = (c: RGB, k = 1) => new THREE.Color(c[0] * k, c[1] * k, c[2] * k), white = (c: RGB) => c.map((v, i) => v * WHITE[i]) as RGB;
    // The clouds up there still catch the sun for a while after the streets have lost it.
    const high = sunSky.air.sun(3, Math.max(-0.05, this.sunDir.y)), lit = l.moon ? col(l.sun) : col(white(high), 5 * Math.max(0.12, m.direct));
    this.dome.set({
      table, sunDir: this.sunDir, moonDir: this.moonDir, light: from, lightCol: lit, ambient: col(l.ambient), sunCol: l.moon ? new THREE.Color(0, 0, 0) : col(white(sunT), Math.pow(m.direct, 2)),
      groundSun: col(l.sun, Math.max(0, dir.y)), night: m.night, overcast: m.overcast, cover: m.cover, moonPhase: m.moonPhase,
    });
    // What glass, paint and water reflect and what lights the shade: only re-rendered when the sky looks different.
    const q = (n: number) => Math.round(n * 40), key = [q(this.sunDir.x), q(this.sunDir.y), q(this.sunDir.z), q(m.overcast), q(m.night), q(m.cover), q(m.haze / 4)].join();
    if (key !== this.envKey) {
      this.envKey = key;
      const next = this.dome.bakeEnvironment(this.pmrem);
      this.env?.dispose();
      this.env = next;
      this.scene.environment = next.texture;
    }
    this.scene.environmentIntensity = l.fill;
    this.onLight(this.light);
    return true;
  }

  /** Every frame. `x`, `z`: where the player is. */
  update(cam: THREE.Vector3, time: number, dt: number, x: number, z: number) {
    if (this.want) this.finish(3);
    this.dome.update(cam, time, dt, x, z);
  }

  dispose() {
    this.scene.remove(this.dome.group);
    this.dome.dispose();
    this.env?.dispose();
    this.pmrem.dispose();
    this.scene.environment = null;
  }
}
