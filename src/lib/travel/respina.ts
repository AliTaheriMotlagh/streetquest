// Respina24 (respina24.ir) hotels and outings (pure; tests/respina.test.ts). Its tickets are in lib/travel/index.ts
// (fromRespinaFlights / Trains / Buses). The site's pages read open JSON that anyone can ask for, and its robots.txt
// allows everything; server/travel.ts asks gently and keeps each answer for hours:
//   POST /nuxtApi/hotel/getCityHotels {city, startDate, endDate, type: "all", roomType: "0", first: true}
//        → { data: { hotels: [{ hotelId, hotelNameFa, hotelStar, hotelLatitude, hotelImage, link, minPricePerNight }] } }
//        Hotel prices are RIALS (a night's room, the cheapest).
//   POST /apiTourism/getTravelsSearch {city, page, perPage ≤ 50, sort: "cheap", dateFrom, dateTo}
//        → { list: [{ productId, name, categoryTitle(Fa), image, prices: [{ priceIntAdl }] }], category: [{ searchUrl }] }
//        One row per outing and day; outing prices are TOMAN («۶۰۰٬۰۰۰ تومان» in the same row).
//   POST /apiTourism/getCities → the six cities it sells outings in.
// Respina's hotel photos also go first on the Jabama hotels whose photos are on Alibaba's CDN, which sends 1–2 MB files
// slowly or answers 502 (2026-12-03): the same hotel by name in the same city.
import { distanceM, type LatLng } from "../geo";
import { amenitiesOf, normFa, respinaSlug, slowPhoto, type Stay } from "./index";
import type { Experience } from "./experiences";

export const RESPINA = "https://respina24.ir";
/** Our city keys it sells outings in (its /apiTourism/getCities, 2026-12-03). */
export const RESPINA_TOURISM_CITIES = ["tehran", "mashhad", "shiraz", "kish", "tabriz", "neyshabur"] as const;
const TOURISM_SLUG: Record<string, string> = { neyshabur: "nishapur" };
export const respinaTourismSlug = (city: string) => ((RESPINA_TOURISM_CITIES as readonly string[]).includes(city) ? TOURISM_SLUG[city] ?? city : null);
/** Where all of a city's outings are on the site. */
export const respinaTourismUrl = (city: string) => `${RESPINA}/tourism/search/${respinaTourismSlug(city) ?? city}`;
export const respinaHotelsUrl = (city: string) => `${RESPINA}/hotel/${respinaSlug(city)}`;

const abs = (u?: string | null) => (!u ? "" : /^https?:\/\//.test(u) ? u : `${RESPINA}/${u.replace(/^\/+/, "")}`);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

type RsHotel = { hotelId?: string; hotelNameFa?: string; hotelName?: string; hotelCategory?: string; hotelStar?: string; hotelLatitude?: string; hotelLongitude?: string; hotelImage?: string; hotelCityName?: string; link?: string; minPricePerNight?: number; minPrice?: number; minPriceDiscount?: number; userRate?: number; hotelOptions?: { option_name?: string }[] };

/** A city's hotels as stays (toman a night), nearest to `here` measured when given. */
export function fromRespinaHotels(json: unknown, cityKey: string, here?: LatLng | null): Stay[] {
  const list = (json as { data?: { hotels?: RsHotel[] } })?.data?.hotels;
  if (!Array.isArray(list)) return [];
  const out: Stay[] = [];
  for (const h of list) {
    const rial = num(h.minPricePerNight) || num(h.minPrice);
    const name = (h.hotelNameFa ?? "").trim();
    if (!h.hotelId || !name || rial <= 0) continue;
    const lat = Number(h.hotelLatitude), lng = Number(h.hotelLongitude);
    const at = Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? { lat, lng } : null;
    const off = num(h.minPriceDiscount);
    const price = Math.round(rial / 10);
    const amen = amenitiesOf((h.hotelOptions ?? []).map((o) => o.option_name ?? ""));
    const photo = abs(h.hotelImage);
    const kindWord = (h.hotelCategory ?? "هتل").trim();
    out.push({
      id: `respina:${h.hotelId}`,
      source: "respina",
      name: name.startsWith(kindWord) ? name : `${kindWord} ${name}`,
      kind: /آپارتمان/.test(kindWord) ? "apartment" : /سنتی|بوم/.test(kindWord) ? "ecolodge" : /مهمان|مسافرخانه|هاستل/.test(kindWord) ? "hostel" : "hotel",
      city: cityKey,
      lat: at?.lat,
      lng: at?.lng,
      dist: here && at ? Math.round(distanceM(here, at)) : undefined,
      price,
      was: off > 0 && off < 90 ? Math.round(price / (1 - off / 100)) : undefined,
      rating: h.userRate && h.userRate > 0 ? Math.round(h.userRate * 10) / 10 : undefined,
      stars: Number(h.hotelStar) > 0 ? Math.min(5, Math.round(Number(h.hotelStar))) : undefined,
      photo,
      photos: photo ? [photo] : [],
      url: h.link && /^https:\/\/respina24\.ir\//.test(h.link) ? h.link : respinaHotelsUrl(cityKey),
      amenities: amen.length ? amen : undefined,
    });
  }
  return out;
}

/** "هتل آرامیس کیش" and "آرامیس" are the same hotel: its name without the kind and the city. */
export const hotelKey = (name: string, cityFa = "") =>
  normFa(name.replace(/^(رزرو\s+)?(هتل|هتل آپارتمان|اقامتگاه|مهمانسرا|مهمانپذیر)\s+/, "").replace(cityFa ? new RegExp(`\\s*${cityFa}$`) : /$^/, ""));

/** Jabama's stays, a hotel with no quick photo (none, or only Alibaba's slow ones) taking Respina's photo of the same
 *  hotel first (and its stars and place when it has none). */
export function borrowPhotos(jabama: Stay[], respina: Stay[], cityFa = ""): Stay[] {
  if (!respina.length) return jabama;
  const theirs = new Map(respina.map((s) => [hotelKey(s.name, cityFa), s]));
  return jabama.map((s) => {
    const r = s.kind === "hotel" && (!s.photo || slowPhoto(s.photo)) ? theirs.get(hotelKey(s.name, cityFa)) : undefined;
    return !r ? s : { ...s, photo: r.photo, photos: [r.photo, ...s.photos].filter(Boolean), stars: s.stars ?? r.stars, lat: s.lat ?? r.lat, lng: s.lng ?? r.lng, dist: s.dist ?? r.dist };
  });
}
/** Respina's hotels that Jabama's list doesn't have (by name). */
export function notListed(jabama: Stay[], respina: Stay[], cityFa = ""): Stay[] {
  const ours = new Set(jabama.filter((s) => s.kind === "hotel").map((s) => hotelKey(s.name, cityFa)));
  return respina.filter((r) => !ours.has(hotelKey(r.name, cityFa)));
}
/** Both lists as one: Jabama's first (its order holds, with borrowed photos), then Respina's others. */
export const joinHotels = (jabama: Stay[], respina: Stay[], cityFa = ""): Stay[] => [...borrowPhotos(jabama, respina, cityFa), ...notListed(jabama, respina, cityFa)];

type RsTour = { productId?: string; name?: string; categoryId?: string; categoryTitle?: string; categoryTitleFa?: string; image?: string; organizer?: string; durationDays?: number | null; time?: string | null; prices?: { priceIntAdl?: number; priceIntAdlBefore?: number }[]; dateStart?: number };
type RsCategory = { id?: string; searchUrl?: string };
/** Not outings: travel insurance, car hire. */
const NOT_FUN = new Set(["special-tour-services", "car-rental"]);

/** A city's outings, each once (its cheapest day), cheapest first. */
export function fromRespinaTourism(json: unknown, city: string): Experience[] {
  const j = json as { list?: RsTour[]; category?: RsCategory[] } | null;
  if (!Array.isArray(j?.list)) return [];
  const catUrl = new Map((j!.category ?? []).map((c) => [c.id ?? "", c.searchUrl ?? ""]));
  const by = new Map<string, Experience>();
  for (const x of j!.list!) {
    const id = String(x.productId ?? ""), title = (x.name ?? "").trim();
    if (!id || !title || NOT_FUN.has(x.categoryTitle ?? "")) continue;
    const p = x.prices?.[0], price = num(p?.priceIntAdl), before = num(p?.priceIntAdlBefore);
    const had = by.get(id);
    if (had && (!price || had.price <= price)) continue;
    const page = catUrl.get(x.categoryId ?? "");
    by.set(id, {
      id: `rs:${id}`,
      title,
      price,
      was: before > price ? before : undefined,
      duration: x.time ?? "",
      rating: null,
      reviews: 0,
      image: abs(x.image) || null,
      next: x.dateStart ? new Date(x.dateStart * 1000).toISOString() : null,
      category: (x.categoryTitleFa ?? "").trim(),
      place: "",
      host: (x.organizer ?? "").trim(),
      url: page && /^https:\/\/respina24\.ir\//.test(page) ? page : respinaTourismUrl(city),
      site: "respina",
    });
  }
  return [...by.values()].sort((a, b) => a.price - b.price || a.title.localeCompare(b.title));
}
