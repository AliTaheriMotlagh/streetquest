"use client";
// The realistic city's whole light, run from one object by Drive.tsx: the physical sky and
// its sun or moon (realSky.ts), the light field the streets are shaded by (cityLight.ts), the
// air, the exposure and the grade of the finished picture. Drive says what moment and weather
// it is and hands over the tiles; everything else follows from the same few numbers.
import * as THREE from "three";
import type { Sky } from "@/lib/daylight";
import { seasonAt, type Season } from "@/lib/season";
import { moonPhase } from "@/lib/skyLight";
import { readCaps } from "./caps";
import { CityLight, cityLit, type FieldTile } from "./cityLight";
import type { GraphicsEngine } from "./engine";
import { SKY_SPECS, TREE_SPECS } from "./quality";
import { RealSky, type RealLight } from "./realSky";
import { aces } from "./shaders";
import { skyNoise } from "./surfaces";
import { Grove, treesShare, type TreeSet } from "./trees";

/** What the weather does to the light (lib/daylight.ts WEATHER_LOOK). */
export type WeatherLook = { sun: number; overcast: number; fogNear: number; fogFar: number; clouds: number; rain: number };

/** The preset "sunset" keeps the sun this high (degrees): low gold light along the streets, not the last sliver of it. */
const SUNSET_EL = 7;
/** The exposure the unlit things (beacons, signs, icons, sparks) were drawn for, by day and what night adds: they keep looking the same whatever the camera does. */
const UNLIT_DAY = 0.71, UNLIT_NIGHT = 0.6;

export class RealCity {
  readonly sky: RealSky;
  /** Null on a GPU that can't draw into float textures: no shade past the shadow map, everything else as usual. */
  readonly field: CityLight | null = null;
  readonly trees: Grove;
  /** Towards the light that casts the shadows (never quite level). */
  readonly dir = new THREE.Vector3(0.3, 0.8, 0.5).normalize();
  /** Where the sun or moon really stands. */
  readonly at = this.dir.clone();
  /** The far air's colour as it shows on screen: the clear colour, the haze of things that paint themselves. */
  readonly airShown = new THREE.Color("#c3d2df");
  /** The light on level open ground (what rain streaks and dust catch). */
  readonly open = new THREE.Color(1, 1, 1);
  private w: WeatherLook = { sun: 1, overcast: 0, fogNear: 1, fogFar: 1, clouds: 0.3, rain: 0 };
  private night = 0;
  private fog = new THREE.Fog(0xffffff, 260, 1000);
  private offGpu: () => void;

  /** `clock`: the wind and rain every city material shares (world3d.ts WORLD); `lat`: where on earth, for the season. */
  constructor(private gfx: GraphicsEngine, private scene: THREE.Scene, private sun: THREE.DirectionalLight, clock: Parameters<typeof treesShare>[0], private lat: number) {
    const p = gfx.profile, spec = SKY_SPECS[p.tier], floats = readCaps().floatTargets, noise = skyNoise();
    this.sky = new RealSky(gfx.renderer, scene, noise, { clouds: floats ? spec.clouds : null, stars: spec.stars });
    this.sky.dome.animate = p.clouds;
    if (floats) this.field = new CityLight(gfx.renderer, spec.field, noise);
    treesShare(clock);
    this.trees = new Grove(TREE_SPECS[p.tier], { msaa: p.post && p.msaa > 0, shadows: p.shadows, shadowRange: p.shadowRange, anisotropy: p.anisotropy });
    scene.add(this.trees.group);
    this.sky.onLight = (l) => this.shine(l);
    scene.userData.city = true;
    scene.fog = this.fog;
    gfx.gate.prepare = cityLit;
    this.offGpu = gfx.onRestore(() => {
      this.sky.rebuild();
      this.field?.redraw();
    });
  }

  /** What a tile gives the light field (world3d.ts TileMeshes.field). */
  add(key: string, t: FieldTile, trees: TreeSet | null) {
    this.field?.add(key, t);
    this.trees.add(key, trees);
  }
  remove(key: string) {
    this.field?.remove(key);
    this.trees.remove(key);
  }

  /** The time of day and the weather. `jump`: another one was picked — work it out at once rather than over the next few frames. */
  set(s: Sky, date: Date, w: WeatherLook, jump: boolean) {
    this.w = w;
    this.season = seasonAt(date, this.lat);
    this.night = s.night;
    const live = s.live, set = !live && s.night > 0.2 && s.night < 0.6;
    this.sky.set({
      elevation: set ? SUNSET_EL : s.elevation, azimuth: s.azimuth, night: s.night, overcast: w.overcast, direct: w.sun, cover: w.clouds,
      haze: 1.5 + 2.5 * w.overcast,
      // The picked night always has a fine, nearly full moon; the live one has tonight's.
      moonPhase: live ? moonPhase(date) : 0.7,
    }, jump);
    if (jump) this.fresh = true;
  }
  private fresh = true;
  private season: Season = { autumn: 0, leaves: 1, spring: 0 };

  private shine(l: RealLight) {
    const { gfx, scene, w, night } = this, p = gfx.profile, far = p.fogFar * w.fogFar;
    this.dir.copy(l.dir);
    this.at.copy(l.sky);
    this.trees.light(l.dir, this.season);
    this.sun.color.setRGB(l.sun[0], l.sun[1], l.sun[2]);
    this.sun.intensity = 1;
    gfx.renderer.toneMappingExposure = l.exposure;
    const how = { night, overcast: w.overcast, cover: w.clouds, haze: 1.5 + 2.5 * w.overcast, far };
    CityLight.shine(l, how);
    this.field?.setLight(l, how);
    // Things the city's own shader doesn't draw (home-made materials) use three.js's fog, in the average of the air's colours.
    const air = this.fog.color.setRGB((l.airAway[0] * 2 + l.airSun[0]) / 3, (l.airAway[1] * 2 + l.airSun[1]) / 3, (l.airAway[2] * 2 + l.airSun[2]) / 3);
    this.fog.near = 260 * w.fogNear;
    this.fog.far = far;
    scene.fog = this.fog;
    gfx.renderer.setClearColor(air);
    this.airShown.setRGB(...(aces([air.r, air.g, air.b], l.exposure) as [number, number, number]));
    const up = Math.max(0, l.dir.y);
    this.open.setRGB((l.sun[0] * up + l.ambient[0]) / Math.PI, (l.sun[1] * up + l.ambient[1]) / Math.PI, (l.sun[2] * up + l.ambient[2]) / Math.PI);
    CityLight.unlit = UNLIT_DAY + UNLIT_NIGHT * night;
    // -- the finished picture
    const G = gfx.grade;
    G.eye = { key: 0.13 - 0.09 * night, pull: 0.5, min: 0.65, max: 1.5 };
    // Bloom: a breath of it by day (the sky through leaves, sun on chrome), lamps and windows at night.
    G.bloom = 0.06 + 0.14 * night;
    G.threshold = night > 0.5 ? 1.1 : 3;
    G.saturation = 1.1 - 0.2 * w.overcast;
    G.contrast = 1.08 - 0.05 * w.overcast;
    G.vignette = 0.2 + 0.06 * night;
    G.ao = 0.85;
    G.tint.setRGB(1, 1, 1);
    G.sunDir.copy(l.sky);
    G.sunColor.setRGB(l.sun[0], l.sun[1], l.sun[2]).multiplyScalar(0.25);
    // The air is in the materials themselves (cityLight.ts); the haze pass is left with the shimmer over hot tarmac.
    G.hazeDensity = G.hazeScatter = 0;
  }

  /** Every frame, before the city is drawn. `x`, `y`, `z`: where the player is. */
  update(cam: THREE.Vector3, time: number, dt: number, x: number, z: number, y = 0) {
    this.trees.update(cam, { x, y, z });
    this.sky.update(cam, time, dt, x, z);
    this.field?.update(x, z, this.sky.dome.blown, this.fresh && this.field.tiled);
    if (this.field?.tiled) this.fresh = false;
  }

  /** The adaptive controller took something away or gave it back. */
  profile() {
    const p = this.gfx.profile;
    this.sky.dome.animate = p.clouds;
    if (this.sky.light) this.shine(this.sky.light);
  }

  dispose() {
    this.offGpu();
    this.gfx.gate.prepare = null;
    this.sky.dispose();
    this.field?.dispose();
    this.trees.dispose();
    this.scene.userData.city = false;
    CityLight.drawing(false, 1);
  }
}
