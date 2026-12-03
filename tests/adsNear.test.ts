// Search → Ads (lib/adsNear.ts): people's ads, Divar and Sheypoor in one list near you.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterAds, mergeAds, type PeopleAd } from "@/lib/adsNear";
import type { DivarArea } from "@/lib/localData";
import type { AdArea } from "@/lib/stores/directory";

const at = { lat: 35.7, lng: 51.4 };
const post = (token: string, title: string) => ({ token, title, price: "۱۰ میلیون", when: "۱ ساعت پیش", note: "", photo: "", url: `https://divar.ir/v/${token}` });
const divar: DivarArea[] = [
  { city: 1, citySlug: "tehran", id: 2, name: "Far", lat: 35.8, lng: 51.4, distanceM: 0, posts: [post("f1", "Old bike")] },
  { city: 1, citySlug: "tehran", id: 1, name: "Near", lat: 35.701, lng: 51.4, distanceM: 0, posts: [post("n1", "Sofa"), post("n2", "iPhone 13")] },
];
const sheypoor: AdArea[] = [{ id: "a", name: "Vanak", lat: 35.75, lng: 51.41, ads: [{ id: "s1", title: "Laptop", area: "Vanak", price: "20M", img: "", url: "https://sheypoor.com/1", ago: "now", cat: "" }, { id: "s2", title: "sofa", area: "", price: "", img: "", url: "", ago: "", cat: "" }] }];
const people: PeopleAd[] = [{ id: "x", title: "Guitar for sale", price: 3_000_000, photo: null, shopId: "sh", shopName: "Ali", lat: 35.7, lng: 51.4, at: 0 }];
const merged = () => mergeAds(people, divar, sheypoor, at, (n) => `${n} T`, () => "ago");

describe("ads near you", () => {
  it("people's own ads first, then the sites by distance taking turns", () => {
    assert.deepEqual(merged().map((a) => a.id), ["px", "dn1", "ss1", "dn2", "df1"]);
    assert.equal(merged()[0].price, "3000000 T");
  });
  it("the same title on two sites shows once (Divar's sofa, not Sheypoor's)", () => {
    const sofas = merged().filter((a) => a.title.toLowerCase() === "sofa");
    assert.equal(sofas.length, 1);
    assert.equal(sofas[0].source, "divar");
  });
  it("filters by words and by source", () => {
    assert.deepEqual(filterAds(merged(), "iphone", "all").map((a) => a.id), ["dn2"]);
    assert.deepEqual(filterAds(merged(), "", "sheypoor").map((a) => a.id), ["ss1"]);
    assert.deepEqual(filterAds(merged(), "near", "divar").map((a) => a.id), ["dn1", "dn2"]);
  });
});
