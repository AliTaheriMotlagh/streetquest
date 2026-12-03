// A city guide's long tail from OpenStreetMap (lib/travel/guideOsm.ts): which map features a visitor wants, their
// names in both languages, stars/phone/web/hours/cuisine, and leaving out what the hand-picked list already has.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dialable, newRows, normName, osmGuideKind, osmGuideRow, sameName, sortRows, webOf } from "@/lib/travel/guideOsm";

const el = (tags: Record<string, string>, lat = 26.54, lng = 54.0, id = 1) => ({ type: "node" as const, id, lat, lng, tags });

describe("guide from OSM", () => {
  it("kinds a visitor looks for, nothing else", () => {
    const k = (t: Record<string, string>) => osmGuideKind(t);
    assert.equal(k({ tourism: "hotel" }), "stay");
    assert.equal(k({ tourism: "apartment" }), "stay");
    assert.equal(k({ amenity: "cafe" }), "food");
    assert.equal(k({ amenity: "fast_food" }), "food");
    assert.equal(k({ amenity: "bank" }), "money");
    assert.equal(k({ amenity: "bureau_de_change" }), "money");
    assert.equal(k({ amenity: "place_of_worship", religion: "muslim" }), "pray");
    assert.equal(k({ amenity: "pharmacy" }), "health");
    assert.equal(k({ amenity: "police" }), "help");
    assert.equal(k({ amenity: "fuel" }), "go");
    assert.equal(k({ amenity: "bicycle_rental" }), "go");
    assert.equal(k({ aeroway: "terminal" }), "go");
    assert.equal(k({ natural: "beach" }), "beach");
    assert.equal(k({ amenity: "dive_centre" }), "fun");
    assert.equal(k({ tourism: "theme_park" }), "fun");
    assert.equal(k({ historic: "castle" }), "sight");
    assert.equal(k({ leisure: "park" }), "park");
    assert.equal(k({ shop: "mall" }), "shop");
    assert.equal(k({ shop: "supermarket" }), "grocery");
    for (const t of [{ highway: "bus_stop" }, { shop: "hairdresser" }, { office: "company" }, { amenity: "school" }, {}] as Record<string, string>[]) assert.equal(k(t), null, JSON.stringify(t));
  });
  it("a row: Persian and English names, hotel stars, a dialable phone, a web link, hours, one cuisine", () => {
    const r = osmGuideRow(el({ tourism: "hotel", name: "هتل داریوش", "name:en": "Dariush Grand Hotel", stars: "5", phone: "+98 76 4444 1234; 0764445", website: "www.dariush.ir", opening_hours: "24/7" }, 26.523456789, 54.0, 42))!;
    assert.deepEqual(r, { slug: "osm-n42", kind: "stay", fa: "هتل داریوش", en: "Dariush Grand Hotel", lat: 26.52346, lng: 54, stars: 5, phone: "+987644441234", web: "https://www.dariush.ir", hours: "24/7" });
    const f = osmGuideRow({ type: "way", id: 7, lat: 26.5, lng: 54, tags: { amenity: "restaurant", name: "Fish House", cuisine: "regional;seafood", stars: "4" } })!;
    assert.equal(f.slug, "osm-w7");
    assert.equal(f.cuisine, "seafood");
    assert.equal(f.stars, undefined); // stars only for hotels
    assert.equal(f.fa, "Fish House"); // no Persian name: the one it has
    assert.equal(f.en, "Fish House");
    assert.equal(osmGuideRow(el({ amenity: "cafe", name: "کافه دریا" }))!.en, "کافه دریا");
    assert.equal(osmGuideRow(el({ amenity: "cafe" })), null); // unnamed
    assert.equal(osmGuideRow(el({ office: "company", name: "X" })), null);
  });
  it("phones and links: Persian digits, junk and non-web links dropped", () => {
    assert.equal(dialable("۰۷۶ ۴۴۴۵ ۱۲۳۴"), "07644451234");
    assert.equal(dialable("123"), undefined);
    assert.equal(dialable(undefined), undefined);
    assert.equal(webOf({ website: "https://kish.ir/x" }), "https://kish.ir/x");
    assert.equal(webOf({ website: "javascript:alert(1)" }), undefined);
    assert.equal(webOf({ "contact:instagram": "@kish.cafe" }), "https://instagram.com/kish.cafe");
    assert.equal(webOf({}), undefined);
  });
  it("names match across spellings (Arabic yeh/kaf, half-spaces, a leading «هتل»)", () => {
    assert.ok(sameName("پارک دلفین‌ها", "پارک دلفين ها"));
    assert.ok(sameName("هتل شایان", "شایان"));
    assert.equal(normName("Kish Mall"), "kishmall");
    assert.ok(!sameName("", ""));
  });
  it("leaves out the hand-picked ones and repeats, sorts stably", () => {
    const have = [{ kind: "sight", fa: "کشتی یونانی", en: "Greek Ship", lat: 26.52614, lng: 53.90812 }];
    const rows = [
      osmGuideRow(el({ tourism: "viewpoint", name: "کشتی یونانی" }, 26.5262, 53.9082, 1))!, // same name, 8 m away
      osmGuideRow(el({ historic: "wreck", name: "Wreck" }, 26.52615, 53.90813, 2))!, // same kind, 1 m away
      osmGuideRow(el({ amenity: "cafe", name: "کافه ساحل" }, 26.52615, 53.90813, 3))!, // other kind at the same spot: kept
      osmGuideRow(el({ amenity: "cafe", name: "کافه ساحل" }, 26.5262, 53.9082, 4))!, // the same café again
      osmGuideRow(el({ amenity: "bank", name: "بانک ملی" }, 26.55, 54.0, 5))!,
      osmGuideRow(el({ amenity: "bank", name: "بانک ملی" }, 26.56, 54.0, 6))!, // another branch, 1 km off: kept
    ];
    const out = newRows(rows, have);
    assert.deepEqual(out.map((r) => r.slug), ["osm-n3", "osm-n5", "osm-n6"]);
    assert.deepEqual(sortRows(out).map((r) => r.kind), ["food", "money", "money"]);
  });
});
