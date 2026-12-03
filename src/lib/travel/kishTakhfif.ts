// Kish's fun, bookable with today's price (pure; tests/kishTakhfif.test.ts). kish-takhfif.com is a WooCommerce shop of
// Kish activities and restaurant vouchers; its Store API is open (robots.txt only keeps crawlers out of /wp-admin/):
//   GET https://kish-takhfif.com/wp-json/wc/store/v1/products?per_page=100 → 66 products (2026-12-03), one page
// Prices are TOMAN (currency_code "IRT", no minor unit). server/travel.ts reads it twice a day and the trip planner's
// Kish outings show these as their bookable experiences (lib/travel/experiences.ts matchExperience), «Book it» going
// to the product's page. kishtafrihat.ir sells the same things but its robots.txt disallows /wp-json/: a link only.
import type { Experience } from "./experiences";

export const KISH_TAKHFIF_SHOP = "https://kish-takhfif.com/shop/";
export const KISHTAFRIHAT_URL = "https://kishtafrihat.ir/";

/** Not an outing: wallet top-ups, flights, hotel booking, airport VIP, party decoration, "special customers". */
const NOT_FUN = /کیف پول|بلیط هواپیما|بلیت هواپیما|رزرو هتل|تشریفات فرودگاه|تم ساحلی|سفره عقد|مشتریان خاص/;

/** The product's name without the shop's sales words ("… با تخفیف خرید آنلاین و رزرو بلیط", "| بن تخفیف …"). */
export function kishTitle(name: string): string {
  let s = name.replace(/&#8211;|&#8212;/g, "-").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  s = s.split(" | ")[0];
  s = s.replace(/\s*(با بیش از|با تخفیف|خرید آنلاین|خرید بلیط|خرید و رزرو|بن تخفیف|رزرو آنلاین).*$/, "").trim();
  return s || name.trim();
}

const num = (v: unknown) => {
  const n = Number(typeof v === "string" ? v.replace(/[^\d.]/g, "") : v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/**
 * The shop's products as bookable experiences (id `kt:<product id>`, the product page as `url`): only ones in
 * stock with a real price (the shop puts 0, 1 or 4 toman on "choose an option" listings), no non-outings.
 */
export function fromKishTakhfif(json: unknown): Experience[] {
  if (!Array.isArray(json)) return [];
  const out: Experience[] = [];
  for (const raw of json) {
    const r = raw as Record<string, unknown>;
    const id = num(r.id), name = str(r.name), url = str(r.permalink);
    if (!id || !name || !/^https:\/\/kish-takhfif\.com\//.test(url) || r.is_in_stock === false || NOT_FUN.test(name)) continue;
    const p = (r.prices ?? {}) as Record<string, unknown>;
    if (p.currency_code && p.currency_code !== "IRT") continue;
    const unit = 10 ** num(p.currency_minor_unit);
    const price = Math.round(num(p.price) / unit), was = Math.round(num(p.regular_price) / unit);
    if (price < 1000) continue;
    const cats = Array.isArray(r.categories) ? (r.categories as { name?: unknown }[]).map((c) => str(c.name)).filter(Boolean) : [];
    const img = Array.isArray(r.images) ? str((r.images[0] as { src?: unknown } | undefined)?.src) : "";
    out.push({
      id: `kt:${id}`,
      title: kishTitle(name),
      price,
      ...(was > price ? { was } : {}),
      duration: "",
      rating: null,
      reviews: 0,
      image: img || null,
      next: null,
      category: cats[0] ?? "",
      place: "کیش",
      host: "Kish Takhfif",
      url,
      site: "kishtakhfif",
    });
  }
  return out;
}
