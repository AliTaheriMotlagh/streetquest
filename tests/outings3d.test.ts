import { test } from "node:test";
import assert from "node:assert/strict";
import { ACTIVITIES } from "../src/lib/travel/activities";
import { PLAYABLE, THEMES, bestKey, isBest, playCities, playable, playableIn, sunDir } from "../src/lib/outings3d";

test("every playable outing is a real outing the planner sells, once", () => {
  const ids = new Set(ACTIVITIES.map((a) => a.id));
  assert.ok(PLAYABLE.length >= 20);
  for (const p of PLAYABLE) {
    assert.ok(ids.has(p.id), `${p.id} is in the planner`);
    assert.equal(p.city, p.act.city);
    assert.ok(THEMES[p.theme], `${p.id} has a look`);
  }
  assert.equal(new Set(PLAYABLE.map((p) => p.id)).size, PLAYABLE.length);
});

test("by id and by city", () => {
  assert.equal(playable("kish:para")?.game, "parasail");
  assert.equal(playable("nowhere:x"), null);
  assert.ok(playableIn("kish").length >= 8 && playableIn("kish").every((p) => p.city === "kish"));
});

test("the player's city comes first, then the cities with the most to play", () => {
  const c = playCities("tehran");
  assert.equal(c[0]!.city, "tehran");
  const rest = c.slice(1);
  for (let i = 1; i < rest.length; i++) assert.ok(rest[i - 1]!.n >= rest[i]!.n);
  assert.equal(playCities()[0]!.city, "kish", "with no city: Kish has the most");
});

test("each theme's sun is a unit vector above the horizon", () => {
  for (const look of Object.values(THEMES)) {
    const d = sunDir(look);
    assert.ok(Math.abs(Math.hypot(d.x, d.y, d.z) - 1) < 1e-9);
    assert.ok(d.y > 0);
  }
});

test("a best is kept only when it beats the last", () => {
  assert.equal(bestKey("kish:para"), "sq.outing.best.kish:para");
  assert.ok(isBest(10, null));
  assert.ok(!isBest(0, null), "nothing scored is no best");
  assert.ok(isBest(11, 10) && !isBest(10, 10));
});
