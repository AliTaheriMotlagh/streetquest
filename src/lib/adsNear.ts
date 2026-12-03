// Search → «Ads»: one list of ads near you from every source — people's own ads posted here (＋ Post →
// Ad, a Product of kind "ad"), Divar's latest by neighbourhood and Sheypoor's. Pure (tests/adsNear.test.ts);
// components/list/AdsList.tsx fetches and draws it.
import type { DivarArea } from "./localData";
import type { AdArea } from "./stores/directory";
import { distanceM, type LatLng } from "./geo";

export type AdSource = "people" | "divar" | "sheypoor";
/** One ad as the list shows it. `area`: the neighbourhood it was pinned in (Divar / Sheypoor). */
export type NearAd = { id: string; source: AdSource; title: string; price: string; photo: string; where: string; ago: string; distanceM: number | null; url: string; shopId?: string; areaId?: string };
/** A person's ad from /api/ads (server/adsNear.ts). */
export type PeopleAd = { id: string; title: string; price: number; photo: string | null; shopId: string; shopName: string; lat: number; lng: number; at: number };

const norm = (s: string) => s.replace(/[‌\s]+/g, " ").trim().toLowerCase();

/**
 * Every source in one list: people's own ads first (they're from here), then Divar's and Sheypoor's by
 * how near their neighbourhood is, the two sites taking turns so neither buries the other. The same
 * title twice (an ad on both sites) shows once. `fmtPrice` turns a person's toman price into text.
 */
export function mergeAds(people: PeopleAd[], divar: DivarArea[], sheypoor: AdArea[], at: LatLng | null, fmtPrice: (toman: number) => string, ago: (ms: number) => string): NearAd[] {
  const dist = (p: LatLng) => (at ? distanceM(at, p) : null);
  const mine: NearAd[] = people
    .map((a) => ({ id: `p${a.id}`, source: "people" as const, title: a.title, price: a.price > 0 ? fmtPrice(a.price) : "", photo: a.photo ?? "", where: a.shopName, ago: ago(a.at), distanceM: dist(a), url: "", shopId: a.shopId }))
    .sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));
  const dv: NearAd[] = [...divar]
    .sort((a, b) => (dist(a) ?? 0) - (dist(b) ?? 0))
    .flatMap((ar) => ar.posts.map((p) => ({ id: `d${p.token}`, source: "divar" as const, title: p.title, price: p.price, photo: p.photo, where: ar.name, ago: p.when, distanceM: dist(ar), url: p.url, areaId: `${ar.city}-${ar.id}` })));
  const sp: NearAd[] = [...sheypoor]
    .sort((a, b) => (dist(a) ?? 0) - (dist(b) ?? 0))
    .flatMap((ar) => ar.ads.map((p) => ({ id: `s${p.id}`, source: "sheypoor" as const, title: p.title, price: p.price, photo: p.img, where: p.area || ar.name, ago: p.ago, distanceM: p.lat != null && p.lng != null ? dist({ lat: p.lat, lng: p.lng }) : dist(ar), url: p.url, areaId: ar.id })));
  const sites: NearAd[] = [];
  for (let i = 0; i < Math.max(dv.length, sp.length); i++) {
    if (dv[i]) sites.push(dv[i]);
    if (sp[i]) sites.push(sp[i]);
  }
  const seen = new Set<string>();
  return [...mine, ...sites].filter((a) => {
    const k = norm(a.title);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** The ads a search and a source chip leave (every word must be in the title or the place). */
export function filterAds(ads: NearAd[], q: string, source: AdSource | "all"): NearAd[] {
  const words = norm(q).split(" ").filter(Boolean);
  return ads.filter((a) => (source === "all" || a.source === source) && words.every((w) => norm(`${a.title} ${a.where}`).includes(w)));
}
