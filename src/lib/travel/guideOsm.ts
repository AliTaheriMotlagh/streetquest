// A city guide's long tail from OpenStreetMap (pure; tests/guideOsm.test.ts): every named hotel, restaurant, café,
// bank, mosque, pharmacy, police station, fuel station, bike hire, supermarket… inside the city's box, read from the
// country extract by scripts/guide-osm.ts into src/data/guide/<city>.json and merged after the hand-picked places in
// lib/travel/guide.ts (places within a few metres of a hand-picked one, or with its name nearby, are left out).
// © OpenStreetMap contributors, ODbL.
import { distanceM } from "../geo";

/** Kept in step with GuideKind in guide.ts (that file imports the data, so the type lives there too). */
export type OsmGuideKind = "beach" | "sight" | "fun" | "shop" | "park" | "go" | "health" | "stay" | "food" | "money" | "pray" | "help" | "grocery";
type Tags = Record<string, string>;

/** What a visitor would call this map feature, or null when it isn't one for the guide. */
export function osmGuideKind(t: Tags): OsmGuideKind | null {
  const a = t.amenity, tr = t.tourism, l = t.leisure, s = t.shop;
  if (tr && /^(hotel|apartment|guest_house|hostel|motel|chalet|resort)$/.test(tr)) return "stay";
  if (a && /^(restaurant|cafe|fast_food|ice_cream|food_court)$/.test(a)) return "food";
  if (a && /^(bank|atm|bureau_de_change)$/.test(a)) return "money";
  if (a === "place_of_worship") return "pray";
  if ((a && /^(hospital|clinic|pharmacy|doctors|dentist)$/.test(a)) || t.healthcare === "hospital" || t.healthcare === "pharmacy") return "health";
  if (a === "police" || tr === "information") return "help";
  if ((a && /^(fuel|ferry_terminal|bicycle_rental|car_rental|bus_station|taxi|boat_rental)$/.test(a)) || t.aeroway === "terminal") return "go";
  if (t.natural === "beach" || l === "beach_resort") return "beach";
  if ((tr && /^(theme_park|zoo|aquarium)$/.test(tr)) || (l && /^(water_park|amusement_arcade|bowling_alley|marina)$/.test(l)) || (a && /^(cinema|theatre|dive_centre)$/.test(a)) || t.sport === "scuba_diving") return "fun";
  if ((tr && /^(museum|viewpoint|attraction|gallery)$/.test(tr)) || t.historic) return "sight";
  if (l === "park" || l === "garden") return "park";
  if (s === "mall" || s === "department_store") return "shop";
  if (s === "supermarket" || s === "convenience") return "grocery";
  return null;
}

const PERSIAN = /[؀-ۿ]/;
/** Same name, whatever the spelling: Arabic vs Persian yeh/kaf, spaces and half-spaces, a leading «هتل». */
export const sameName = (a: string, b: string) => normName(a) === normName(b) && normName(a) !== "";
export const normName = (s: string) =>
  s
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[‌‏\s\-_.،,'"«»()]+/g, "")
    .replace(/^(هتل|رستوران|کافه|بانک|مسجد|داروخانه|پارک|بوستان|ساحل|مرکزخرید)/, "")
    .toLowerCase();

/** The one cuisine we name (the first one the map gives that we know). */
const CUISINES = ["persian", "iranian", "seafood", "fish", "kebab", "pizza", "burger", "sandwich", "italian", "arab", "indian", "chinese", "japanese", "sushi", "international", "coffee_shop", "ice_cream", "steak_house", "chicken", "breakfast", "local"] as const;
export type Cuisine = (typeof CUISINES)[number];

export type OsmGuideRow = {
  slug: string;
  kind: OsmGuideKind;
  fa: string;
  en: string;
  lat: number;
  lng: number;
  stars?: number;
  phone?: string;
  web?: string;
  hours?: string;
  cuisine?: Cuisine;
};

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();
/** A phone number a phone can dial: digits and a leading +, the first one when the map lists several. */
export function dialable(s: string | undefined): string | undefined {
  const first = clean(s).split(/[;,/]/)[0].replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^\d+]/g, "");
  return first.replace(/(?!^)\+/g, "").length >= 7 ? first : undefined;
}
/** A web address worth linking: http(s) only. */
export function webOf(t: Tags): string | undefined {
  const w = clean(t.website || t["contact:website"] || t.url);
  if (/^https?:\/\/[^\s]+\.[^\s]+$/i.test(w)) return w;
  if (/^www\.[^\s]+\.[^\s]+$/i.test(w)) return `https://${w}`;
  const ig = clean(t["contact:instagram"]).replace(/^@/, "");
  if (/^https?:\/\/(www\.)?instagram\.com\//i.test(ig)) return ig;
  if (/^[A-Za-z0-9_.]{2,30}$/.test(ig)) return `https://instagram.com/${ig}`;
  return undefined;
}

/** A map feature (point, or the middle of a shape) as a guide row; null when unnamed or not for the guide. */
export function osmGuideRow(el: { type: "node" | "way"; id: number; lat: number; lng: number; tags: Tags }): OsmGuideRow | null {
  const t = el.tags;
  const kind = osmGuideKind(t);
  const name = clean(t.name);
  if (!kind || !name) return null;
  const fa = clean(t["name:fa"]) || (PERSIAN.test(name) ? name : "") || clean(t["name:en"]) || name;
  const en = clean(t["name:en"]) || (!PERSIAN.test(name) ? name : "") || fa;
  const stars = Number.parseInt(t.stars ?? "", 10);
  const cuisine = clean(t.cuisine).toLowerCase().split(/[;,]/).map((x) => x.trim()).find((x): x is Cuisine => (CUISINES as readonly string[]).includes(x));
  const row: OsmGuideRow = { slug: `osm-${el.type[0]}${el.id}`, kind, fa, en, lat: Math.round(el.lat * 1e5) / 1e5, lng: Math.round(el.lng * 1e5) / 1e5 };
  if (kind === "stay" && stars >= 1 && stars <= 7) row.stars = stars;
  const phone = dialable(t.phone || t["contact:phone"] || t["contact:mobile"]);
  if (phone) row.phone = phone;
  const web = webOf(t);
  if (web) row.web = web;
  const hours = clean(t.opening_hours);
  if (hours && hours.length <= 80) row.hours = hours;
  if (kind === "food" && cuisine) row.cuisine = cuisine;
  return row;
}

/** Rows not already in the hand-picked list: none of the same kind within 40 m of one, none with its name within 400 m; one per name per 150 m. */
export function newRows<P extends { kind: string; fa: string; en: string; lat: number; lng: number }>(rows: OsmGuideRow[], have: P[]): OsmGuideRow[] {
  const out: OsmGuideRow[] = [];
  for (const r of rows) {
    const dup = (p: { kind: string; fa: string; en: string; lat: number; lng: number }, near: number) => {
      const d = distanceM(p, r);
      return (d < 40 && p.kind === r.kind) || (d < near && (sameName(p.fa, r.fa) || sameName(p.en, r.en)));
    };
    if (have.some((p) => dup(p, 400)) || out.some((p) => dup(p, 150))) continue;
    out.push(r);
  }
  return out;
}

/** Rows in a stable order (kind, then Persian name) so a rebuild's diff shows only what changed. */
export const sortRows = (rows: OsmGuideRow[]) => [...rows].sort((a, b) => a.kind.localeCompare(b.kind) || a.fa.localeCompare(b.fa, "fa") || a.slug.localeCompare(b.slug));
