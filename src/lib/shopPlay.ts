// Playing inside a store (pure; tests/shopPlay.test.ts) — the rules interior3d.ts and ShopScreen.tsx share:
// - walking eases in and out (no instant start/stop), with a run (Shift, or the touch stick pushed all the way);
// - the counter: stand in front of it to pay for your basket (the keeper rings it up);
// - the door: with unpaid things in your basket the keeper calls you back once; walking out anyway is shoplifting
//   (a wanted star, lib/street/wanted.ts) — only with the 3D city's game layer; without it the keeper takes them back;
// - hanging aisle signs over the shelves, named after the menu section most of their things come from;
// - where the other shoppers stop to browse.
import { blockedAt, footprint, yawTo, type Room, type RoomItem } from "./interior";

/** Walking and running speeds (m/s), and how fast you get up to speed / stop (m/s²). */
export const WALK = 2.0, RUN = 3.8, ACCEL = 9, BRAKE = 13;

export type Vel = { vx: number; vz: number };

/**
 * The velocity after `dt` with the stick at (`f` forward, `s` right; each −1…1, the length is capped at 1) while
 * looking along `yaw` (0 = towards the back wall, −z). Eases towards the wanted velocity: no jerks on a phone.
 */
export function steer(v: Vel, f: number, s: number, yaw: number, run: boolean, dt: number): Vel {
  const l = Math.hypot(f, s);
  if (l > 1) (f /= l), (s /= l);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), top = run ? RUN : WALK;
  return toward(v, (fx * f - fz * s) * top, (fz * f + fx * s) * top, dt);
}

/** The velocity eased towards (`tx`, `tz`) over `dt`: speeding up at ACCEL, slowing down (harder) at BRAKE. */
export function toward(v: Vel, tx: number, tz: number, dt: number): Vel {
  const dx = tx - v.vx, dz = tz - v.vz, d = Math.hypot(dx, dz);
  const rate = (Math.hypot(tx, tz) > Math.hypot(v.vx, v.vz) ? ACCEL : BRAKE) * dt;
  if (d <= rate) return { vx: tx, vz: tz };
  return { vx: v.vx + (dx / d) * rate, vz: v.vz + (dz / d) * rate };
}

/** Walking to a tapped spot: full speed, slowing down over the last steps so you stop on it (not past it). */
export function arrive(v: Vel, x: number, z: number, gx: number, gz: number, dt: number): Vel {
  const dx = gx - x, dz = gz - z, dist = Math.hypot(dx, dz);
  if (dist < 0.02) return toward(v, 0, 0, dt);
  const sp = Math.min(WALK, dist * 3) / dist;
  return toward(v, dx * sp, dz * sp, dt);
}

/** The touch stick pushed nearly all the way runs. */
export const stickRuns = (x: number, y: number) => Math.hypot(x, y) > 0.92;

/** Standing in front of the counter (the first fixture), where the keeper can ring your basket up. */
export function atCounter(room: Room, x: number, z: number): boolean {
  const b = footprint(room.fixtures[0]);
  return x > b.x0 - 0.7 && x < b.x1 + 0.7 && z >= b.z1 && z < b.z1 + 1.5;
}

/** Where to stand to pay: in front of the counter's middle, facing the keeper. */
export function counterSpot(room: Room): { x: number; z: number; yaw: number } {
  const b = footprint(room.fixtures[0]);
  const x = (b.x0 + b.x1) / 2;
  for (const dz of [1.0, 1.2, 0.8, 0.6]) {
    const z = b.z1 + dz;
    if (!blockedAt(room, x, z)) return { x, z, yaw: yawTo(x, z, room.keeper.x, room.keeper.z) };
  }
  return { x: room.spawn.x, z: room.spawn.z, yaw: room.spawn.yaw };
}

/**
 * What happens at the door: out you go; the keeper calls you back (things not paid for); then, with the game layer
 * (settings.ts cityGames), you're stealing them — without it the keeper just takes them back and you leave.
 */
export type DoorCall = "out" | "warn" | "steal" | "back";
export const doorCall = (unpaid: number, warned: boolean, game = true): DoorCall => (unpaid <= 0 ? "out" : !warned ? "warn" : game ? "steal" : "back");

/** A sign hanging over a fixture, named after the section most of its listed things come from. */
export type AisleSign = { x: number; z: number; rot: number; w: number; text: string };

export function aisleSigns(room: Room, items: RoomItem[]): AisleSign[] {
  const by = new Map<number, Map<string, number>>();
  for (const s of room.slots) {
    const sec = s.item >= 0 ? items[s.item]?.section?.trim() : "";
    if (!sec || s.f === 0) continue; // the counter has the keeper (and the menu board) over it
    const m = by.get(s.f) ?? new Map<string, number>();
    m.set(sec, (m.get(sec) ?? 0) + 1);
    by.set(s.f, m);
  }
  const out: AisleSign[] = [];
  for (const [fi, m] of by) {
    const f = room.fixtures[fi];
    if (!f || f.type === "table") continue;
    const text = [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    out.push({ x: f.x, z: f.z, rot: f.rot, w: Math.min(1.6, Math.max(0.9, f.w * 0.5)), text });
  }
  return out;
}

/** Where a shopper stops to look at the shelves: a step in front of each fixture with things on it, facing it. */
export function browseSpots(room: Room): { x: number; z: number; yaw: number }[] {
  const out: { x: number; z: number; yaw: number }[] = [];
  room.fixtures.forEach((f, i) => {
    if (i === 0 || !f.solid || f.type === "table" || f.type === "plant") return;
    const fx = Math.sin(f.rot), fz = Math.cos(f.rot);
    for (const m of [0.9, 1.2, 1.6]) {
      const x = f.x + fx * (f.d / 2 + m), z = f.z + fz * (f.d / 2 + m);
      if (blockedAt(room, x, z)) continue;
      if (!out.some((p) => Math.hypot(p.x - x, p.z - z) < 0.8)) out.push({ x, z, yaw: yawTo(x, z, f.x, f.z) });
      break;
    }
  });
  // The counter too (someone waiting to pay).
  const c = counterSpot(room);
  if (!blockedAt(room, c.x + 0.6, c.z)) out.push({ x: c.x + 0.6, z: c.z, yaw: c.yaw });
  return out;
}

/** How many other shoppers are in a room of this size (none on the lite tier's smallest rooms). */
export function shoppersFor(room: Room, lite: boolean): number {
  const n = room.w * room.d > 75 ? 3 : room.w * room.d > 50 ? 2 : 1;
  return lite ? Math.min(1, n) : n;
}
