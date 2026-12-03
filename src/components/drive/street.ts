"use client";
// Street life in the open 3D city — the crime-game layer over the traffic and the people
// (outside matches; a match is a clean shooter):
//  - crashes: your car dents, smokes, catches fire and explodes (carDamage.ts, numbers in
//    lib/street/damage.ts); the cars you hit are shoved off their lane and hurt the same
//    way; explosions throw cars and people about and set the cars next to them burning;
//  - people (people.ts) run from gunfire, crashes and blasts, dive out of the way of a
//    speeding car, and are knocked down or killed by what hits them;
//  - crime: what a passer-by or an officer sees raises the wanted level (lib/street/
//    wanted.ts) and the police come (police.ts): patrol cars that chase, ram and box you
//    in, officers who arrest you or shoot. Out of sight long enough, they lose you; stopped
//    beside them, you're arrested;
//  - bullets: arena/combat.ts asks `npc` what its shot met (people, cars, officers) — my
//    client is the referee for these, nobody else sees them (they're local, like traffic).
// The HUD (StreetHud.tsx) reads a tiny store: stars, the car's health, the big banners.
import { HELI_STARS, heliIn, heliSees, heliStep, type Heli } from "@/lib/street/heli";
import { PoliceHeli } from "./heli3d";
import type { Setback } from "@/lib/street/setback";
import * as THREE from "three";
import { CAR_RESTITUTION, felt, massOf } from "@/lib/street/carPhysics";
import { blastOnCar, blastOnPerson, bulletDamage, burnCar, crashDamage, dentDepth, hurtCar } from "@/lib/street/damage";
import { calm, report, response, STAR_HEAT, tickWanted, type Crime, type Witness } from "@/lib/street/wanted";
import { S } from "@/lib/settings";
import { rayFootprint, type Ray } from "@/lib/arena/geom";
import { WEAPONS } from "@/lib/arena/weapons";
import { tyreSmoke } from "@/lib/atmosphere";
import { boomSound, carAlarmSound, crashSound, fireSound, hornSound, shotSound, Siren, skidSound, thudSound } from "../arena/gunsound";
import { rumble } from "./gamepad";
import { SampleLoop, warmSamples } from "../game/samples";
import { SOUND_KEYS } from "@/lib/soundSlots";
import type { Combat, NpcTargets } from "../arena/combat";
import { CarDamage } from "./carDamage";
import { POLICE_WHITE } from "./livery";
import type { Crowd } from "./people";
import { CollisionWorld, forward } from "./physics";
import { Police, type PoliceEvent } from "./police";
import { StreetFx } from "./streetFx";
import { driverLook } from "./crew";
import { Voices } from "./voices";
import { barkById, shopCallFor, textOf, type Situation, type VoiceKind } from "@/lib/street/barks";
import type { StoreKind } from "@/lib/storeKinds";
import { getLocale, msg, t } from "@/lib/i18n";
import { pickScene, SCENE_GAP_S, sceneLength, sceneScript } from "@/lib/street/scenes";
import { GETAWAY_MIN_STARS, secsLeft, startThief, THIEF_NOTICE_M, THIEF_REFLEE_S, tickThief, type StreetJob, type StreetJobKind } from "@/lib/street/jobs";
import type { Solid, SolidHit, TrafficCars, TrafficEvent } from "./traffic";
import { FLEET } from "@/lib/fleet";

/** My car's mass (kg) from its collision radius (a hatchback ≈ 1 t; a truck-sized one more). */
const myMass = (r: number, heavy: boolean) => massOf({ len: r * 3.2, wid: r * 1.4, hgt: heavy ? 2.4 : 1.45 });

/** What an officer says to the onlookers once it's over. */
const CLEAR_LINES = [msg("All right, it's over — move along, please."), msg("Nothing to see here, folks. Go on home."), msg("Clear the street, please. It's done.")];

export type StreetHost = {
  scene: THREE.Scene;
  camera: THREE.Camera;
  collision: CollisionWorld;
  obstacles: CollisionWorld;
  crowd: Crowd;
  traffic: TrafficCars;
  lite: boolean;
  shadows: boolean;
  combat: () => Combat | null;
  /** A street spot near (x, z), within `maxD` m, or null. */
  street: (x: number, z: number, maxD: number) => { x: number; z: number; yaw: number } | null;
  /** Shove my car (m/s): a patrol car ramming it, a blast. */
  push: (vx: number, vz: number) => void;
  /** Shake the camera (0–1). */
  shake: (k: number) => void;
  /** 0 by day … 1 at night (the helicopter's searchlight). */
  night?: () => number;
};

/** Me, this frame. `car*`: where my car is (parked while I'm on foot). */
export type StreetMe = { x: number; z: number; vx: number; vz: number; yaw: number; onFoot: boolean; inCar: boolean; flying: boolean; matchOn: boolean; carX: number; carZ: number; carYaw: number; carR: number };

export type Banner = "wanted" | "lost" | "busted" | "wrecked" | "down" | "fire" | "caught" | "escaped";
export type StreetHud = {
  stars: number;
  /** An officer sees me now (the stars burn steady; searching, they blink). */
  seen: boolean;
  /** My car's health (0–100) while I drive a hurt one, else null. */
  car: number | null;
  burning: boolean;
  banner: { id: number; kind: Banner } | null;
  /** A street job on now (lib/street/jobs.ts): what, the seconds left, how far the target is (m). */
  job: { kind: StreetJob["kind"]; left: number; dist: number } | null;
};

const BANNER_MS = 2800;
/** A patrol car joins the chase at most this often (ms). */
const DISPATCH_MS = 2600;
const v3 = new THREE.Vector3();

export class StreetLife {
  wanted = calm();
  readonly police: Police;
  readonly fx: StreetFx;
  /** My car's health and dents. */
  readonly car = new CarDamage();
  /** Patrol cars, solid for my car. */
  readonly solid = new CollisionWorld();
  private siren = new Siren();
  private lastSpeed = 0;
  private smokeAcc = 0;
  private skidAt = 0;
  /** Cars I hit or shot (and when): their explosions are my doing. */
  private byMe = new WeakMap<object, number>();
  private shotAt = 0;
  /** When a parked car's alarm last went off. */
  private alarmAt = 0;
  private dispatchAt = 0;
  private honkAt = 0;
  private dodgeAt = 0;
  private seen = false;
  /** When the last crime was reported: the police know where you are for a while after. */
  private crimeAt = -Infinity;
  /** People and officers already counted as hit or killed (a burst is one crime per victim). */
  private hurtIds = new Set<number>();
  private killedIds = new Set<number>();
  private me: StreetMe | null = null;
  /** When my car last crashed into something by itself (performance.now ms). */
  private crashAt = 0;
  private bannerAt = 0;
  private banner: StreetHud["banner"] = null;
  private bannerId = 0;
  private snapshot: StreetHud = { stars: 0, seen: false, car: null, burning: false, banner: null, job: null };
  /** The street job on now, and when the thief last looked back and ran on. */
  private job: StreetJob | null = null;
  private refleeAt = 0;
  /** A street job done: Drive claims its reward (POST /api/drive/street). */
  onJob: ((kind: StreetJobKind, stars: number) => void) | null = null;
  /** Arrested, or knocked out (lib/street/setback.ts): Drive sets you down outside the police station / hospital. */
  onSetback: ((kind: Setback, stars: number) => void) | null = null;
  /** Running totals a scenario reads (scenarios.ts): officers I have killed, times I've been arrested. */
  kills = 0;
  busts = 0;
  private sig = "";
  private listeners = new Set<() => void>();
  private hudAt = 0;

  /** People talking: a line from whoever it's about, with a bubble over their head. */
  private voices: Voices;
  /** The street scene playing near me (lib/street/scenes.ts), and when the next may start. */
  private scene: { script: { who: 0 | 1; bark: string; at: number }[]; said: number; t: number; end: number; cast: [() => { x: number; y: number; z: number } | null, (() => { x: number; y: number; z: number } | null) | null]; voice: [VoiceKind, VoiceKind] } | null = null;
  private sceneAt = performance.now() + 12_000;
  /** A street car, as the voices see it (who's driving, where it is now). */
  private static carOf = (ref: unknown) => (ref && typeof ref === "object" && "id" in ref && "parked" in ref ? (ref as { id: number; parked: boolean; x: number; z: number }) : null);

  /** The police helicopter at HELI_STARS (lib/street/heli.ts, heli3d.ts), while it's in the air. */
  private heli: { s: Heli; look: PoliceHeli } | null = null;
  /** The city around you (a recorded loop, when there is one: lib/soundSlots.ts). */
  private city = new SampleLoop("city", 0.35);

  constructor(private h: StreetHost) {
    warmSamples(SOUND_KEYS);
    this.police = new Police(h.scene, h.collision, h.obstacles, h.lite, h.shadows);
    this.fx = new StreetFx(h.scene, h.lite);
    this.voices = new Voices(h.scene);
    h.traffic.world = h.collision;
    h.traffic.extra = (put) => this.police.draw(put);
    h.traffic.solids = () => this.solids();
  }

  /**
   * The patrol cars and mine as the traffic's crashes see them: a loose car sliding into
   * one of them shoves and hurts it (and a patrol car at speed can knock traffic about).
   */
  private solids(): Solid[] {
    const me = this.me;
    if (!me || me.matchOn) return [];
    const pd = FLEET[this.police.look.key], pm = massOf(pd);
    const out: Solid[] = this.police.units.map((u) => ({
      x: u.body.x, z: u.body.z, yaw: u.body.yaw, vx: u.body.vx, vz: u.body.vz, len: pd.len, wid: pd.wid, mass: pm,
      moving: Math.hypot(u.body.vx, u.body.vz) > 2,
      hit: (h) => this.police.shove(u, h.dvx, h.dvz, h.spin, crashDamage(h.felt), { x: h.x, z: h.z, depth: dentDepth(h.felt) }),
    }));
    if (!me.flying) {
      const len = Math.max(2, me.carR * 3.2), wid = Math.max(0.8, me.carR * 1.4);
      out.push({
        x: me.carX, z: me.carZ, yaw: me.carYaw, vx: me.inCar ? me.vx : 0, vz: me.inCar ? me.vz : 0, len, wid,
        // Parked while I'm on foot: it's in the way, but nothing moves it.
        mass: me.inCar ? myMass(me.carR, false) : Infinity,
        moving: false,
        hit: (h) => this.hitMe(h),
      });
    }
    return out;
  }

  /** A loose street car slid into mine. */
  private hitMe(h: SolidHit) {
    const me = this.me;
    // My own crash into that car was just counted (Drive's collision): not twice.
    if (!me || performance.now() - this.crashAt < 250) return;
    const k = Math.min(1, Math.max(0, h.felt - 2) / 16);
    if (me.inCar) this.h.push(h.dvx, h.dvz);
    const dmg = crashDamage(h.felt);
    if (dmg > 0) {
      this.hurtMyCar(dmg);
      this.car.dent(h.x, 0.55, h.z, dentDepth(h.felt));
    }
    if (h.felt > 2) {
      this.fx.sparks(h.x, 0.5, h.z, k);
      this.fx.debris(h.x, 0.6, h.z, k, h.nx, h.nz);
      crashSound(k, { x: h.x, y: 0.6, z: h.z });
      if (me.inCar) {
        this.h.shake(Math.min(0.8, 0.15 + k));
        navigator.vibrate?.(Math.round(20 + 80 * k));
      }
    }
  }

  // ------------------------------------------------------------ the HUD's store
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getSnapshot = () => this.snapshot;

  private publish(force = false) {
    const now = performance.now();
    if (!force && now - this.hudAt < 120) return;
    this.hudAt = now;
    const me = this.me;
    const hurt = !!me?.inCar && this.car.health.hp < 100;
    const s: StreetHud = {
      stars: this.wanted.stars,
      seen: this.seen,
      car: hurt ? Math.round(this.car.health.hp) : null,
      burning: !!me?.inCar && this.car.health.hp <= 0 && !this.car.health.exploded,
      banner: this.banner && now - this.bannerAt < BANNER_MS ? this.banner : null,
      job: this.job ? { kind: this.job.kind, left: secsLeft(this.job), dist: Math.round(this.job.dist) } : null,
    };
    const sig = JSON.stringify(s);
    if (sig === this.sig) return;
    this.sig = sig;
    this.snapshot = s;
    for (const l of this.listeners) l();
  }

  private say(kind: Banner) {
    this.banner = { id: ++this.bannerId, kind };
    this.bannerAt = performance.now();
    this.publish(true);
  }

  // ------------------------------------------------------------ crime
  /** A crime at x, z: who saw it decides what it costs (`cop`: done to the police, they always know). */
  private crime(c: Crime, x: number, z: number, cop = false) {
    if (!S.cityGames) return; // the 3D city without its game layer: nobody calls the police
    const seen: Witness = cop || this.police.sees(x, z) ? 2 : this.h.crowd.witnesses(x, z, 40) > 0 ? 1 : 0;
    const before = this.wanted.stars;
    if (seen) this.crimeAt = performance.now();
    if (report(this.wanted, c, seen) > before) this.say("wanted");
  }

  /** One crime per victim and outcome: hurting them once, killing them once. */
  private victim(id: number, killed: boolean) {
    const set = killed ? this.killedIds : this.hurtIds;
    if (set.has(id)) return false;
    set.add(id);
    if (set.size > 400) set.clear();
    return true;
  }

  /** What bullets and blasts meet besides players (arena/combat.ts asks). */
  readonly npc: NpcTargets = {
    ray: (r: Ray, maxT: number) => {
      let best: ReturnType<NpcTargets["ray"]> = null;
      const p = this.h.crowd.ray(r, maxT);
      if (p)
        best = {
          t: p.t,
          body: true,
          zone: p.zone,
          hit: (dmg, dx, dz) => {
            const at = this.h.crowd.where(p.id);
            const killed = this.h.crowd.shoot(p.id, dmg, dx, dz);
            if (!killed && this.me) this.voices.say("hurt", "m", () => this.h.crowd.head(p.id), this.me);
            if (at && this.victim(p.id, killed)) this.crime(killed ? "killPerson" : "hitPerson", at.x, at.z);
            return killed;
          },
        };
      const o = this.police.rayOfficer(r, best?.t ?? maxT);
      if (o)
        best = {
          t: o.t,
          body: true,
          zone: o.zone,
          hit: (dmg) => {
            const killed = this.police.hurtOfficer(o.o, dmg);
            if (killed) this.kills++;
            if (this.victim(-o.o.id, killed)) this.crime(killed ? "killCop" : "hitCop", o.o.x, o.o.z, true);
            // Another officer calls it in.
            const other = o.o.unit.officers.find((x) => x !== o.o && !x.dead);
            if (other && this.me) this.voices.say("copDown", "cop", () => (other.dead ? null : { x: other.x, y: 1.8, z: other.z }), this.me);
            return killed;
          },
        };
      const c = this.h.traffic.ray(r, best?.t ?? maxT);
      if (c)
        best = {
          t: c.t,
          body: false,
          zone: "body",
          hit: (dmg) => {
            this.byMe.set(c.ref, performance.now());
            this.h.traffic.shoot(c.ref, bulletDamage(dmg), { x: r.ox + r.dx * c.t, y: r.oy + r.dy * c.t, z: r.oz + r.dz * c.t });
            return false;
          },
        };
      for (const f of this.police.footprints()) {
        const t = rayFootprint(r, f, best?.t ?? maxT);
        if (t < (best?.t ?? maxT) && this.police.isUnit(f.ref)) {
          const u = f.ref;
          best = {
            t,
            body: false,
            zone: "body",
            hit: (dmg) => {
              this.police.shootCar(u, bulletDamage(dmg), { x: r.ox + r.dx * t, y: r.oy + r.dy * t, z: r.oz + r.dz * t });
              if (this.victim(-u.id - 1_000_000, false)) this.crime("hitCop", u.body.x, u.body.z, true);
              return false;
            },
          };
        }
      }
      return best;
    },
    shot: (x, z) => {
      this.h.crowd.alarm(x, z, 45, "shot");
      this.h.traffic.alarm(x, z, 35);
      // A burst of fire is one report, not one per bullet.
      const now = performance.now();
      if (now - this.shotAt > 3500) {
        this.shotAt = now;
        this.crime("shots", x, z);
      }
      this.talk("flee", x, z, 30);
    },
    scuffle: (x, z) => this.h.crowd.alarm(x, z, 9, "dodge"),
    blast: (x, z, mine) => this.explode(x, z, mine, true),
    down: () => {
      this.say("down");
      this.onSetback?.("down", this.wanted.stars);
      this.wanted = calm();
      this.police.standDown();
    },
  };

  /** A scenario step asks for the police at once: at least this many stars (they're dispatched by it, and know where I am). */
  forceStars(n: number) {
    if (!S.cityGames) return;
    const s = Math.max(0, Math.min(5, Math.round(n)));
    this.wanted.heat = Math.max(this.wanted.heat, STAR_HEAT[s]);
    this.wanted.stars = Math.max(this.wanted.stars, s);
    this.wanted.unseen = 0;
    this.crimeAt = performance.now();
    this.publish(true);
  }

  private shopRecent: string[] = [];
  /**
   * A shopkeeper at an open store's door calls you in: their trade's line with the store's own name —
   * «Sangak Nayeb» Fresh bread, hot bread! — in the bubble, and aloud where a voice can say the name
   * (the on-device Persian voice, the phone's own); else the recorded line without it.
   */
  shopCall(kind: StoreKind, name: string, at: { x: number; z: number }, who?: number) {
    const me = this.me;
    if (!me || me.matchOn) return false;
    const b = shopCallFor(kind, Math.random, this.shopRecent);
    if (!b) return false;
    const v = b.voices.includes("f") && Math.random() < 0.3 ? "f" : "m";
    const loc = getLocale(), words = textOf(b, v), line = loc === "fa" ? words.fa : loc === "tr" ? words.tr : words.en;
    // The store's name is called out too ("Sangak Nayeb! Fresh bread, hot bread!") where a voice can say any words.
    const ok = this.voices.line(b.id, v, () => ({ x: at.x, y: 1.75, z: at.z }), me, performance.now(), name ? `«${name}» ${line}` : line, name ? `${name}! ${line}` : undefined, who);
    if (ok) this.shopRecent = [b.id, ...this.shopRecent].slice(0, 4);
    return ok;
  }

  /**
   * A conversation's line — any words, said by someone right by you (the passer-by you're talking
   * to, the shopkeeper): bubble now, voice from the on-device model or the phone (voices.talk).
   * Returns how long it shows (s).
   */
  converse(text: string, v: VoiceKind, where: () => { x: number; y: number; z: number } | null, close = true, onSpeak?: (secs: number) => void, who?: number) {
    const me = this.me;
    if (!me) return onSpeak?.(1.5), 0;
    return this.voices.talk(text, v, where, me, close, onSpeak, who);
  }

  /** Wanted stars now (people won't talk to you at 2+). */
  get stars() {
    return this.wanted.stars;
  }

  /** Someone you upset calls the police on you from here. */
  complaint(x: number, z: number) {
    this.crime("complaint", x, z, true);
    this.publish(true);
  }

  /** I ran out of a store with things I didn't pay for (ShopScreen): the keeper calls the police from its door. */
  shoplift(x: number, z: number) {
    this.crime("shoplift", x, z, true);
    this.publish(true);
  }

  /** A scenario's recorded line (lib/street/barks.ts) by its id, said by the voice it was made for; nothing if it has no clip. */
  bark(id: string, where: () => { x: number; y: number; z: number } | null) {
    const b = barkById(id), me = this.me;
    if (b && me) this.voices.line(id, b.voices[0], where, me);
  }

  /** My car is burnt out or blown up. */
  get carWrecked() {
    return this.car.health.hp <= 0;
  }

  /** Into a street car I took: a carjacking if someone was driving it; its health is mine now. */
  tookCar(t: { driven: boolean; hp: number }, x: number, z: number) {
    this.car.reset(t.hp);
    if (!t.driven) return;
    this.crime("carjack", x, z);
    // The driver, left standing in the road, shouting after me.
    const me = this.me;
    if (me) this.voices.say("carjack", Math.random() < 0.35 ? "f" : "m", () => ({ x, y: 1.75, z }), me);
  }

  /** Someone near (x, z) — the nearest person within `r` m — says something about `s`. */
  private talk(s: Situation, x: number, z: number, r: number, calm = false) {
    const me = this.me;
    if (!me || me.matchOn) return;
    const p = this.h.crowd.speaker(x, z, r, calm);
    if (p) this.voices.say(s, p.woman ? "f" : "m", () => this.h.crowd.head(p.id), me);
  }

  /**
   * The street scenes: now and then (calm moments only — not in a chase, not at speed), a
   * scene near me plays out; its lines come on cue while it lasts.
   */
  private tickScene(dt: number, me: StreetMe, now: number) {
    const sc = this.scene;
    if (sc) {
      sc.t += dt;
      while (sc.said < sc.script.length && sc.script[sc.said].at <= sc.t) {
        const l = sc.script[sc.said++], where = sc.cast[l.who];
        if (where) this.voices.line(l.bark, sc.voice[l.who], where, me);
      }
      if (sc.t > sc.end) this.scene = null;
      return;
    }
    if (now < this.sceneAt) return;
    this.sceneAt = now + (SCENE_GAP_S[0] + Math.random() * (SCENE_GAP_S[1] - SCENE_GAP_S[0])) * 1000;
    if (me.matchOn || this.wanted.stars > 0 || Math.hypot(me.vx, me.vz) > 9) return;
    const s = pickScene(Math.random);
    if (!s) return;
    const script = sceneScript(s, Math.random), end = sceneLength(script);
    const crowd = this.h.crowd;
    if (s.cast === "taxi") {
      const c = this.h.traffic.slowCar("taxi", me.x, me.z, 8, 45);
      if (!c) return;
      this.scene = { script, said: 0, t: 0, end, cast: [() => ({ x: c.x, y: 1.9, z: c.z }), null], voice: ["m", "m"] };
      return;
    }
    const cast = crowd.cast(me.x, me.z, 6, 30, s.cast === "two");
    if (!cast) return;
    const a = crowd.head(cast.a), b = cast.b != null ? crowd.head(cast.b) : null;
    if (!a) return;
    const va: VoiceKind = cast.woman[0] ? "f" : "m", vb: VoiceKind = cast.woman[1] ? "f" : "m";
    if (s.runs && cast.b != null) {
      // The thief is off; the one robbed stops and shouts after them. Near enough, it's yours to chase.
      crowd.runFrom(cast.b, a.x, a.z, 8);
      crowd.stopFor(cast.a, end, b?.x ?? me.x, b?.z ?? me.z);
      const d = b ? Math.hypot(b.x - me.x, b.z - me.z) : Infinity;
      if (!this.job && !me.flying && d < THIEF_NOTICE_M) (this.job = startThief(cast.b, d)), (this.refleeAt = now + THIEF_REFLEE_S * 1000);
    } else if (b && cast.b != null) {
      // Turned to each other while they talk.
      crowd.stopFor(cast.a, end, b.x, b.z);
      crowd.stopFor(cast.b, end, a.x, a.z);
    } else crowd.stopFor(cast.a, end, s.id === "vendor" ? me.x : a.x + 1, s.id === "vendor" ? me.z : a.z);
    const ida = cast.a, idb = cast.b;
    this.scene = { script, said: 0, t: 0, end, cast: [() => crowd.head(ida), idb != null ? () => crowd.head(idb) : null], voice: [s.id === "vendor" ? "m" : va, vb] };
  }

  /** The thief chase: they keep running from you; caught or gone, the job ends (lib/street/jobs.ts). */
  private tickJob(dt: number, me: StreetMe, now: number) {
    const job = this.job;
    if (!job) return;
    if (me.matchOn) return void ((this.job = null), this.publish(true));
    const crowd = this.h.crowd, h = crowd.head(job.target);
    const out = tickThief(job, dt, h ? Math.hypot(h.x - me.x, h.z - me.z) : null, me.inCar && !me.flying);
    if (!out) {
      if (now >= this.refleeAt) (this.refleeAt = now + THIEF_REFLEE_S * 1000), crowd.runFrom(job.target, me.x, me.z, THIEF_REFLEE_S + 2);
      return;
    }
    this.job = null;
    if (out === "caught") {
      crowd.surrender(job.target, 6, me.x, me.z);
      this.say("caught");
      this.onJob?.("thief", 0);
    } else this.say("escaped");
  }

  /** A street car's driver says something (from their window). */
  private driverSays(s: Situation, ref: unknown) {
    const me = this.me, c = StreetLife.carOf(ref);
    if (!me || !c || c.parked) return;
    this.voices.say(s, driverLook(c.id).woman ? "f" : "m", () => ({ x: c.x, y: 1.9, z: c.z }), me);
  }

  /** A different car from the garage: as good as new. */
  freshCar() {
    this.car.reset();
  }

  /** My car can be driven (not a burnt-out wreck). */
  get carUsable() {
    return !this.car.health.exploded;
  }

  // ------------------------------------------------------------ crashes and blasts
  /**
   * My car hit something at (x, z) — `into` m/s straight into it, along normal (nx, nz) —
   * and `ref` says what (a street car, a patrol car, nothing: a wall).
   */
  crash(c: { ref?: object; into: number; nx: number; nz: number; x: number; z: number; heavy: boolean }) {
    const me = this.me;
    if (!me || me.matchOn || c.into < 2) return;
    this.crashAt = performance.now();
    const k = Math.min(1, (c.into - 2) / 16);
    rumble(0.3 + 0.7 * k, 0.5, 260);
    const other = c.ref ? this.h.traffic.massOfRef(c.ref) : null;
    if (c.ref && other) {
      // Momentum: the struck car takes the speed it's handed in proportion to the masses
      // (a Pride shunts a Pride on; a bus hardly moves).
      const mine = myMass(me.carR, c.heavy), dv = (c.into * (1 + CAR_RESTITUTION) * mine) / (mine + other);
      this.h.traffic.bump(c.ref, -c.nx * dv, -c.nz * dv, crashDamage(felt(dv)), { x: c.x, z: c.z });
      if (c.into > 3) setTimeout(() => this.driverSays("crashDriver", c.ref), 700);
      this.byMe.set(c.ref, performance.now());
    } else if (this.police.isUnit(c.ref)) {
      this.police.bump(c.ref, -c.nx * c.into, -c.nz * c.into, crashDamage(c.into), { x: c.x, z: c.z });
      if (c.into > 4) this.crime("rammedCop", c.x, c.z, true);
    }
    const dmg = crashDamage(c.into, c.heavy ? 0.45 : 1);
    if (dmg > 0) {
      this.hurtMyCar(dmg);
      this.car.dent(c.x, 0.55, c.z, dentDepth(c.into));
    }
    this.fx.sparks(c.x, 0.5, c.z, k);
    this.fx.debris(c.x, 0.6, c.z, k, -c.nx, -c.nz);
    crashSound(k);
    this.h.shake(Math.min(0.8, 0.15 + k));
    navigator.vibrate?.(Math.round(20 + 80 * k));
    if (c.into > 6) this.h.crowd.alarm(c.x, c.z, 15 + 25 * k, "crash");
  }

  private hurtMyCar(dmg: number) {
    if (hurtCar(this.car.health, dmg)) this.say("fire");
  }

  /** A blast at x, z (a car blowing up, a grenade): everything near is hurt and thrown; everyone runs. */
  private explode(x: number, z: number, byMe: boolean, grenade = false, car?: { yaw?: number; paint?: string }) {
    const me = this.me;
    if (!me || me.matchOn) return;
    if (!grenade) {
      this.fx.explosion(x, 0.6, z, car?.yaw, car?.paint);
      const cam = this.h.camera.position, d = Math.hypot(cam.x - x, cam.z - z);
      boomSound({ x, y: 0.6, z });
      this.h.shake(Math.min(1, 14 / (d + 2)));
      if (d < 20) navigator.vibrate?.(120);
    }
    const people = this.h.crowd.blast(x, z, blastOnPerson);
    this.talk("flee", x, z, 40);
    this.h.traffic.blast(x, z, blastOnCar);
    this.police.blast(x, z, blastOnCar, blastOnPerson);
    // Me: on foot, hurt by it; in the car, the car takes it and is thrown.
    const dm = Math.hypot(me.x - x, me.z - z);
    if (me.onFoot && !grenade) this.h.combat()?.streetHurt(blastOnPerson(dm).damage, { x, z });
    else if (me.inCar) {
      const b = blastOnCar(dm);
      if (b.damage > 0) {
        this.hurtMyCar(b.damage);
        this.h.push(((me.x - x) / (dm || 1)) * b.push, ((me.z - z) / (dm || 1)) * b.push);
      }
    }
    this.h.crowd.alarm(x, z, 70, "blast");
    this.h.traffic.alarm(x, z, 60);
    if (byMe) {
      this.crime("explosion", x, z);
      if (people.killed) this.crime("killPerson", x, z);
    }
  }

  /** My own car blowing up: the shell stays, charred; inside it, I'm thrown out hurt. */
  private myCarBoom(me: StreetMe) {
    this.car.char();
    const f = forward(me.carYaw);
    if (me.inCar) {
      this.h.combat()?.ejectFromCar(me.carX - f.fz * 2.4, me.carZ + f.fx * 2.4, me.carYaw, 45);
      this.say("wrecked");
    }
    // (I'm out of the car now, so the blast doesn't hit me twice.)
    this.me = { ...me, onFoot: false, inCar: false };
    this.explode(me.carX, me.carZ, false, false, { yaw: me.carYaw });
    this.me = me;
  }

  // ------------------------------------------------------------ every frame
  tick(dt: number, me: StreetMe) {
    this.me = me;
    // The street's hum: quieter with the windows up, none in a match.
    this.city.level(me.matchOn ? 0 : me.inCar ? 0.45 : 1);
    if (me.matchOn) {
      if (this.police.units.length) this.police.clear();
      if (this.wanted.stars) this.wanted = calm();
      this.siren.level(0);
      this.fx.tick(dt);
      this.publish();
      return;
    }
    const now = performance.now();
    const crowd = this.h.crowd, traffic = this.h.traffic;
    this.voices.tick(dt);
    this.tickScene(dt, me, now);
    this.tickJob(dt, me, now);
    {
      // A pedestrian I nearly ran down shouts after me; one I stroll past says hello.
      const sp = Math.hypot(me.vx, me.vz);
      if (me.inCar && !me.flying && sp > 9) this.talk("nearMiss", me.x, me.z, 4.5);
      else if (me.onFoot && sp < 2.2 && Math.random() < dt * 0.4) this.talk("greet", me.x, me.z, 3.2, true);
    }

    // Tyre smoke (and the squeal) while I slide or stand on the brakes (lib/atmosphere.ts).
    {
      const sp = Math.hypot(me.vx, me.vz), f = forward(me.yaw);
      const k = me.inCar && !me.flying && dt > 0 ? tyreSmoke(sp, me.vx * -f.fz + me.vz * f.fx, (this.lastSpeed - sp) / dt) : 0;
      this.lastSpeed = sp;
      this.smokeAcc += dt;
      if (k > 0.05 && this.smokeAcc > 0.045) {
        this.smokeAcc = 0;
        for (const side of [-0.8, 0.8]) this.fx.tyres(me.x - f.fx * 1.4 - f.fz * side, me.z - f.fz * 1.4 + f.fx * side, k);
        if (now - this.skidAt > 700) (this.skidAt = now), skidSound(k);
      }
    }

    // People and the cars that hit them: mine (that's on me), traffic, the police.
    if (me.inCar && !me.flying) {
      const sp = Math.hypot(me.vx, me.vz), f = forward(me.yaw);
      if (sp > 0.6) {
        let killed = 0, hurt = 0;
        for (const off of [1.3, -0.9]) {
          const r = crowd.hitBy(me.x + f.fx * off, me.z + f.fz * off, me.carR, me.vx, me.vz);
          (killed += r.killed), (hurt += r.hurt);
        }
        if (killed || hurt) {
          thudSound();
          this.h.shake(0.25);
          this.crime(killed ? "killPerson" : "hitPerson", me.x, me.z);
        }
      }
      // A car coming fast: people dive out of its way.
      if (sp > 7 && now - this.dodgeAt > 350) {
        this.dodgeAt = now;
        crowd.alarm(me.x + f.fx * 7, me.z + f.fz * 7, 4.5, "dodge");
      }
    }
    for (const m of traffic.movers()) crowd.hitBy(m.x, m.z, m.r, m.vx, m.vz);
    for (const u of this.police.units) if (u.body.speed > 2) crowd.hitBy(u.body.x, u.body.z, 1.3, u.body.vx, u.body.vz);

    // What the traffic did (fires, explosions, horns).
    for (const e of traffic.events.splice(0)) this.onTraffic(e, now);

    // The police: dispatched by the stars, then their events.
    const resp = this.wanted.stars ? response(this.wanted.stars) : null;
    const combat = this.h.combat();
    this.police.myCar = me.inCar ? { x: me.carX, z: me.carZ, r: me.carR, vx: me.vx, vz: me.vz } : null;
    this.police.tick(dt, { x: me.x, z: me.z, vx: me.vx, vz: me.vz, onFoot: me.onFoot, inCar: me.inCar, down: !!combat?.streetDown }, resp);
    for (const e of this.police.events.splice(0)) this.onPolice(e, me);
    this.dispatch(me, resp, now);
    this.solid.add("police", this.police.footprints());
    traffic.blockers = this.police.units.map((u) => ({ x: u.body.x, z: u.body.z }));

    // The wanted level's clocks: seen, searching, lost; arrested.
    // The helicopter: called in at HELI_STARS, sent home below it (heli.ts).
    if (this.wanted.stars >= HELI_STARS && !me.matchOn && (!this.heli || this.heli.s.leaving)) {
      if (!this.heli) this.heli = { s: heliIn(me, Math.floor(now)), look: new PoliceHeli(this.h.scene) };
      this.heli.s.leaving = false;
    } else if (this.heli && this.wanted.stars < HELI_STARS) this.heli.s.leaving = true;
    if (this.heli) {
      if (heliStep(this.heli.s, me, dt)) this.heli.look.draw(this.heli.s, me, dt, this.h.night?.() ?? 0);
      else (this.heli.look.dispose(), (this.heli = null));
    }
    if (this.wanted.stars) {
      this.seen = this.police.sees(me.x, me.z) || heliSees(this.heli?.s ?? null, me, false);
      // Right after a crime they know where you are (the patrol cars are still on their way).
      const known = this.seen || now - this.crimeAt < 12_000;
      const speed = Math.hypot(me.vx, me.vz);
      // Cuffed: on foot with an officer at arm's length; in a stopped car with one at the door.
      const cuffable = !combat?.streetDown && (me.onFoot ? speed < 2.6 && this.police.beside(me.x, me.z, 2.2, 0) : me.inCar && speed < 1.2 && this.police.beside(me.x, me.z, 5.5, 0));
      const was = this.wanted.stars;
      const out = tickWanted(this.wanted, dt, known, cuffable);
      if (out === "lost") this.say("lost");
      // A real chase shaken off: a getaway, paid by how big it was.
      if (out === "lost" && was >= GETAWAY_MIN_STARS) this.onJob?.("getaway", was);
      if (out === "busted") (this.busts++, this.say("busted"), this.voices.say("copBusted", "cop", () => ({ x: me.x, y: 2, z: me.z }), me), this.onSetback?.("busted", was));
      if (out) this.police.standDown();
    } else {
      this.seen = false;
      tickWanted(this.wanted, dt, false, false);
      if (this.police.chasing.length) this.police.standDown();
    }

    // My car burning down, then the blast.
    if (burnCar(this.car.health, dt)) this.myCarBoom(me);

    // Smoke and fire from every hurt car (mine too).
    const smoking = [...traffic.damaged(), ...this.police.damaged()];
    const look = this.car.look;
    if (look !== "ok" && look !== "dented") {
      const f = forward(me.carYaw), front = this.car.health.exploded ? 0 : 1.4;
      smoking.push({ x: me.carX + f.fx * front, y: 0.95, z: me.carZ + f.fz * front, look, burnT: this.car.health.burn });
    }
    this.fx.smoke(smoking, dt);
    this.fx.tick(dt);

    // The siren, heard from the nearest patrol car (how loud at that distance: lib/audio/spatial.ts).
    const car = this.police.chasing.length ? this.police.nearestAt(me.x, me.z) : null;
    this.siren.level(car ? 1 : 0, car);
    this.publish();
  }

  /** Another patrol car when the stars ask for more: from a street out of sight, at a distance. */
  private dispatch(me: StreetMe, resp: ReturnType<typeof response> | null, now: number) {
    if (!resp || this.police.chasing.length >= resp.cars || now - this.dispatchAt < DISPATCH_MS) return;
    this.dispatchAt = now;
    // Up or down the street you're on first (a straight run at you), then anywhere around;
    // a spot with a clear line to you beats one behind the buildings.
    const here = this.h.street(me.x, me.z, 30);
    const dirs = here ? [here.yaw, here.yaw + Math.PI] : [];
    let fallback: { x: number; z: number } | null = null;
    for (let i = 0; i < 12; i++) {
      // (The street's heading as an angle for cos/sin: forward(yaw) is (−sin yaw, −cos yaw).)
      const a = i < dirs.length ? Math.atan2(-Math.cos(dirs[i]), -Math.sin(dirs[i])) : Math.random() * Math.PI * 2;
      const r = 70 + Math.random() * 50;
      const s = this.h.street(me.x + Math.cos(a) * r, me.z + Math.sin(a) * r, 40);
      if (!s) continue;
      const dx = me.x - s.x, dz = me.z - s.z, d = Math.hypot(dx, dz);
      if (d < 55) continue;
      const clear = this.h.collision.raycast({ ox: s.x, oy: 1.2, oz: s.z, dx: dx / d, dy: 0, dz: dz / d }, d) >= d - 2;
      if (!clear) {
        fallback ??= s;
        continue;
      }
      // Facing you (it turns on its own anyway).
      return this.police.spawn(s.x, s.z, Math.atan2(-dx, -dz));
    }
    if (fallback) this.police.spawn(fallback.x, fallback.z, Math.atan2(-(me.x - fallback.x), -(me.z - fallback.z)));
  }

  private onTraffic(e: TrafficEvent, now: number) {
    const me = this.me!;
    const d = Math.hypot(e.x - me.x, e.z - me.z), at = { x: e.x, y: 0.8, z: e.z };
    if (e.kind === "honk") {
      if (now - this.honkAt > 300 && d < 70) {
        this.honkAt = now;
        hornSound(at, 0.88 + ((e.x * 7.3 + e.z) % 1 + 1) % 1 * 0.25);
        // Close by, the driver leans out and says what they think of it.
        if (d < 22 && Math.random() < 0.35) this.driverSays("honk", e.ref);
      }
    } else if (e.kind === "fire") {
      if (d < 60) fireSound(at, 1);
    } else if (e.kind === "alarm") {
      // One alarm at a time (a blast sets off a whole row).
      if (d < 70 && now - this.alarmAt > 2500) (this.alarmAt = now), carAlarmSound(at);
    } else if (e.kind === "crash") {
      // Two street cars met: metal, glass, sparks; people near look round and run.
      const k = Math.min(1, ((e.into ?? 0) - 2) / 16);
      crashSound(k, at);
      if (k > 0.3 && d < 60) skidSound(k, at, 0.08);
      this.fx.sparks(e.x, 0.5, e.z, k);
      this.fx.debris(e.x, 0.6, e.z, k);
      if (d < 25) this.h.shake(Math.min(0.4, k * 0.5 * (1 - d / 25)));
      if ((e.into ?? 0) > 6) this.h.crowd.alarm(e.x, e.z, 10 + 20 * k, "crash");
    } else {
      const when = this.byMe.get(e.ref);
      this.explode(e.x, e.z, when != null && now - when < 90_000, false, e.ref as { yaw?: number; paint?: string });
    }
  }

  private onPolice(e: PoliceEvent, me: StreetMe) {
    if (e.kind === "talk") {
      this.voices.say(e.say, "cop", e.where, me);
      return;
    }
    if (e.kind === "clear") {
      // It's over: "move along", and the people round about come to have a look at the scene.
      this.voices.talk(t(CLEAR_LINES[Math.floor(Math.random() * CLEAR_LINES.length)]), "cop", e.where, me, false);
      this.h.crowd.gather(e.x, e.z, 35, 5, 14);
      return;
    }
    if (e.kind === "boom" || e.kind === "fire") {
      if (e.kind === "boom") this.explode(e.x, e.z, false, false, { yaw: e.yaw, paint: POLICE_WHITE });
      return;
    }
    if (e.kind === "ram") {
      if (!me.inCar) return;
      const k = Math.min(1, e.into / 15);
      this.h.push(e.nx * e.into * 0.7, e.nz * e.into * 0.7);
      this.hurtMyCar(crashDamage(e.into, 0.8));
      this.car.dent(e.x - e.nx * me.carR, 0.55, e.z - e.nz * me.carR, dentDepth(e.into) * 0.8);
      this.fx.sparks(e.x - e.nx * me.carR, 0.5, e.z - e.nz * me.carR, k);
      this.fx.debris(e.x - e.nx * me.carR, 0.6, e.z - e.nz * me.carR, k, e.nx, e.nz);
      crashSound(k);
      this.h.shake(Math.min(0.7, 0.15 + k));
      return;
    }
    // An officer fired.
    const m = this.police.muzzle(e.at, v3);
    const d = Math.hypot(e.x - me.x, e.z - me.z);
    this.fx.vfx.tracer(m.x, m.y, m.z, e.tx, e.ty, e.tz);
    this.fx.vfx.flash(m.x, m.y, m.z);
    shotSound(WEAPONS.pistol.sound, m, "pistol");
    if (!e.hit) return this.fx.vfx.impact(e.tx, Math.max(0.05, e.ty), e.tz, e.ty < 0.3 ? "ground" : "wall");
    if (e.onCar) {
      this.hurtMyCar(3.5);
      // A hole where it went in (on the real body: carDamage raycasts it).
      this.car.shot(m.x, m.y, m.z, e.tx, e.ty, e.tz);
      this.fx.sparks(e.tx, e.ty, e.tz, 0.1);
    } else this.h.combat()?.streetHurt(4 + this.wanted.stars * 1.6 + Math.random() * 4, { x: e.x, z: e.z });
  }

  /** Nothing of this in a match, or when drive mode closes. */
  /** The city isn't drawn (a store's room, a mall, an outing): its hum and sirens fade out (tick brings them back). */
  hush() {
    this.city.level(0);
    this.siren.level(0);
  }

  clear() {
    this.police.clear();
    this.voices.clear();
    this.wanted = calm();
    this.siren.level(0);
    this.publish(true);
  }

  dispose() {
    this.siren.stop();
    this.city.stop();
    this.police.dispose();
    this.heli?.look.dispose();
    this.fx.dispose();
    this.voices.dispose();
    this.h.traffic.extra = null;
    this.listeners.clear();
  }
}
