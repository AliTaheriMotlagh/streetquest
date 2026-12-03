// Numbers for the map's touch gestures (components/game/mapGestures.ts). Pure.

/** How far a finger slides for one zoom level in a one-finger zoom (px). */
export const PX_PER_ZOOM = 110;

/**
 * The zoom during a one-finger zoom (double-tap and slide): sliding down zooms in, up zooms out, as in
 * the phone map apps; continuous (no steps) and held inside the map's limits.
 */
export function oneFingerZoom(startZoom: number, dy: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, startZoom + dy / PX_PER_ZOOM));
}

/**
 * The map's feel (Leaflet options): any zoom in between levels (a pinch ends where the fingers let go,
 * no snap back to a whole level), a trackpad / wheel that zooms smoothly, and a long, soft glide after a
 * flick like a native scroll view. Tiles keep loading while the map moves instead of only once it
 * stops (Leaflet's phone default), so a long pan never shows blank squares; a lite phone keeps fewer
 * tiles round the screen.
 */
export const MAP_FEEL = {
  zoomSnap: 0,
  zoomDelta: 1,
  wheelPxPerZoomLevel: 90,
  wheelDebounceTime: 20,
  inertia: true,
  inertiaDeceleration: 1700,
  inertiaMaxSpeed: 4000,
  easeLinearity: 0.22,
  bounceAtZoomLimits: true,
} as const;

export const tileFeel = (lite: boolean) => ({ updateWhenIdle: false, updateWhenZooming: false, updateInterval: lite ? 200 : 100, keepBuffer: lite ? 2 : 4 });
