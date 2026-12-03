// The public "things to do" pages (pure; tests/thingsToDo.test.ts): /things-to-do lists every city with outings, and
// /things-to-do/<city> shows that city's outings (lib/travel/activities.ts) by kind, with their price a person and
// how long they take, its guide's highlights (lib/travel/guide.ts) and a link into the trip planner there. Each is
// marked up for search engines as an ItemList of TouristAttraction, each with its Offer (toman → IRR) and, where the
// guide places it, its position.
import { ACTIVITIES, ACT_KINDS, activitiesIn, moodOf, MOODS, type Activity, type ActKind } from "./travel/activities";
import { cityByKey } from "./travel";
import { guideOf, type GuidePlace } from "./travel/guide";
import { tomanOffer } from "./seo";

/** Every city that has outings, most outings first (then by key, for a stable order). */
export function todoCities(): { key: string; n: number }[] {
  const n = new Map<string, number>();
  for (const a of ACTIVITIES) n.set(a.city, (n.get(a.city) ?? 0) + 1);
  return [...n.entries()].filter(([k]) => !!cityByKey(k)).map(([key, c]) => ({ key, n: c })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}
export const hasTodo = (city: string) => !!cityByKey(city) && activitiesIn(city).length > 0;
export const todoPath = (city: string) => `/things-to-do/${city}`;

/** A city's outings grouped by kind, in the kinds' own order; each group cheapest first (free first). */
export function todoGroups(city: string): { kind: ActKind; acts: Activity[] }[] {
  const acts = activitiesIn(city);
  return (Object.keys(ACT_KINDS) as ActKind[])
    .map((kind) => ({ kind, acts: acts.filter((a) => a.kind === kind).sort((a, b) => a.price - b.price || a.id.localeCompare(b.id)) }))
    .filter((g) => g.acts.length > 0);
}

/** The guide place an outing happens at (the guide links places to outings by `act`). */
export function placeOf(a: Activity): GuidePlace | null {
  return guideOf(a.city)?.places.find((p) => p.act === a.id) ?? null;
}

/** Cheapest and dearest paid outing (toman), and how many are free. */
export function priceRange(city: string): { min: number; max: number; free: number } {
  const acts = activitiesIn(city), paid = acts.filter((a) => a.price > 0).map((a) => a.price);
  return { min: paid.length ? Math.min(...paid) : 0, max: paid.length ? Math.max(...paid) : 0, free: acts.length - paid.length };
}

/** The city's other "things to do" pages worth linking from it: same mood first, then the busiest. */
export function relatedCities(city: string, max = 6): string[] {
  const mood = moodOf(city);
  const same = mood ? MOODS[mood].cities.filter((c) => c !== city && hasTodo(c)) : [];
  const rest = todoCities().map((c) => c.key).filter((c) => c !== city && !same.includes(c));
  return [...same, ...rest].slice(0, max);
}

type Tr = (s: string, v?: Record<string, string | number>) => string;
/**
 * The page's JSON-LD: the city as a TouristDestination and its outings as an ItemList of TouristAttraction — each
 * with its offer (a rough price a person, so no availability claim) and its position when the guide has one.
 */
export function todoLd(base: string, city: string, locale: string, t: Tr) {
  const c = cityByKey(city);
  if (!c) return null;
  const name = locale === "fa" ? c.fa : c.en;
  const url = `${base}${todoPath(city)}?lang=${locale}`;
  const items = activitiesIn(city).map((a, i) => {
    const p = placeOf(a);
    return {
      "@type": "ListItem",
      position: i + 1,
      item: {
        "@type": "TouristAttraction",
        name: t(a.title),
        ...(p ? { geo: { "@type": "GeoCoordinates", latitude: p.lat, longitude: p.lng } } : {}),
        ...(a.price > 0 ? { offers: { "@type": "Offer", ...tomanOffer(a.price) } } : { isAccessibleForFree: true }),
        touristType: t(ACT_KINDS[a.kind].label),
      },
    };
  });
  return {
    "@context": "https://schema.org",
    "@type": "TouristDestination",
    "@id": `${base}${todoPath(city)}`,
    name,
    url,
    inLanguage: locale,
    ...(c.lat != null && c.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lng } } : {}),
    containedInPlace: { "@type": "Country", name: locale === "fa" ? "ایران" : "Iran" },
    includesAttraction: { "@type": "ItemList", name: t("Things to do in {city}", { city: name }), numberOfItems: items.length, itemListElement: items },
  };
}
