// The app's five tabs and its two screens (pure; tests/appView.test.ts). StreetQuest is a local search
// app with a 3D city, no longer a game:
//  - Search ("list"): the home — one search box, categories, what's near you (FindHome.tsx);
//  - Map ("map"): the same places on the map;
//  - ＋ Post: an ad, a product with its price, or your own store (PostSheet.tsx);
//  - 3D: your real streets in 3D — drive, walk, go into a store;
//  - Me: your store, wallet, orders, friends, jobs and settings (MePanel.tsx).
// Search and Map are screens (the choice stays on the device); the other three open over them.
import { msg } from "./i18n";
import type { IconName } from "./iconPaths";

export type AppView = "list" | "map";
export type AppTab = "find" | "map" | "post" | "3d" | "me";
export const APP_TABS: { key: AppTab; icon: IconName; label: string }[] = [
  { key: "find", icon: "search", label: msg("Search") },
  { key: "map", icon: "map", label: msg("Map") },
  { key: "post", icon: "plus", label: msg("Post") },
  { key: "3d", icon: "cube", label: msg("3D") },
  { key: "me", icon: "user", label: msg("Me") },
];
export const VIEW_KEY = "sq_view";

/** A saved or linked view. The old "game" view (and nothing saved) opens the home: Search. */
export const parseView = (v: string | null | undefined): AppView => (v === "map" ? "map" : "list");

/** Which tab is lit: an open tab-sheet (post, me) wins, then the 3D city, then the screen. */
export function activeTab(view: AppView, open: { post?: boolean; me?: boolean; drive?: boolean }): AppTab {
  if (open.post) return "post";
  if (open.me) return "me";
  if (open.drive) return "3d";
  return view === "map" ? "map" : "find";
}

/** The old game's map layers (money drops, timed jobs, strangers): never on the map now (friends still are). */
export const GAME_LAYERS = ["money", "jobs", "players"] as const;
export const layerShown = (layer: string) => !(GAME_LAYERS as readonly string[]).includes(layer);
