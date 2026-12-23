// The realistic city's trees: how they grow (lib/treeShape.ts), what stands where, the
// geometry of each level of detail (graphics/trees.ts), and the seasons (lib/season.ts).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { treeGeometry } from "@/components/drive/graphics/trees";
import { TREE_SPECS, TIERS } from "@/components/drive/graphics/quality";
import { seasonAt } from "@/lib/season";
import { spread, TREE_KINDS, treeKindAt, treeShape, WHITEWASHED } from "@/lib/treeShape";

describe("how trees grow", () => {
  it("from the ground up, leaves above the trunk's clear part, the size of a street tree", () => {
    for (const k of TREE_KINDS) {
      const s = treeShape(k);
      assert.deepEqual(s.limbs[0].pts[0], [0, 0, 0]);
      assert.ok(s.crown.y + s.crown.ry > 5 && s.crown.y + s.crown.ry < 12, `${k} height`);
      assert.ok(s.crown.rx > 0.8 && s.crown.rx < 5, `${k} ${s.crown.rx}`);
      for (const q of s.sprays) {
        assert.ok(q.p[1] > s.clear * 0.6, `${k}: leaves at ${q.p[1]}`);
        assert.ok(Math.abs(Math.hypot(...q.dir) - 1) < 1e-6);
      }
      assert.equal(treeShape(k), s, "grown once");
    }
  });
  it("a few sprays can stand for the crown: spread over it, no two the same", () => {
    const s = treeShape("plane"), few = spread(s, 12);
    assert.equal(new Set(few).size, 12);
    for (const side of [(p: number[]) => p[0] > 0.5, (p: number[]) => p[0] < -0.5, (p: number[]) => p[2] > 0.5, (p: number[]) => p[2] < -0.5]) assert.ok(few.some((q) => side(q.p)));
  });
});

describe("which tree stands where", () => {
  const kinds = (place: Parameters<typeof treeKindAt>[2], iran = true) => {
    const n = [0, 0, 0, 0];
    let white = 0;
    for (let x = 0; x < 3000; x += 37) for (let z = 0; z < 3000; z += 41) {
      const k = treeKindAt(x, z, place, iran);
      n[k & 3]++;
      if (k & WHITEWASHED) white++;
    }
    const all = n.reduce((a, b) => a + b);
    return { n: n.map((v) => v / all), white: white / all };
  };
  it("the same one every time; planes along the jube, pines in the forest parks, a mix in parks", () => {
    assert.equal(treeKindAt(4631042, 3946218, "row", true), treeKindAt(4631042, 3946218, "row", true));
    assert.ok(kinds("row").n[0] > 0.5);
    assert.ok(kinds("forest").n[2] > 0.6);
    assert.ok(kinds("park").n.every((v) => v > 0.1));
  });
  it("trunks are whitewashed along some of Iran's streets, never in parks or elsewhere", () => {
    const w = kinds("row").white;
    assert.ok(w > 0.2 && w < 0.8, `${w}`);
    assert.equal(kinds("row", false).white + kinds("park").white, 0);
  });
});

describe("tree geometry", () => {
  it("each level is far lighter than the one before, and as big", () => {
    for (const k of TREE_KINDS) {
      const near = treeGeometry(k, 0), mid = treeGeometry(k, 1), tris = (g: typeof near) => g.getIndex()!.count / 3;
      assert.ok(tris(near) < 2200 && tris(mid) < 400 && tris(mid) < tris(near), `${k}: ${tris(near)} → ${tris(mid)}`);
      for (const g of [near, mid]) g.computeBoundingBox();
      assert.ok(Math.abs(near.boundingBox!.max.y - mid.boundingBox!.max.y) < 1.6, k);
      for (const g of [near, mid]) assert.ok(Array.from(g.getAttribute("position").array).every(Number.isFinite));
    }
  });
  it("a phone draws fewer of the full ones", () => {
    for (let i = 1; i < TIERS.length; i++) assert.ok(TREE_SPECS[TIERS[i]].near >= TREE_SPECS[TIERS[i - 1]].near && TREE_SPECS[TIERS[i]].mid > TREE_SPECS[TIERS[i - 1]].mid);
  });
});

describe("the seasons", () => {
  const on = (d: string, lat = 35.7) => seasonAt(new Date(`2026-${d}T12:00:00Z`), lat);
  it("Tehran: green in summer, gold in late November, thin in January, budding at Nowruz", () => {
    assert.deepEqual(on("07-15"), { autumn: 0, leaves: 1, spring: 0 });
    assert.ok(on("11-25").autumn > 0.9 && on("11-25").leaves > 0.9);
    assert.ok(on("01-20").leaves < 0.25);
    assert.ok(on("04-05").spring > 0.9 && on("04-05").autumn === 0);
  });
  it("turned round in the south, nothing falls in the tropics, earlier autumn in the north", () => {
    assert.ok(on("05-25", -34).autumn > 0.8 && on("12-25", -34).leaves === 1);
    assert.deepEqual(on("12-25", 5), { autumn: 0, leaves: 1, spring: 0 });
    assert.ok(on("11-01", 52).autumn > on("11-01").autumn);
  });
  it("never jumps from one day to the next, the leaves' colour apart when the last ones go", () => {
    for (const lat of [35.7, 52, -34]) for (let d = 0; d < 365; d++) {
      const a = seasonAt(new Date(Date.UTC(2026, 0, 1 + d)), lat), b = seasonAt(new Date(Date.UTC(2026, 0, 2 + d)), lat);
      assert.ok(Math.abs(a.leaves - b.leaves) < 0.06, `${lat} day ${d}: ${a.leaves} → ${b.leaves}`);
    }
  });
});
