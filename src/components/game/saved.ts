"use client";
// Saved places on this device (lib/saved.ts holds the rules): every card's Save button and the
// list in Me stay in step through one event.
import { useCallback, useEffect, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { parseSaved, SAVED_KEY, toggleSaved, type SavedPlace } from "@/lib/saved";

const CHANGED = "sq-saved";
const read = (): SavedPlace[] => {
  try {
    return parseSaved(localStorage.getItem(SAVED_KEY));
  } catch {
    return [];
  }
};

export function useSaved() {
  const [list, setList] = useState<SavedPlace[]>([]);
  useEffect(() => {
    const load = () => setList(read());
    load();
    window.addEventListener(CHANGED, load);
    window.addEventListener("storage", load);
    return () => (window.removeEventListener(CHANGED, load), window.removeEventListener("storage", load));
  }, []);
  const toggle = useCallback((place: { name: string } & LatLng) => {
    const next = toggleSaved(read(), place);
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
    } catch {}
    window.dispatchEvent(new Event(CHANGED));
    return next;
  }, []);
  return { list, toggle };
}
