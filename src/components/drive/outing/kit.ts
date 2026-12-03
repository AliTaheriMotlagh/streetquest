// What every 3D outing scene is built with (sea3d.ts owns one per scene): the scene and camera, the theme's look,
// a seeded random, and helpers that remember what to dispose. A game is a `Play` (outing/*.ts): it moves its world
// each frame and says how it's going (`PlayView`, read by the HUD — SeaScreen.tsx).
import * as THREE from "three";
import type { OutingGame, OutingTheme, OutingVariant, ThemeLook } from "@/lib/outings3d";
import type { SeaInput } from "@/lib/seaFun";

export type PlayDone = null | "end" | "air" | "all" | "finish" | "time" | "quit";
/** One HUD pop (a ring, "perfect!", a gate, a crash…), by key; `t` is the game time it happened. */
export type Flash = { key: string; t: number; pts?: number };
/** How a game is going — the HUD shows what its game has (null = not this game). */
export type PlayView = {
  score: number;
  total: number;
  points: number;
  stars: number;
  t: number;
  timeLeft: number | null;
  alt: number | null;
  depth: number | null;
  air: number | null;
  speed: number | null;
  streak: number | null;
  boost: number | null;
  film: number | null;
  latG: number | null;
  latMax: number | null;
  safe: number | null;
  phase: string;
  flash: Flash | null;
  done: PlayDone;
  /** Extra result lines: [label (English, t() at the HUD), value]. */
  lines: [string, string | number][];
};
export const BLANK: PlayView = { score: 0, total: 0, points: 0, stars: 0, t: 0, timeLeft: null, alt: null, depth: null, air: null, speed: null, streak: null, boost: null, film: null, latG: null, latMax: null, safe: null, phase: "", flash: null, done: null, lines: [] };

export type Play = {
  /** Move the game on by dt (0 while the intro card is up — the world still moves by `kit.time`). */
  tick(dt: number, input: SeaInput, aspect: number): void;
  view(): PlayView;
  /** The point the camera circles when you drag to look or while waiting to start. */
  focus: THREE.Vector3;
  /** Drag to look (px): the cable car turns the camera itself; other games let Sea orbit. */
  look?(dx: number, dy: number): boolean;
  /** The action button (shutter, boost…) pressed once. */
  act?(): void;
  /** Camera views it has (chase, side, rider's eyes…), and switching to the next. */
  cams?: number;
  setCam?(i: number): void;
  /** How the intro's slow circle tilts (rad, < 0 rises over the focus; default −0.28). Under water: level. */
  introPitch?: number;
  /** Where the next goal is (ring, gate, flag): the HUD puts a marker on it, or an arrow at the edge. */
  target?(): THREE.Vector3 | null;
  /** What to hear: wind 0..1, engine 0..1 (and its pitch 0..1), water 0..1. */
  sound?(): { wind: number; engine: number; pitch: number; water: number };
};

export type Pick = { id: string; game: OutingGame; theme: OutingTheme; variant?: OutingVariant };

export class Kit {
  readonly trash: { dispose(): void }[] = [];
  /** Seconds since the scene opened (the world's clock: water, clouds, birds — also while paused). */
  time = 0;
  /** This frame's world step (s), also while the game itself is paused. */
  dt = 0;
  /** Run after the camera is final for the frame (the sky dome and the sun follow it). */
  readonly onCam: (() => void)[] = [];
  constructor(
    readonly scene: THREE.Scene,
    readonly camera: THREE.PerspectiveCamera,
    readonly lite: boolean,
    readonly pick: Pick,
    readonly look: ThemeLook,
    readonly rand: () => number,
    readonly seed: number,
    readonly renderer: THREE.WebGLRenderer | null,
  ) {}
  keep<T extends { dispose(): void }>(x: T): T {
    this.trash.push(x);
    return x;
  }
  mat(color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
    return this.keep(new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...extra }));
  }
  mesh(geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = this.scene) {
    const m = new THREE.Mesh(this.keep(geo), mat);
    parent.add(m);
    return m;
  }
  /** A canvas texture drawn once (`srgb`: a colour map; otherwise data such as a normal map). */
  canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true, repeat = 1) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!, w, h);
    const tex = this.keep(new THREE.CanvasTexture(c));
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = this.lite ? 1 : 4;
    return tex;
  }
  dispose() {
    for (const t of this.trash) t.dispose();
    this.trash.length = 0;
  }
}

/** A small seeded number generator (scenes are the same for the same seed). */
export const seeded = (s: number) => {
  let a = s >>> 0 || 1;
  return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
};
/** Ease a camera (or anything) towards a target, frame-rate independent: `rate` per second. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
