"use client";
// The touch gestures phone map apps have and Leaflet doesn't:
// - one-finger zoom: double-tap and slide (down zooms in, up zooms out), the map held under the finger;
//   a double tap that doesn't slide zooms in one level round the finger, as before;
// - two-finger tap: zoom out one level.
// The slide drives the map exactly as Leaflet's own pinch does (its private _move per frame, one
// animated settle at the end), so tiles only scale during the gesture and load once it ends.
// Mouse and pen are left to Leaflet (double click, wheel).
import L from "leaflet";
import { oneFingerZoom } from "@/lib/mapGesture";

type Priv = L.Map & {
  _stop(): void;
  _moveStart(zoomChanged: boolean, noMoveStart: boolean): L.Map;
  _move(center: L.LatLng, zoom: number, data?: object): L.Map;
  _animateZoom(center: L.LatLng, zoom: number, startAnim: boolean, noUpdate?: unknown): void;
  _resetView(center: L.LatLng, zoom: number): void;
  _limitZoom(z: number): number;
};

/** Two taps this close in time and place are a double tap. */
const TAP_MS = 320, TAP_SLOP = 32;
/** A finger that moved less than this is still a tap. */
const STILL_PX = 8;
/** Both fingers down and up within this, barely moving: a two-finger tap. */
const TWO_TAP_MS = 280;

/** Anything on the map that has its own tap: markers, shapes, controls, popups. */
const ownTap = (t: EventTarget | null) => t instanceof Element && !!t.closest(".leaflet-marker-icon, .leaflet-interactive, .leaflet-control, .leaflet-popup");

export function nativeGestures(map: L.Map): () => void {
  const m = map as Priv;
  const el = map.getContainer();
  let last = { t: -1e9, x: 0, y: 0 };
  /** The second touch of a double tap, until it lifts. */
  let held: { id: number; y0: number; z0: number; at: L.Point; anchor: L.LatLng; zoom: number; center: L.LatLng; moved: boolean; raf: number } | null = null;
  /** Fingers down for a possible two-finger tap. */
  const fingers = new Map<number, { x: number; y: number; t: number; moved: boolean }>();
  let twoAt = 0;
  /** The click / dblclick the browser sends after a double tap we handled: swallowed. */
  let swallowUntil = 0;

  const point = (e: PointerEvent) => {
    const r = el.getBoundingClientRect();
    return L.point(e.clientX - r.left, e.clientY - r.top);
  };
  const stop = (e: Event) => {
    e.stopPropagation();
    if (e.cancelable) e.preventDefault();
  };

  const down = (e: PointerEvent) => {
    if (e.pointerType !== "touch") return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false });
    if (fingers.size === 2) twoAt = e.timeStamp;
    if (fingers.size > 2) twoAt = 0;
    if (fingers.size !== 1 || ownTap(e.target)) return;
    const twice = e.timeStamp - last.t < TAP_MS && Math.hypot(e.clientX - last.x, e.clientY - last.y) < TAP_SLOP;
    if (!twice) return;
    // Ours from here: Leaflet never hears of this finger (no drag, no pinch, no double-click zoom).
    stop(e);
    m._stop();
    const at = point(e);
    held = { id: e.pointerId, y0: e.clientY, z0: map.getZoom(), at, anchor: map.containerPointToLatLng(at), zoom: map.getZoom(), center: map.getCenter(), moved: false, raf: 0 };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {}
  };

  const move = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    if (f && Math.hypot(e.clientX - f.x, e.clientY - f.y) > STILL_PX) f.moved = true;
    if (!held || e.pointerId !== held.id) return;
    stop(e);
    const dy = e.clientY - held.y0;
    if (!held.moved && Math.abs(dy) < STILL_PX) return;
    if (!held.moved) {
      held.moved = true;
      m._moveStart(true, false);
    }
    const h = held;
    h.zoom = oneFingerZoom(h.z0, dy, map.getMinZoom(), map.getMaxZoom());
    // The spot under the finger stays under the finger.
    h.center = map.unproject(map.project(h.anchor, h.zoom).subtract(h.at.subtract(map.getSize().divideBy(2))), h.zoom);
    cancelAnimationFrame(h.raf);
    h.raf = requestAnimationFrame(() => m._move(h.center, h.zoom, { pinch: true, round: false }));
  };

  const up = (e: PointerEvent) => {
    const f = fingers.get(e.pointerId);
    fingers.delete(e.pointerId);
    if (held && e.pointerId === held.id) {
      stop(e);
      const h = held;
      held = null;
      cancelAnimationFrame(h.raf);
      swallowUntil = e.timeStamp + 450;
      last.t = -1e9;
      if (!h.moved) map.setZoomAround(h.at, Math.min(map.getMaxZoom(), map.getZoom() + 1));
      else if (map.options.zoomAnimation) m._animateZoom(h.center, m._limitZoom(h.zoom), true, map.options.zoomSnap);
      else m._resetView(h.center, m._limitZoom(h.zoom));
      return;
    }
    if (e.pointerType !== "touch") return;
    // The last of two fingers that came and went together without moving: zoom out round their middle.
    if (twoAt && fingers.size === 1 && e.timeStamp - twoAt < TWO_TAP_MS && !f?.moved) {
      const other = [...fingers.values()][0];
      if (!other.moved && e.timeStamp - other.t < TWO_TAP_MS + 120) {
        const r = el.getBoundingClientRect();
        const mid = L.point((e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top);
        twoAt = 0;
        requestAnimationFrame(() => map.setZoomAround(mid, Math.max(map.getMinZoom(), map.getZoom() - 1)));
        return;
      }
    }
    if (fingers.size === 0) {
      twoAt = 0;
      // A plain one-finger tap: remembered for a double tap.
      if (f && !f.moved && e.timeStamp - f.t < 300) last = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      else last.t = -1e9;
    }
  };

  const cancel = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    if (held && e.pointerId === held.id) {
      cancelAnimationFrame(held.raf);
      if (held.moved) m._resetView(held.center, m._limitZoom(held.zoom));
      held = null;
    }
  };

  const swallow = (e: Event) => {
    if (e.timeStamp < swallowUntil) stop(e);
  };

  // Capture phase on the container: ahead of every Leaflet listener inside it.
  const opts = { capture: true, passive: false } as const;
  el.addEventListener("pointerdown", down, opts);
  el.addEventListener("pointermove", move, opts);
  el.addEventListener("pointerup", up, opts);
  el.addEventListener("pointercancel", cancel, opts);
  el.addEventListener("click", swallow, opts);
  el.addEventListener("dblclick", swallow, opts);
  return () => {
    el.removeEventListener("pointerdown", down, opts);
    el.removeEventListener("pointermove", move, opts);
    el.removeEventListener("pointerup", up, opts);
    el.removeEventListener("pointercancel", cancel, opts);
    el.removeEventListener("click", swallow, opts);
    el.removeEventListener("dblclick", swallow, opts);
  };
}
