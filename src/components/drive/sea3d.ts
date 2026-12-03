// A 3D outing scene (the HUD is SeaScreen.tsx; which outing plays as what: lib/outings3d.ts). Like a store's room
// (interior3d.ts) it is its own world, drawn instead of the city while it's open (Drive's `sea` branch), so the city
// stands still and costs nothing. One game per scene, built from outing/*.ts on a shared kit (outing/kit.ts):
// parasail, dive, ride (jet ski, boats), cable car, slope (mountain sled, snow tube), dunes (buggy, jeep).
// This class is what every game has in common: the intro (the world moves, the camera circles, the game waits),
// dragging to look round (the camera orbits and springs back), switching cameras, the marker on the next goal,
// the sound, and noticing the end.
import * as THREE from "three";
import { THEMES, type OutingGame } from "@/lib/outings3d";
import { NO_INPUT, type SeaInput } from "@/lib/seaFun";
import { cable } from "./outing/cable";
import { dive } from "./outing/dive";
import { dunes } from "./outing/dunes";
import { ease, Kit, seeded, type Pick, type Play, type PlayDone, type PlayView } from "./outing/kit";
import { parasail } from "./outing/parasail";
import { ride } from "./outing/ride";
import { slope } from "./outing/slope";
import { outingSound, type OutingSound } from "./outing/sound";

export type OutingPick = Pick;
/** The HUD's view: the game's own (PlayView) plus where the next goal is on screen (−1..1, y up). */
export type SeaView = PlayView & { id: string; game: OutingGame; marker: null | { x: number; y: number; on: boolean; dist: number } };

const BUILD: Record<OutingGame, (k: Kit) => Play> = { parasail, dive, ride, cable, slope, dunes };
const Y = new THREE.Vector3(0, 1, 0);

export class Sea {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 4000);
  input: SeaInput = { ...NO_INPUT };
  onEnd: ((v: SeaView) => void) | null = null;
  /** Waiting on the intro card: the world moves, the game doesn't, the camera circles round. */
  paused = true;
  camIndex = 0;
  private kit: Kit;
  private play: Play;
  private sound: OutingSound | null = null;
  private ended: PlayDone = null;
  private orbit = { yaw: 0, pitch: 0, held: 0 };
  private off = new THREE.Vector3();
  private axis = new THREE.Vector3();
  private q0 = new THREE.Quaternion();
  private q1 = new THREE.Quaternion();
  private tmp = new THREE.Vector3();
  /** The game's own camera pose, before the orbit swings it: put back before each tick, so the swing never compounds. */
  private base = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), set: false };

  constructor(readonly pick: Pick, readonly lite: boolean, renderer: THREE.WebGLRenderer | null = null, seed = Math.floor(Math.random() * 1e6)) {
    this.kit = new Kit(this.scene, this.camera, lite, pick, THEMES[pick.theme], seeded(seed), seed, renderer);
    this.play = BUILD[pick.game](this.kit);
    this.camera.updateProjectionMatrix();
  }

  get cams() {
    return this.play.cams ?? 1;
  }
  /** Off the intro card: the game starts, the sound comes in. */
  start() {
    if (!this.paused) return;
    this.paused = false;
    this.sound ??= outingSound(this.pick.game !== "cable" && !(this.pick.game === "dive" && this.pick.variant !== "scooter"));
  }
  cycleCam() {
    if (!this.play.setCam || this.cams < 2) return;
    this.camIndex = (this.camIndex + 1) % this.cams;
    this.play.setCam(this.camIndex);
  }
  /** Drag (px): the cable car turns its camera; elsewhere the camera swings round what you ride, then back. */
  look(dx: number, dy: number) {
    if (this.play.look?.(dx, dy)) return;
    // Like turning a model in your hand: drag down and the camera rises over it (pitch < 0 is up).
    this.orbit.yaw -= dx * 0.006;
    this.orbit.pitch = Math.max(-0.9, Math.min(0.35, this.orbit.pitch - dy * 0.004));
    this.orbit.held = 0.9;
  }
  /** The action button (shutter…). */
  act() {
    if (!this.paused && !this.ended) this.play.act?.();
  }
  quit() {
    this.end("quit");
  }

  update(dt: number, aspect: number) {
    const cam = this.camera, k = this.kit;
    if (cam.aspect !== aspect) (cam.aspect = aspect), cam.updateProjectionMatrix();
    k.dt = dt;
    k.time += dt;
    const live = !this.paused && !this.ended;
    if (this.base.set) cam.position.copy(this.base.pos), cam.quaternion.copy(this.base.q);
    this.play.tick(live ? dt : 0, live ? this.input : NO_INPUT, aspect);
    this.base.pos.copy(cam.position);
    this.base.q.copy(cam.quaternion);
    this.base.set = true;
    const o = this.orbit;
    if (this.paused) (o.yaw += dt * 0.16), (o.pitch += ((this.play.introPitch ?? -0.28) - o.pitch) * ease(1.2, dt)); // the intro: a slow, high circle
    else if (o.held > 0) o.held -= dt;
    else {
      o.yaw = Math.atan2(Math.sin(o.yaw), Math.cos(o.yaw)); // back the short way round
      o.yaw *= 1 - ease(2.2, dt);
      o.pitch *= 1 - ease(2.2, dt);
    }
    this.applyOrbit();
    for (const f of k.onCam) f();
    if (this.sound) {
      const s = this.play.sound?.() ?? { wind: 0.2, engine: 0, pitch: 0, water: 0 };
      this.sound.set(live ? s : { ...s, engine: 0, wind: s.wind * 0.4 });
    }
    if (!this.ended) {
      const v = this.play.view();
      if (v.done) this.end(v.done);
    }
  }

  /** Swing the camera round the game's focus by the orbit angles, blending in as they grow (no jump at small ones). */
  private applyOrbit() {
    const o = this.orbit, cam = this.camera, f = this.play.focus;
    const w = Math.min(1, (Math.abs(o.yaw) + Math.abs(o.pitch)) / 0.25);
    if (w < 0.001) return;
    const off = this.off.copy(cam.position).sub(f);
    if (off.lengthSq() < 0.01) return; // a first-person camera: nothing to swing round
    off.applyAxisAngle(Y, o.yaw);
    this.axis.set(off.z, 0, -off.x).normalize();
    off.applyAxisAngle(this.axis, o.pitch);
    if (off.y < 0.6) off.y = 0.6;
    this.q0.copy(cam.quaternion);
    cam.position.copy(f).add(off);
    cam.lookAt(f);
    this.q1.copy(cam.quaternion);
    cam.quaternion.slerpQuaternions(this.q0, this.q1, w);
  }

  private end(why: NonNullable<PlayDone>) {
    if (this.ended) return;
    this.ended = why;
    this.sound?.set({ wind: 0.1, engine: 0, pitch: 0, water: 0 });
    this.onEnd?.(this.view());
  }

  /** Where the next goal is on screen (cheap: the HUD reads it every frame to move its marker). */
  marker(): SeaView["marker"] {
    const tg = !this.paused && !this.ended ? this.play.target?.() : null;
    if (!tg) return null;
    const p = this.tmp.copy(tg).project(this.camera);
    const behind = p.z > 1;
    let x = behind ? -p.x : p.x, y = behind ? -p.y : p.y;
    const on = !behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88;
    if (!on) {
      // Pinned to the screen's edge, in its direction.
      const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.84, 1e-6);
      (x /= m), (y /= m);
    }
    return { x, y, on, dist: tg.distanceTo(this.camera.position) };
  }

  view(): SeaView {
    const v = this.play.view();
    return { ...v, id: this.pick.id, game: this.pick.game, marker: this.marker(), done: this.ended ?? v.done };
  }

  dispose() {
    this.onEnd = null;
    this.sound?.stop();
    this.sound = null;
    this.kit.dispose();
    this.scene.environment = null;
    this.scene.clear();
  }
}
