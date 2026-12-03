// The Search home's category grid (pure; tests/findHome.test.ts): eight tiles, two rows of four on a
// phone. Each opens a screen the app already has — the store list narrowed to some kinds of store,
// product prices, the trip planner, hotels, ads near you — or another part of the app (the metro).
// The metro tile only shows in a city with a metro; elsewhere hotels take its place.
import { msg } from "./i18n";
import type { IconName } from "./iconPaths";
import type { ListTab } from "./listTabs";
import type { StoreType } from "./stores/directory";

/** What a tile opens: a section of Search (optionally narrowed), or another screen. */
export type FindGo = { tab: ListTab; types?: StoreType[]; deals?: boolean } | { open: "metro" };
export type FindCat = { key: string; icon: IconName; label: string; go: FindGo };

const FOOD: StoreType[] = ["food", "cafe", "sweets", "bakery"];
const SHOPS: StoreType[] = ["grocery", "fruit", "butcher", "clothing", "home", "digital", "building", "gifts", "pets", "tobacco", "other"];
const HEALTH: StoreType[] = ["health", "doctor", "pharmacy", "beauty"];

const ALL: Record<string, FindCat> = {
  food: { key: "food", icon: "food", label: msg("Food"), go: { tab: "stores", types: FOOD } },
  shops: { key: "shops", icon: "store", label: msg("Shops"), go: { tab: "stores", types: SHOPS } },
  prices: { key: "prices", icon: "tag", label: msg("Prices"), go: { tab: "products" } },
  ads: { key: "ads", icon: "megaphone", label: msg("Ads"), go: { tab: "ads" } },
  deals: { key: "deals", icon: "percent", label: msg("Deals"), go: { tab: "stores", deals: true } },
  health: { key: "health", icon: "medical", label: msg("Health"), go: { tab: "stores", types: HEALTH } },
  travel: { key: "travel", icon: "plane", label: msg("Travel"), go: { tab: "travel" } },
  metro: { key: "metro", icon: "train", label: msg("Metro"), go: { open: "metro" } },
  hotels: { key: "hotels", icon: "bed", label: msg("Hotels"), go: { tab: "hotels" } },
};

/** The eight tiles, in order: the metro where there is one, hotels everywhere else. */
export function findCats(hasMetro: boolean): FindCat[] {
  return ["food", "shops", "prices", "ads", "deals", "health", "travel", hasMetro ? "metro" : "hotels"].map((k) => ALL[k]);
}

/** One tile by its key (a link's ?cat=), hotels and the metro included. */
export const findCat = (key: string | null | undefined): FindCat | null => (key && ALL[key]) || null;

/** A section's title on its page (the home's tiles name them; a typed search is "Results"). */
export function sectionTitle(tab: ListTab, cat?: string | null): string {
  if (cat && ALL[cat]) return ALL[cat].label;
  return tab === "products" ? msg("Prices") : tab === "travel" ? msg("Travel") : tab === "hotels" ? msg("Hotels") : tab === "ads" ? msg("Ads") : msg("Results");
}
