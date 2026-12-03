import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { findCats, sectionTitle } from "@/lib/findHome";
import { STORE_TYPE_KEYS } from "@/lib/stores/directory";
import { LIST_TABS } from "@/lib/listTabs";

describe("Search's home tiles", () => {
  it("are eight: the metro in a metro city, hotels elsewhere", () => {
    const withMetro = findCats(true).map((c) => c.key);
    const without = findCats(false).map((c) => c.key);
    assert.equal(withMetro.length, 8);
    assert.equal(without.length, 8);
    assert.ok(withMetro.includes("metro") && !withMetro.includes("hotels"));
    assert.ok(without.includes("hotels") && !without.includes("metro"));
  });
  it("open a real section with real store types, or another screen", () => {
    const tabs = new Set(LIST_TABS.map((x) => x.key));
    for (const c of [...findCats(true), ...findCats(false)]) {
      if ("open" in c.go) assert.equal(c.go.open, "metro", c.key);
      else {
        assert.ok(tabs.has(c.go.tab), c.key);
        for (const ty of c.go.types ?? []) assert.ok(STORE_TYPE_KEYS.includes(ty), `${c.key}: ${ty}`);
      }
    }
  });
  it("names a section by its tile, else by what it is", () => {
    assert.equal(sectionTitle("stores", "food"), "Food");
    assert.equal(sectionTitle("stores", null), "Results");
    assert.equal(sectionTitle("products"), "Prices");
    assert.equal(sectionTitle("ads"), "Ads");
  });
});
