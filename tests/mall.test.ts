import { test } from "node:test";
import assert from "node:assert/strict";
import {
  END, ESC_TIME, FLOOR_H, FRONTS, HAFTSIN, HALF, HUNT, MALL_TRADES, VOID_X, escalatorAt, frontAt, frontsFor, hideHaftSin, huntSpots, huntStars, isMallStore, mallLayout, mallSeason, mallShops, mallTrade, moveIn, nearestLeft, randomSpot, rideAt, startHunt, stepHunt, steerTo, walkable, waypoint,
  type MallStoreIn, type Pos,
} from "../src/lib/mall";

const AT = { lat: 26.5346, lng: 54.0189 };
const store = (i: number, dist = i * 10, name = `Store ${i}`): MallStoreIn => ({ id: `s${i}`, name, lat: AT.lat, lng: AT.lng, dist, cls: "clothes" });

test("real stores take the fronts nearest first, each name once; the usual trades fill the rest", () => {
  const shops = mallShops([store(3, 30), store(1, 5), store(2, 12, "store 1"), store(4, 40)], 8, AT);
  assert.equal(shops.length, 8);
  assert.deepEqual(shops.slice(0, 3).map((s) => s.id), ["s1", "s3", "s4"], "nearest first; «store 1» again is skipped");
  assert.ok(shops.slice(0, 3).every((s) => s.real));
  const filler = shops.slice(3);
  assert.ok(filler.every((s) => !s.real && MALL_TRADES.some((t) => t.label === s.name)), "filler fronts say their trade, not a brand");
  assert.equal(new Set(shops.map((s) => s.id)).size, 8, "ids are unique");
});

test("a mall grows with its stores, within bounds", () => {
  assert.equal(frontsFor(0), FRONTS.min);
  assert.equal(frontsFor(200), FRONTS.max);
  const small = mallLayout([], AT), big = mallLayout(Array.from({ length: 40 }, (_, i) => store(i)), AT);
  assert.equal(small.fronts.length, FRONTS.min * 4);
  assert.equal(big.fronts.length, FRONTS.max * 4);
  assert.ok(big.len > small.len);
  // The ground floor's fronts get the real stores first.
  assert.ok(big.fronts.filter((f) => f.floor === 0).every((f) => f.shop.real));
});

test("you can walk the ground floor but not through the fountain, the escalators or out of the walls", () => {
  const l = mallLayout([store(1)], AT);
  assert.ok(walkable(l, l.spawn));
  assert.ok(!walkable(l, { x: 0, z: l.fountain.z, floor: 0 }), "fountain");
  assert.ok(!walkable(l, { x: l.esc[0].x, z: (l.esc[0].z0 + l.esc[0].z1) / 2, floor: 0 }), "escalator");
  assert.ok(!walkable(l, { x: HALF + 1, z: -20, floor: 0 }), "through a shop window");
  assert.ok(!walkable(l, { x: 0, z: 1, floor: 0 }), "out of the doors");
  // Walking into the fountain slides round it instead of stopping dead.
  const p: Pos = { x: 0.6, z: l.fountain.z + l.fountain.r + 0.7, floor: 0 };
  const q = moveIn(l, p, 0.2, -0.5);
  assert.ok(walkable(l, q) && (q.x !== p.x || q.z !== p.z));
});

test("upstairs is a ring round the open middle, behind its rail", () => {
  const l = mallLayout([], AT);
  assert.ok(walkable(l, { x: HALF - 2, z: -30, floor: 1 }), "side gallery");
  assert.ok(!walkable(l, { x: 0, z: -30, floor: 1 }), "over the atrium");
  assert.ok(!walkable(l, { x: VOID_X - 0.2, z: -30, floor: 1 }), "leaning over the rail");
  assert.ok(walkable(l, { x: 0, z: -l.len + 1.5, floor: 1 }), "the far walkway");
  assert.ok(walkable(l, { x: 0, z: -END - 1.9, floor: 1 }), "the near walkway");
  assert.ok(!walkable(l, { x: 0, z: -4, floor: 1 }), "no upper floor over the entrance hall");
});

test("the escalators take you up and down, and you step off on the other floor", () => {
  const l = mallLayout([], AT);
  const [up, down] = l.esc;
  // Walking towards the doors at the up escalator's foot gets on; walking away doesn't.
  assert.equal(escalatorAt(l, { x: up.x, z: up.z0 - 0.8, floor: 0 }, 1), up);
  assert.equal(escalatorAt(l, { x: up.x, z: up.z0 - 0.8, floor: 0 }, -1), null);
  assert.equal(escalatorAt(l, { x: down.x, z: down.z1 + 0.8, floor: 1 }, -1), down);
  assert.equal(rideAt(up, 0).y, 0);
  assert.ok(Math.abs(rideAt(up, 0.5).y - FLOOR_H / 2) < 0.05);
  const top = rideAt(up, 1), bottom = rideAt(down, 1);
  assert.equal(top.floor, 1);
  assert.equal(bottom.floor, 0);
  assert.ok(walkable(l, top) && walkable(l, bottom), "you step off somewhere you can stand");
  assert.ok(ESC_TIME > 3);
});

test("a shop's door is found from in front of it, on its own floor", () => {
  const l = mallLayout([store(1), store(2)], AT);
  const f = l.fronts[0]!;
  assert.equal(frontAt(l, { x: f.side * (HALF - 1.2), z: f.z, floor: 0 }), f);
  assert.equal(frontAt(l, { x: f.side * (HALF - 1.2), z: f.z, floor: 1 })?.floor, 1, "upstairs it's the one above");
  assert.equal(frontAt(l, { x: 0, z: f.z, floor: 0 }), null, "not from the middle of the mall");
});

test("the seven Haft-sin things are hidden apart, where you can reach them, two or more upstairs", () => {
  const l = mallLayout([store(1)], AT);
  assert.ok(huntSpots(l).every((p) => walkable(l, p)));
  const items = hideHaftSin(l, 42);
  assert.equal(items.length, 7);
  assert.deepEqual(items.map((i) => i.id), HAFTSIN.map((h) => h.id));
  assert.ok(items.filter((i) => i.floor === 1).length >= 2);
  for (const a of items) for (const b of items) if (a !== b && a.floor === b.floor) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= HUNT.apart - 1e-9);
  assert.deepEqual(hideHaftSin(l, 42), items, "same seed, same places");
});

test("the hunt: pick up within reach on your floor, all seven for stars, the clock runs out", () => {
  const l = mallLayout([], AT), items = hideHaftSin(l, 7);
  let h = startHunt();
  const it = items[0]!;
  h = stepHunt(h, items, { x: it.x + HUNT.reach + 0.5, z: it.z, floor: it.floor }, 1);
  assert.equal(h.found[0], false, "too far");
  h = stepHunt(h, items, { x: it.x, z: it.z, floor: it.floor === 0 ? 1 : 0 }, 1);
  assert.equal(h.found[0], false, "other floor");
  h = stepHunt(h, items, { x: it.x + 0.5, z: it.z, floor: it.floor }, 1);
  assert.equal(h.found[0], true);
  assert.equal(h.last?.i, 0);
  for (const x of items) h = stepHunt(h, items, x, 10);
  assert.equal(h.done, "all");
  assert.equal(huntStars(h), h.t <= HUNT.three ? 3 : 2);
  let slow = startHunt();
  slow = stepHunt(slow, items, items[0]!, HUNT.time + 1);
  assert.equal(slow.done, "time");
  assert.equal(huntStars(slow), 0);
});

test("walking to a goal goes round the fountain, the escalators and the Haft-sin table", () => {
  for (const n of [0, 30]) {
    const l = mallLayout(Array.from({ length: n }, (_, i) => store(i)), AT);
    assert.equal(walkable(l, { x: l.table.x, z: l.table.z, floor: 0 }), false, "the table is in the way");
    // From the doors to behind the fountain: straight through means through the escalators, the table and the fountain.
    const goal = { x: 0, z: l.fountain.z - l.fountain.r - 1.5, floor: 0 as const };
    assert.ok(walkable(l, goal));
    let p: Pos = { ...l.spawn }, side: 1 | -1 = 1, steps = 0;
    while (Math.hypot(p.x - goal.x, p.z - goal.z) > 0.3 && steps < 2000) {
      const r = steerTo(l, p, goal, 0.12, side);
      assert.ok(walkable(l, r.p), "every step is somewhere you can stand");
      (p = r.p), (side = r.side), steps++;
    }
    assert.ok(steps < 2000, `got there (${n} stores)`);
  }
});

test("another floor: head for the escalator going that way", () => {
  const l = mallLayout([], AT);
  const up = waypoint(l, { x: 5, z: -30, floor: 0 }, { x: -9, z: -20, floor: 1 });
  assert.equal(up.floor, 0);
  assert.ok(escalatorAt(l, up, 1)?.up, "from the waypoint, walking on takes the up escalator");
  const down = waypoint(l, { x: -9, z: -20, floor: 1 }, { x: 5, z: -30, floor: 0 });
  assert.equal(down.floor, 1);
  assert.ok(walkable(l, down));
  assert.equal(escalatorAt(l, down, -1)?.up, false, "and from upstairs, the down one");
  const same = { x: 3, z: -20, floor: 0 as const };
  assert.deepEqual(waypoint(l, { x: 0, z: -3, floor: 0 }, same), same);
});

test("shoppers' random stops are always somewhere to stand", () => {
  const l = mallLayout([], AT);
  let s = 1;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 200; i++) {
    const f = (i % 2) as 0 | 1;
    const p = randomSpot(l, f, r);
    assert.equal(p.floor, f);
    assert.ok(walkable(l, p));
  }
});

test("the hint points at the nearest one left, on your floor first", () => {
  const items = [
    { id: "sabzeh" as const, x: 0, z: -5, floor: 0 as const },
    { id: "samanu" as const, x: 0, z: -3, floor: 1 as const },
    { id: "senjed" as const, x: 0, z: -9, floor: 0 as const },
  ];
  const h = { ...startHunt(), found: [false, false, false] };
  assert.equal(nearestLeft(items, h, { x: 0, z: -2, floor: 0 })?.id, "sabzeh");
  assert.equal(nearestLeft(items, { ...h, found: [true, false, false] }, { x: 0, z: -2, floor: 0 })?.id, "senjed", "same floor before a nearer one upstairs");
  assert.equal(nearestLeft(items, { ...h, found: [true, false, true] }, { x: 0, z: -2, floor: 0 })?.id, "samanu");
  assert.equal(nearestLeft(items, { ...h, found: [true, true, true] }, { x: 0, z: -2, floor: 0 }), null);
});

test("malls on the map are recognised by kind or name, in English and Persian", () => {
  assert.ok(isMallStore("mall", "Anything"));
  assert.ok(isMallStore("", "Palladium Mall"));
  assert.ok(isMallStore("", "مرکز خرید پردیس"));
  assert.ok(isMallStore("", "پاساژ مروارید"));
  assert.ok(isMallStore("", "کوروش مال"));
  assert.ok(!isMallStore("clothes", "Mallard Shoes"));
  assert.ok(!isMallStore("bakery", "نان مالکی"));
});

test("the mall dresses for Yalda in December and for Nowruz round 21 March", () => {
  assert.equal(mallSeason(new Date(2026, 11, 4)), "yalda");
  assert.equal(mallSeason(new Date(2026, 11, 23)), "plain");
  assert.equal(mallSeason(new Date(2027, 2, 21)), "nowruz");
  assert.equal(mallSeason(new Date(2027, 3, 2)), "nowruz");
  assert.equal(mallSeason(new Date(2027, 3, 3)), "plain");
  assert.equal(mallSeason(new Date(2027, 6, 1)), "plain");
});

test("a real store's window shows its trade's goods", () => {
  assert.equal(mallTrade("shoes", "fashion"), "shoes", "a mall trade is kept");
  assert.equal(mallTrade("boutique", "fashion"), "clothes");
  assert.equal(mallTrade("mobile_shop", "tech"), "electronics");
  assert.equal(mallTrade(undefined, "cafe"), "cafe");
  assert.equal(mallTrade("hardware", "general"), "hardware", "anything else: shelves of goods");
});
