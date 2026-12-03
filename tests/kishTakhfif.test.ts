// Kish's fun with today's price from kish-takhfif.com (lib/travel/kishTakhfif.ts) and the outings it stands for.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fromKishTakhfif, kishTitle } from "../src/lib/travel/kishTakhfif";
import { activitiesIn } from "../src/lib/travel/activities";
import { bookableCity, bookableCityUrl, experienceSite, experienceUrl, matchExperience } from "../src/lib/travel/experiences";

const product = (id: number, name: string, price: string, extra: Record<string, unknown> = {}) => ({
  id, name, permalink: `https://kish-takhfif.com/تفریح/x/${id}/`, is_in_stock: true,
  prices: { price, regular_price: extra.regular ?? price, currency_code: "IRT", currency_minor_unit: 0 },
  categories: [{ name: "تفریحات دریایی" }], images: [{ src: `https://kish-takhfif.com/i/${id}.jpg` }], ...extra,
});
// The shop's real names (2026-12-03).
const SHOP = [
  product(2723, "پاراسل کیش", "2300000", { regular: "2750000" }),
  product(2641, "غواصی در کیش با تخفیف", "2800000"),
  product(109860, "تونل باد کیش با تخفیف", "3300000"),
  product(2555, "بانجی جامپینگ کیش خرید آنلاین و رزرو بلیط با تخفیف", "6448000"),
  product(3127, "قلعه وحشت کیش | هتل زامبی کیش با تخفیف تا 90% بلیط کلبه وحشت", "850000"),
  product(3096, "پارک دلفین کیش با تخفیف خرید آنلاین و رزرو بلیط", "1840000"),
  product(170925, "شارژ کیف پول", "0"),
  product(89610, "رستوران های کیش | رزرو و خرید بن تخفیف", "1"),
  product(90611, "بلیط هواپیما دقیقه نود تور ارزان کیش", "540000"),
  product(1, "ناموجود", "500000", { is_in_stock: false }),
  { ...product(2, "جای دیگر", "500000"), permalink: "https://evil.example/x" },
];

describe("kish-takhfif", () => {
  it("keeps the outings with a real price, in toman, and drops the rest", () => {
    const list = fromKishTakhfif(SHOP);
    assert.deepEqual(list.map((e) => e.id), ["kt:2723", "kt:2641", "kt:109860", "kt:2555", "kt:3127", "kt:3096"]);
    assert.deepEqual([list[0].price, list[0].was, list[0].title, list[0].site], [2300000, 2750000, "پاراسل کیش", "kishtakhfif"]);
    assert.equal(list[1].was, undefined, "no discount → no old price");
    assert.equal(experienceUrl(list[0]), SHOP[0].permalink);
    assert.equal(experienceSite(list[0]), "Kish Takhfif");
    assert.deepEqual(fromKishTakhfif(null), []);
  });
  it("cleans the sales words off the names", () => {
    assert.equal(kishTitle("بانجی جامپینگ کیش خرید آنلاین و رزرو بلیط با تخفیف"), "بانجی جامپینگ کیش");
    assert.equal(kishTitle("قلعه وحشت کیش | هتل زامبی کیش"), "قلعه وحشت کیش");
    assert.equal(kishTitle("کشتی امیرکبیر کیش با بیش از 60% تخفیف جشنواره"), "کشتی امیرکبیر کیش");
  });
  it("matches Kish's outings to the shop's products", () => {
    const list = fromKishTakhfif(SHOP);
    const byId = Object.fromEntries(activitiesIn("kish").map((a) => [a.id, matchExperience(a, list, "کیش")?.id ?? null]));
    assert.equal(byId["kish:para"], "kt:2723");
    assert.equal(byId["kish:dive"], "kt:2641");
    assert.equal(byId["kish:windtunnel"], "kt:109860");
    assert.equal(byId["kish:bungee"], "kt:2555");
    assert.equal(byId["kish:horror"], "kt:3127");
    assert.equal(byId["kish:dolphin"], "kt:3096");
    assert.equal(byId["kish:swimdolphin"], null, "swimming with dolphins is not the dolphin park");
  });
  it("Kish is bookable (its shop), Jabama's cities stay Jabama's, others have none", () => {
    assert.equal(bookableCity("kish"), "kish");
    assert.equal(bookableCityUrl("kish"), "https://kish-takhfif.com/shop/");
    assert.equal(bookableCity("tehran"), "tehran");
    assert.equal(bookableCity("qeshm"), null);
    assert.equal(experienceUrl({ id: "42" }), "https://jabama.events/events/42");
  });
});
