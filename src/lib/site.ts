import { msg, type Vars } from "./i18n";

export const SITE = {
  name: "StreetQuest",
  tagline: msg("Everything near you, in one search."),
  description: msg(
    "Find food, stores, prices and ads near you, with phone, hours and directions. Post a free ad, put your store on the map, and see your street in 3D.",
  ),
  // NEXT_PUBLIC_SITE_URL wins; on Vercel fall back to the project's production domain.
  url: (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")
  ).replace(/\/$/, ""),
  /** Who made it (the footer's «Made by», the structured data's founder). */
  maker: { name: msg("Ali Taheri Motlagh"), url: "https://alitaherimotlagh.remixt.app/" },
  keywords: [msg("stores near me"), msg("restaurants near me"), msg("prices near me"), msg("free classified ads"), msg("post a free ad"), msg("local search"), msg("store directory"), msg("put my store on the map"), msg("order for pickup"), msg("3D city map"), msg("trip planner")],
};

/** The marketing copy in the reader's language. */
export function siteText(t: (message: string, vars?: Vars) => string) {
  return {
    tagline: t(SITE.tagline),
    description: t(SITE.description),
    keywords: SITE.keywords.map((k) => t(k)),
  };
}
