import { test } from "node:test";
import assert from "node:assert/strict";
import { blockedAt, layoutRoom } from "../src/lib/interior";
import { aisleSigns, arrive, atCounter, browseSpots, counterSpot, doorCall, RUN, shoppersFor, steer, stickRuns, WALK, type Vel } from "../src/lib/shopPlay";
import { STORE_KINDS } from "../src/lib/storeKinds";
import { calm, report } from "../src/lib/street/wanted";

const menu = [
  { title: "چلوکباب کوبیده", section: "غذای اصلی" },
  { title: "جوجه کباب", section: "غذای اصلی" },
  { title: "نوشابه خانواده", section: "نوشیدنی" },
  { title: "دوغ محلی", section: "نوشیدنی" },
  { title: "سالاد شیرازی", section: "پیش غذا" },
];
const market = Array.from({ length: 160 }, (_, i) => ({ title: `کالا ${i}`, section: i % 3 ? "لبنیات" : "تنقلات" }));

test("walking eases up to speed and back down, never faster than the run", () => {
  let v: Vel = { vx: 0, vz: 0 };
  v = steer(v, 1, 0, 0, false, 1 / 60);
  const first = Math.hypot(v.vx, v.vz);
  assert.ok(first > 0 && first < WALK / 2, "no instant start");
  for (let i = 0; i < 120; i++) v = steer(v, 1, 0, 0, false, 1 / 60);
  assert.ok(Math.abs(v.vz + WALK) < 1e-6 && Math.abs(v.vx) < 1e-6, "forward at yaw 0 is −z, at walking pace");
  for (let i = 0; i < 120; i++) v = steer(v, 1, 1, 0, true, 1 / 60);
  assert.ok(Math.abs(Math.hypot(v.vx, v.vz) - RUN) < 1e-6, "diagonals are capped at the run");
  v = steer(v, 0, 0, 0, false, 1 / 60);
  assert.ok(Math.hypot(v.vx, v.vz) < RUN && Math.hypot(v.vx, v.vz) > 0, "lets go: slows, not stops dead");
  for (let i = 0; i < 60; i++) v = steer(v, 0, 0, 0, false, 1 / 60);
  assert.equal(Math.hypot(v.vx, v.vz), 0);
  assert.ok(stickRuns(0, 1) && !stickRuns(0.5, 0.5));
});

test("walking to a tapped spot stops on it", () => {
  let x = 0, z = 5, v: Vel = { vx: 0, vz: 0 };
  for (let i = 0; i < 400; i++) {
    v = arrive(v, x, z, 1, 2, 1 / 60);
    (x += v.vx / 60), (z += v.vz / 60);
  }
  assert.ok(Math.hypot(x - 1, z - 2) < 0.05, `ended at ${x.toFixed(2)},${z.toFixed(2)}`);
});

test("every room has a free spot at the counter to pay at, and you're at the counter there (not by the door)", () => {
  for (const kind of STORE_KINDS) {
    const r = layoutRoom(kind, menu, 5);
    const c = counterSpot(r);
    assert.equal(blockedAt(r, c.x, c.z), false, `${kind}: free`);
    assert.ok(atCounter(r, c.x, c.z), `${kind}: counts as at the counter`);
    assert.ok(!atCounter(r, r.spawn.x, r.spawn.z), `${kind}: the door is not the counter`);
  }
});

test("the door: out with nothing unpaid; called back once; then it's stealing — a wanted star", () => {
  assert.equal(doorCall(0, false), "out");
  assert.equal(doorCall(0, true), "out");
  assert.equal(doorCall(2, false), "warn");
  assert.equal(doorCall(2, true), "steal");
  // Without the game layer: called back once, then the keeper takes them back — no alarm, no star.
  assert.equal(doorCall(2, false, false), "warn");
  assert.equal(doorCall(2, true, false), "back");
  assert.equal(doorCall(0, true, false), "out");
  const w = calm();
  assert.equal(report(w, "shoplift", 2), 1, "the keeper calls it in: one star");
});

test("aisle signs hang over the fixtures with things on them, named after their main section", () => {
  const r = layoutRoom("market", market, 9);
  const signs = aisleSigns(r, market);
  assert.ok(signs.length >= 2);
  for (const s of signs) assert.ok(["لبنیات", "تنقلات"].includes(s.text));
  assert.ok(signs.some((s) => s.text === "لبنیات"), "the bigger section gets signs");
  // No sections → no signs.
  assert.equal(aisleSigns(r, market.map((m) => ({ title: m.title }))).length, 0);
});

test("shoppers browse at free spots in front of the shelves; more in a big shop", () => {
  for (const kind of STORE_KINDS) {
    const r = layoutRoom(kind, market, 4);
    const spots = browseSpots(r);
    assert.ok(spots.length >= 2, `${kind}: somewhere to browse`);
    for (const p of spots) assert.equal(blockedAt(r, p.x, p.z), false, `${kind}: free spot`);
  }
  const big = layoutRoom("market", market, 1), small = layoutRoom("bakery", menu, 1);
  assert.ok(shoppersFor(big, false) > shoppersFor(small, false));
  assert.ok(shoppersFor(big, true) <= 1, "lite: one at most");
});
