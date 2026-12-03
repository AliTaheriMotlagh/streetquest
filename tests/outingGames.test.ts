// The 3D outings (lib/outings3d.ts: which real outing plays as what; lib/outingGames.ts: ride, cable car, slope, dunes).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NO_INPUT, axes, type SeaInput } from "@/lib/seaFun";
import { PLAYABLE, THEMES, bestKey, isBest, playCities, playable, playableIn, sunDir } from "@/lib/outings3d";
import { ACTIVITIES } from "@/lib/travel/activities";
import {
  CABLE, DUNES, FILM, RIDE, SIGHTS, SLOPE, alongLine, cabinAt, cableGround, cableStars, cableY, duneFlags, duneStars, duneY, kalutRidges, lookCable, lookDir, nearestOnLine, rideCourse, rideStars, ridgeRho,
  safeAhead, sightAt, slopePar, slopeStars, slopeTrack, snapCable, startCable, startDunes, startRide, startSlope, stepCable, stepDunes, stepRide, stepSlope, throughGate, type DuneState, type RideState, type SlopeState,
} from "@/lib/outingGames";

const press = (k: Partial<SeaInput>): SeaInput => ({ ...NO_INPUT, ...k });

describe("which outings play in 3D", () => {
  it("every playable is a real outing, in more than one city, Kish first by count", () => {
    const ids = new Set(ACTIVITIES.map((a) => a.id));
    assert.ok(PLAYABLE.length >= 20);
    for (const p of PLAYABLE) assert.ok(ids.has(p.id), p.id), assert.ok(THEMES[p.theme], p.theme);
    const cities = playCities();
    assert.equal(cities[0]!.city, "kish");
    assert.ok(cities.length >= 8);
    assert.equal(playCities("tehran")[0]!.city, "tehran", "the player's city first");
    assert.equal(playable("kish:para")!.game, "parasail");
    assert.equal(playable("tehran:tochal")!.game, "cable");
    assert.equal(playable("tehran:golestan"), null, "a palace is visited, not played");
    assert.ok(playableIn("qeshm").some((p) => p.variant === "mangrove"));
  });
  it("the sun is above the horizon; bests only go up", () => {
    for (const k of Object.keys(THEMES) as (keyof typeof THEMES)[]) {
      const d = sunDir(THEMES[k]);
      assert.ok(d.y > 0 && Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9, k);
    }
    assert.equal(isBest(100, null), true);
    assert.equal(isBest(100, 120), false);
    assert.equal(isBest(0, null), false);
    assert.match(bestKey("kish:para"), /kish:para/);
  });
  it("a stick pushed further wins over a button", () => {
    assert.deepEqual(axes(press({ left: true })), { x: -1, y: 0 });
    assert.deepEqual(axes(press({ ax: 0.4, ay: -0.5 })), { x: 0.4, y: -0.5 });
    assert.deepEqual(axes(press({ up: true, ay: -2 })), { x: 0, y: -1 });
  });
});

describe("ride: gates on the water", () => {
  it("the course is a loop with its gates in order along it", () => {
    const c = rideCourse(4, "jetski");
    assert.equal(c.gates.length, RIDE.jetski.gates);
    assert.equal(c.bonus.length, RIDE.jetski.bonus);
    assert.ok(c.len > 800 && c.len < 4000, `len ${c.len}`);
    assert.deepEqual(rideCourse(4, "jetski").gates, c.gates, "same seed, same course");
    const last = c.gates.at(-1)!;
    assert.ok(Math.hypot(last.x - c.pts[0]!.x, last.z - c.pts[0]!.z) < 1, "the finish is where you start");
    const p = alongLine(c.pts, c.cum, c.len / 3);
    assert.ok(nearestOnLine(c.pts, p.x, p.z).d < 1e-6);
  });
  it("a gate counts only going through it the right way, between the buoys", () => {
    const g = { x: 0, z: 0, tx: 0, tz: -1, w: 10 };
    assert.equal(throughGate(0, 2, 0, -2, g), true);
    assert.equal(throughGate(0, -2, 0, 2, g), false, "backwards");
    assert.equal(throughGate(8, 2, 8, -2, g), false, "outside the buoys");
  });
  it("full throttle along the line finishes the course and scores every gate", () => {
    const c = rideCourse(9, "boat"), spec = RIDE.boat;
    let s: RideState = startRide(c);
    // An autopilot: steer at a point 25 m further along the line.
    for (let i = 0; i < 60 * 400 && !s.done; i++) {
      const near = nearestOnLine(c.pts, s.x, s.z);
      let best = 0, bd = Infinity;
      c.pts.forEach((p, k) => {
        const d = Math.hypot(p.x - near.x, p.z - near.z);
        if (d < bd) (bd = d), (best = k);
      });
      const aim = alongLine(c.pts, c.cum, c.cum[best]! + 25);
      const want = Math.atan2(-(aim.x - s.x), -(aim.z - s.z));
      let d = want - s.yaw;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      s = stepRide(s, press({ ay: 0.8, ax: Math.max(-1, Math.min(1, -d * 2)) }), 1 / 60, c, spec);
    }
    assert.equal(s.done, "finish");
    assert.equal(s.next, c.gates.length);
    assert.ok(s.points >= c.gates.length * 100);
    assert.ok(rideStars(s, c) >= 2);
  });
  it("time runs out if you sit still; a mangrove channel's bank pushes you back", () => {
    const c = rideCourse(2, "glass");
    let s = startRide(c);
    s = stepRide(s, NO_INPUT, c.limit + 1, c, RIDE.glass);
    assert.equal(s.done, "time");
    assert.equal(rideStars(s, c), 0);
    const m = rideCourse(3, "mangrove");
    const start = startRide(m);
    const off = stepRide({ ...start, x: start.x + 40, speed: 5 }, NO_INPUT, 1 / 60, m, RIDE.mangrove);
    assert.ok(nearestOnLine(m.pts, off.x, off.z).d <= RIDE.mangrove.channel + 1e-6);
    assert.equal(off.hits, 1);
  });
});

describe("cable car: photos of the sights", () => {
  it("the cabin climbs from the bottom station to the top, always above the ground", () => {
    for (const th of ["alborz", "caspian", "kish"] as const) {
      const spec = CABLE[th];
      assert.equal(cabinAt(spec, 0).z, 0);
      assert.ok(Math.abs(cabinAt(spec, spec.dur).z + spec.len) < 1e-6);
      for (let t = 0; t <= spec.dur; t += 0.5) {
        const c = cabinAt(spec, t);
        assert.ok(c.y > cableGround(spec, c.u) + 2, `${th} at ${t}: ${c.y} vs ground ${cableGround(spec, c.u)}`);
      }
      assert.ok(cableY(spec, spec.len) > cableY(spec, 0));
    }
  });
  it("a photo aimed at a sight scores it, a better one replaces it, the film runs out", () => {
    const th = "alborz", spec = CABLE[th];
    let s = stepCable(startCable(th), NO_INPUT, 10, th);
    // Milad tower, behind and below: nothing else is within a photo's frame of it.
    const cab = cabinAt(spec, s.t), peak = SIGHTS[th].find((x) => x.id === "milad")!;
    const v = { x: peak.at.x - cab.x, y: peak.at.y - cab.y, z: peak.at.z - cab.z };
    const yaw = Math.atan2(-v.x, -v.z), pitch = Math.atan2(v.y, Math.hypot(v.x, v.z));
    const d = lookDir(yaw, pitch), n = Math.hypot(v.x, v.y, v.z);
    assert.ok(Math.abs(d.x - v.x / n) < 1e-9 && Math.abs(d.y - v.y / n) < 1e-9);
    const off = snapCable(lookCable({ ...s, yaw, pitch }, 0.12, 0), th);
    const i = SIGHTS[th].indexOf(peak);
    s = snapCable({ ...s, yaw, pitch }, th);
    assert.equal(s.last?.how, "shot");
    assert.equal(s.best[i], peak.pts);
    assert.ok(off.best[i]! < peak.pts, "off-centre is worth less");
    const again = snapCable(s, th);
    assert.equal(again.points, s.points, "the same photo again adds nothing");
    let empty = { ...s, film: 1 };
    empty = snapCable(empty, th);
    assert.equal(empty.film, 0);
    assert.equal(snapCable(empty, th), empty);
    assert.equal(stepCable(s, NO_INPUT, spec.dur, th).done, "end");
    assert.ok(cableStars(s) >= 1);
    assert.equal(FILM, startCable(th).film);
  });
  it("the bird flies, the peak stays", () => {
    const eagle = SIGHTS.alborz.find((x) => x.move)!;
    assert.notDeepEqual(sightAt("alborz", eagle, 0), sightAt("alborz", eagle, 5));
    assert.deepEqual(sightAt("alborz", SIGHTS.alborz[0]!, 3), SIGHTS.alborz[0]!.at);
  });
});

describe("slope: sled on rails", () => {
  it("the track runs downhill, ~ its length, with bends both ways", () => {
    const tr = slopeTrack(5, "coaster");
    assert.ok(tr.length >= SLOPE.coaster.len && tr.length < SLOPE.coaster.len + 200);
    for (let i = 1; i < tr.length; i++) assert.ok(tr[i]!.y < tr[i - 1]!.y && Math.abs(tr[i]!.s - tr[i - 1]!.s - 1) < 1e-9);
    assert.ok(tr.some((p) => p.k > 0) && tr.some((p) => p.k < 0));
    assert.ok(tr.every((p) => Math.abs(p.yaw) <= 2.0 + 1e-9 + 0.08), "never turns back uphill for long");
  });
  it("braking for the bends gets down clean; never braking makes the safety brake grab", () => {
    const tr = slopeTrack(5, "coaster"), spec = SLOPE.coaster;
    let careful: SlopeState = startSlope(), wild: SlopeState = startSlope();
    for (let i = 0; i < 60 * 600 && !careful.done; i++) {
      const safe = safeAhead(tr, careful.s, spec) * 0.85;
      careful = stepSlope(careful, press({ ay: careful.v > safe ? -1 : 0.3 }), 1 / 60, tr, "coaster");
    }
    for (let i = 0; i < 60 * 600 && !wild.done; i++) wild = stepSlope(wild, press({ ay: 1 }), 1 / 60, tr, "coaster");
    assert.equal(careful.done, "finish");
    assert.equal(careful.crashes, 0);
    assert.equal(wild.done, "finish");
    assert.ok(wild.crashes > 0, "too fast into a bend");
    assert.ok(slopeStars(careful, tr, "coaster") >= 2);
    assert.ok(slopePar(tr, "coaster") > 60);
    assert.equal(safeAhead([{ x: 0, y: 0, z: 0, yaw: 0, k: 0, grade: 0.1, s: 0 }], 0, spec), Infinity);
  });
});

describe("dunes: flags in the sand", () => {
  it("crests are sharp enough to jump: fast over one and you're in the air, then land", () => {
    const flags = duneFlags(1, "buggy", [], "desert");
    assert.equal(flags.length, DUNES.buggy.flags);
    let s: DuneState = startDunes(flags, "desert");
    let flew = 0, jumps = 0;
    for (let i = 0; i < 60 * 40 && !s.done; i++) {
      s = stepDunes(s, press({ up: true }), 1 / 60, flags, [], "desert", DUNES.buggy);
      if (s.y > duneY(s.x, s.z, "desert") + 0.3) flew++;
      if (s.last?.how === "jump" && s.last.t === s.t) jumps++;
      assert.ok(s.y >= duneY(s.x, s.z, "desert") - 1e-6, "never under the sand");
    }
    assert.ok(flew > 0, "got air");
    assert.ok(jumps > 0 && s.points > 0, "a jump scores");
  });
  it("kalut ridges block; reaching every flag finishes with a time bonus", () => {
    const ridges = kalutRidges(3, DUNES.buggy.radius);
    assert.ok(ridges.length > 10);
    const rg = ridges[0]!;
    const hit = stepDunes({ ...startDunes([], "kaluts"), x: rg.x, z: rg.z, y: duneY(rg.x, rg.z, "kaluts"), speed: 10, got: [false] }, NO_INPUT, 1 / 60, [{ x: 999, y: 0, z: 999 }], ridges, "kaluts", DUNES.buggy);
    assert.ok(ridgeRho(rg, hit.x, hit.z) >= 1 - 1e-9, "pushed out of the ridge");
    assert.equal(hit.last?.how, "hit");
    const flags = duneFlags(3, "jeep", ridges, "kaluts");
    for (const f of flags) for (const r of ridges) assert.ok(ridgeRho(r, f.x, f.z) >= 1);
    let s = startDunes(flags, "kaluts");
    for (const f of flags) s = stepDunes({ ...s, x: f.x, z: f.z, y: duneY(f.x, f.z, "kaluts"), speed: 0 }, NO_INPUT, 0.01, flags, ridges, "kaluts", DUNES.jeep);
    assert.equal(s.done, "all");
    assert.equal(duneStars(s), 3);
    assert.ok(s.points > flags.length * 150);
  });
});
