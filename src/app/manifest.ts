import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
import { THEME_COLOR } from "@/lib/theme";
import { dirOf } from "@/lib/i18n";
import { getT } from "@/server/i18n";

// Installable app: opens straight into Search, full screen, with shortcuts. Its words
// follow the language of the browser that asks for it (the language cookie).
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { t, locale } = await getT();
  return {
    id: "/play",
    name: SITE.name,
    short_name: SITE.name,
    description: t(SITE.description),
    start_url: "/play?source=pwa",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    // Any way up: the 3D city and the map are used with the phone on its side too (a
    // portrait lock made installed apps letterbox the landscape view with black bars).
    orientation: "any",
    background_color: THEME_COLOR.light,
    theme_color: THEME_COLOR.light,
    lang: locale,
    dir: dirOf(locale),
    categories: ["shopping", "lifestyle", "travel", "navigation"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t("Search"), short_name: t("Search"), url: "/play?view=list&source=shortcut", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("Post a free ad"), short_name: t("Post"), url: "/play?post=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("Map"), short_name: t("Map"), url: "/play?view=map", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("See your street in 3D"), short_name: t("3D"), url: "/play?drive=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("Video chat with new people"), short_name: t("Video chat"), url: "/play?vchat=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    // The install sheet's pictures (Android's richer install UI): Persian, 360×740 at 3×.
    screenshots: [
      { src: "/screenshots/fa-search.png", sizes: "1080x2220", type: "image/png", form_factor: "narrow", label: t("Search") },
      { src: "/screenshots/fa-map.png", sizes: "1080x2220", type: "image/png", form_factor: "narrow", label: t("Map") },
      { src: "/screenshots/fa-ads.png", sizes: "1080x2220", type: "image/png", form_factor: "narrow", label: t("Ads") },
      { src: "/screenshots/fa-vchat.png", sizes: "1080x2220", type: "image/png", form_factor: "narrow", label: t("Video chat with new people") },
    ],
  };
}
