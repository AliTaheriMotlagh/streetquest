import { test } from "node:test";
import assert from "node:assert/strict";
import { isDrag, rubber, swipeEnd, swipeOffset, velocity, SWIPE_SLOP } from "../src/lib/swipe";

test("a small move is a tap; a list row's vertical move is a scroll, not a drag", () => {
  assert.equal(isDrag(SWIPE_SLOP - 1, 0, "x"), false);
  assert.equal(isDrag(20, 0, "x"), true);
  assert.equal(isDrag(10, 40, "x"), false);
  assert.equal(isDrag(0, -20, "up"), true);
  assert.equal(isDrag(0, 20, "up"), false);
});

test("the card follows the finger the way it may go and resists the other way", () => {
  assert.deepEqual(swipeOffset(50, 0, "x", 300).x, 50);
  assert.equal(swipeOffset(50, 30, "x", 300).y, 0);
  assert.equal(swipeOffset(0, -40, "up", 300).y, -40);
  const down = swipeOffset(0, 200, "up", 300).y;
  assert.ok(down > 0 && down < 24, `rubber band ${down}`);
  assert.ok(swipeOffset(200, 0, "x", 300).opacity < swipeOffset(20, 0, "x", 300).opacity);
  assert.equal(rubber(0), 0);
  assert.ok(rubber(-1000) > -24);
});

test("let go: far enough or a flick goes out, otherwise back", () => {
  assert.deepEqual(swipeEnd(40, 0, 0.1, 0, "x", 300), { out: false });
  assert.deepEqual(swipeEnd(120, 0, 0.1, 0, "x", 300), { out: true, dir: "right" });
  assert.deepEqual(swipeEnd(-30, 0, -0.9, 0, "x", 300), { out: true, dir: "left" });
  // a flick back towards the start doesn't throw it out
  assert.deepEqual(swipeEnd(30, 0, -0.9, 0, "x", 300), { out: false });
  assert.deepEqual(swipeEnd(0, -40, 0, -0.1, "up", 300), { out: true, dir: "up" });
  assert.deepEqual(swipeEnd(0, -12, 0, -0.8, "up", 300), { out: true, dir: "up" });
  assert.deepEqual(swipeEnd(0, -40, 0, 0, "x", 300), { out: false });
});

test("speed is measured over the last ~80 ms", () => {
  const v = velocity([{ x: 0, y: 0, t: 0 }, { x: 10, y: 0, t: 100 }, { x: 60, y: 0, t: 150 }, { x: 100, y: -10, t: 180 }]);
  assert.ok(Math.abs(v.vx - 1.125) < 1e-9, String(v.vx));
  assert.deepEqual(velocity([{ x: 1, y: 1, t: 0 }]), { vx: 0, vy: 0 });
});
