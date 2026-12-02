// Saved places (lib/saved.ts): one entry per place, newest first, a second tap removes it, bad data is dropped.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isSaved, parseSaved, placeKey, SAVED_MAX, toggleSaved } from "../src/lib/saved";

const cafe = { name: "Café Lamiz ", lat: 35.70011, lng: 51.40019 };

describe("saved places", () => {
  it("the same place from two cards is one key", () => {
    assert.equal(placeKey("café lamiz", { lat: 35.70014, lng: 51.40021 }), placeKey(cafe.name, cafe));
  });
  it("saves on top, a second tap removes it", () => {
    const one = toggleSaved([], cafe, 1);
    assert.equal(one.length, 1);
    assert.equal(one[0].name, "Café Lamiz");
    const two = toggleSaved(one, { name: "Bakery", lat: 35.71, lng: 51.41 }, 2);
    assert.deepEqual(two.map((s) => s.name), ["Bakery", "Café Lamiz"]);
    assert.ok(isSaved(two, placeKey(cafe.name, cafe)));
    assert.deepEqual(toggleSaved(two, cafe).map((s) => s.name), ["Bakery"]);
  });
  it("keeps at most SAVED_MAX", () => {
    let list = [] as ReturnType<typeof toggleSaved>;
    for (let i = 0; i < SAVED_MAX + 5; i++) list = toggleSaved(list, { name: `P${i}`, lat: 35 + i / 1000, lng: 51 });
    assert.equal(list.length, SAVED_MAX);
    assert.equal(list[0].name, `P${SAVED_MAX + 4}`);
  });
  it("drops malformed storage", () => {
    assert.deepEqual(parseSaved("not json"), []);
    assert.deepEqual(parseSaved('{"a":1}'), []);
    assert.equal(parseSaved(JSON.stringify([{ key: "k", name: "A", lat: 1, lng: 2, at: 3 }, { name: "no key" }, null])).length, 1);
  });
});
