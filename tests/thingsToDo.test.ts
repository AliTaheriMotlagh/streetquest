// The public "things to do" pages (lib/thingsToDo.ts): which cities, how they're grouped, their JSON-LD.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasTodo, placeOf, priceRange, relatedCities, todoCities, todoGroups, todoLd, todoPath } from "../src/lib/thingsToDo";
import { activitiesIn } from "../src/lib/travel/activities";

const t = (s: string, v?: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v?.[k] ?? ""));

describe("things to do pages", () => {
  it("lists every city with outings once, the busiest first", () => {
    const list = todoCities();
    assert.equal(list[0].key, "kish", "Kish has the most outings");
    assert.equal(new Set(list.map((c) => c.key)).size, list.length);
    assert.ok(list.every((c) => hasTodo(c.key) && c.n === activitiesIn(c.key).length));
    assert.equal(hasTodo("nowhere"), false);
    assert.equal(todoPath("kish"), "/things-to-do/kish");
  });
  it("groups a city's outings by kind, free and cheap first, none lost", () => {
    const groups = todoGroups("kish");
    assert.equal(groups.flatMap((g) => g.acts).length, activitiesIn("kish").length);
    for (const g of groups) assert.deepEqual(g.acts.map((a) => a.price), [...g.acts.map((a) => a.price)].sort((a, b) => a - b));
    const r = priceRange("kish");
    assert.ok(r.min > 0 && r.max >= r.min && r.free >= 1);
  });
  it("places an outing where its guide says, and links related cities by mood", () => {
    assert.equal(placeOf(activitiesIn("kish").find((a) => a.id === "kish:greek")!)?.id, "kish:greek-ship");
    const rel = relatedCities("kish");
    assert.ok(rel.includes("qeshm"), "another sea island first");
    assert.ok(!rel.includes("kish"));
  });
  it("marks the page up as a destination with priced attractions", () => {
    const ld = todoLd("https://x.app", "kish", "fa", t)!;
    assert.equal(ld["@type"], "TouristDestination");
    assert.equal(ld.name, "کیش");
    const items = ld.includesAttraction.itemListElement;
    assert.equal(items.length, activitiesIn("kish").length);
    type Item = { name: string; offers?: unknown; isAccessibleForFree?: boolean; geo?: { latitude: number } };
    const dive = items.find((i) => i.item.name === "Scuba diving")! as { item: Item };
    assert.deepEqual(dive.item.offers, { "@type": "Offer", price: "28000000", priceCurrency: "IRR" }, "toman × 10");
    const ship = items.find((i) => i.item.name === "Sunset at the Greek ship")! as { item: Item };
    assert.equal(ship.item.isAccessibleForFree, true);
    assert.equal(ship.item.geo?.latitude, 26.52614);
    assert.equal(todoLd("https://x.app", "nowhere", "en", t), null);
  });
});
