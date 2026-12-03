// Kish sea fun (lib/seaFun.ts): the parasail flight (line, rings, winch in) and the dive (air, depth, pearls).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AIR, boatAt, divePearls, FLY_END, floorY, LINE, NO_INPUT, parasailRings, PEARLS, REEF, riderAt, SAIL, schoolAt, seaStars, startDive, startSail, stepDive, stepSail, type SailState, type SeaInput } from "@/lib/seaFun";

const press = (k: Partial<SeaInput>): SeaInput => ({ ...NO_INPUT, ...k });

describe("parasail", () => {
  it("the boat runs a smooth loop and heads along it", () => {
    const a = boatAt(10), b = boatAt(10.1);
    const step = Math.hypot(b.x - a.x, b.z - a.z);
    assert.ok(step > 0.8 && step < 2.5, `moved ${step}`);
    assert.ok(Math.abs((b.x - a.x) / step - a.hx) < 0.05 && Math.abs((b.z - a.z) / step - a.hz) < 0.05);
  });
  it("more line is higher and further back; swinging out goes sideways", () => {
    const lo = riderAt(20, 30, 0), hi = riderAt(20, 90, 0), out = riderAt(20, 60, 1), mid = riderAt(20, 60, 0);
    assert.ok(hi.y > lo.y + 30);
    const boat = boatAt(20);
    assert.ok(Math.hypot(hi.x - boat.x, hi.z - boat.z) > Math.hypot(lo.x - boat.x, lo.z - boat.z));
    assert.ok(Math.hypot(out.x - mid.x, out.z - mid.z) > 20);
  });
  it("takes off, flies, is winched in and lands — a whole flight", () => {
    const rings = parasailRings(7);
    let s: SailState = startSail(rings);
    const phases = new Set<string>();
    for (let i = 0; i < 200 * 30 && s.phase !== "done"; i++) (s = stepSail(s, press({ up: true }), 1 / 30, rings)), phases.add(s.phase);
    assert.deepEqual([...phases], ["up", "fly", "down", "done"]);
    assert.ok(s.t > FLY_END && s.t < FLY_END + 20);
    assert.equal(s.line, 0);
  });
  it("letting out line is capped; a ring counts when you fly through it", () => {
    const rings = parasailRings(3);
    assert.equal(rings.length, SAIL.rings);
    assert.deepEqual(parasailRings(3), rings, "same seed, same rings");
    let s = stepSail({ ...startSail(rings), phase: "fly", line: LINE.max - 1 }, press({ up: true }), 1, rings);
    assert.equal(s.line, LINE.max);
    // Fly exactly the ring's line and side at its time: taken.
    const r0 = rings[0]!;
    const want = (() => {
      for (let line = LINE.min; line <= LINE.max; line += 0.5)
        for (let side = -1; side <= 1; side += 0.05) {
          const p = riderAt(r0.t, line, side);
          if (Math.hypot(p.x - r0.x, p.y - r0.y, p.z - r0.z) < 1) return { line, side };
        }
      return null;
    })();
    assert.ok(want);
    s = stepSail({ ...startSail(rings), phase: "fly", t: r0.t - 1 / 30, line: want.line, side: want.side }, NO_INPUT, 1 / 30, rings);
    assert.equal(s.taken[0], true);
    assert.equal(s.score, 1);
  });
});

describe("dive", () => {
  it("air drains faster deep down and fills at the surface", () => {
    const pearls = divePearls(1);
    const shallow = stepDive({ ...startDive(pearls), y: -2 }, NO_INPUT, 1, pearls);
    const deep = stepDive({ ...startDive(pearls), y: floorY(0, 0) + 1 }, NO_INPUT, 1, pearls);
    assert.ok(AIR.max - deep.air > AIR.max - shallow.air);
    const top = stepDive({ ...startDive(pearls), y: -0.5, air: 40 }, NO_INPUT, 1, pearls);
    assert.ok(top.air > 40);
  });
  it("never goes through the floor, above the surface or out of the reef", () => {
    const pearls = divePearls(2);
    let s = startDive(pearls);
    for (let i = 0; i < 60 * 40; i++) s = stepDive({ ...s, air: AIR.max }, press({ up: true, sink: true, left: i % 300 < 20 }), 1 / 60, pearls);
    assert.ok(s.y >= floorY(s.x, s.z) + 0.49);
    assert.ok(Math.hypot(s.x, s.z) <= REEF.half + 1e-6);
    s = stepDive(s, press({ rise: true }), 60, pearls);
    assert.ok(s.y <= -0.4);
  });
  it("picks up pearls; all of them ends the dive, so does running out of air", () => {
    const pearls = divePearls(5);
    assert.equal(pearls.length, PEARLS);
    for (const p of pearls) assert.ok(p.y > floorY(p.x, p.z) && p.y < 0);
    let s = startDive(pearls);
    for (const p of pearls) s = stepDive({ ...s, x: p.x, y: p.y + 0.2, z: p.z }, NO_INPUT, 0.01, pearls);
    assert.equal(s.score, PEARLS);
    assert.equal(s.done, "all");
    const out = stepDive({ ...startDive(pearls), y: -10, air: 0.01 }, NO_INPUT, 1, pearls);
    assert.equal(out.done, "air");
  });
  it("fish schools stay in the water above the floor", () => {
    for (let i = 0; i < 6; i++)
      for (let t = 0; t < 300; t += 17) {
        const c = schoolAt(i, t);
        assert.ok(c.y > floorY(c.x, c.z) && c.y < 0, `school ${i} at ${t}`);
      }
  });
  it("stars: none, one, two, three", () => {
    assert.deepEqual([seaStars(0, 10), seaStars(3, 10), seaStars(6, 10), seaStars(10, 10)], [0, 1, 2, 3]);
  });
});
