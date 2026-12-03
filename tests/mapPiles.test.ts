// The map leaves out places piled on one point (lib/mapPiles.ts): a source's guess, not a position.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dropPiles, PILE_MAX } from "@/lib/mapPiles";

describe("map piles", () => {
  const at = (lat: number, lng: number, id: string) => ({ id, lat, lng });
  it("drops a pile of many on one point, keeps the rest in order", () => {
    const pile = Array.from({ length: 40 }, (_, i) => at(35.75756, 51.40996, `d${i}`));
    const out = dropPiles([at(35.7, 51.4, "a"), ...pile, at(35.71, 51.41, "b")]);
    assert.deepEqual(out.map((x) => x.id), ["a", "b"]);
  });
  it("keeps a few in one building, and points a metre apart are not one point", () => {
    const few = Array.from({ length: PILE_MAX }, (_, i) => at(35.7, 51.4, `s${i}`));
    assert.equal(dropPiles(few).length, PILE_MAX);
    const spread = Array.from({ length: 20 }, (_, i) => at(35.7 + i * 0.00002, 51.4, `p${i}`));
    assert.equal(dropPiles(spread).length, 20);
  });
  it("returns the same list when nothing is piled", () => {
    const l = [at(1, 2, "x")];
    assert.equal(dropPiles(l), l);
  });
});

import { oneFingerZoom, PX_PER_ZOOM } from "@/lib/mapGesture";
describe("one-finger zoom", () => {
  it("down zooms in, up zooms out, continuous and inside the limits", () => {
    assert.equal(oneFingerZoom(15, PX_PER_ZOOM, 3, 19), 16);
    assert.equal(oneFingerZoom(15, -PX_PER_ZOOM / 2, 3, 19), 14.5);
    assert.equal(oneFingerZoom(18.5, 1000, 3, 19), 19);
    assert.equal(oneFingerZoom(4, -1000, 3, 19), 3);
  });
});
