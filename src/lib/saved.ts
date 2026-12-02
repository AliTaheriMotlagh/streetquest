// Saved places (pure; tests/saved.test.ts): the ★ Save on a place's card, listed in Me → Saved places.
// Kept on the device (components/game/saved.ts), newest first, one entry per place.
import type { LatLng } from "./geo";

export type SavedPlace = LatLng & { key: string; name: string; at: number };
export const SAVED_KEY = "sq_saved";
export const SAVED_MAX = 100;

/** One place, wherever it was saved from: its name and where it is (to ~10 m). */
export const placeKey = (name: string, p: LatLng) => `${name.trim().toLowerCase()}@${p.lat.toFixed(4)},${p.lng.toFixed(4)}`;

export const isSaved = (list: SavedPlace[], key: string) => list.some((s) => s.key === key);

/** Save it (on top) or, if it's already there, take it off. */
export function toggleSaved(list: SavedPlace[], place: { name: string } & LatLng, now = Date.now()): SavedPlace[] {
  const key = placeKey(place.name, place);
  if (isSaved(list, key)) return list.filter((s) => s.key !== key);
  return [{ key, name: place.name.trim(), lat: place.lat, lng: place.lng, at: now }, ...list].slice(0, SAVED_MAX);
}

/** What's stored, cleaned: anything malformed is dropped. */
export function parseSaved(raw: string | null | undefined): SavedPlace[] {
  try {
    const v = JSON.parse(raw ?? "[]");
    if (!Array.isArray(v)) return [];
    return v
      .filter((s) => s && typeof s.key === "string" && typeof s.name === "string" && Number.isFinite(s.lat) && Number.isFinite(s.lng))
      .slice(0, SAVED_MAX)
      .map((s) => ({ key: s.key, name: s.name, lat: s.lat, lng: s.lng, at: Number(s.at) || 0 }));
  } catch {
    return [];
  }
}
