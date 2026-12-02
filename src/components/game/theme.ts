"use client";
// The saved theme on this device (lib/theme.ts): read it, and switch it at once (no reload).
import { parseTheme, THEME_COLOR, THEME_KEY, type Theme } from "@/lib/theme";

export function readTheme(): Theme {
  try {
    return parseTheme(localStorage.getItem(THEME_KEY));
  } catch {
    return "auto";
  }
}

export function applyTheme(th: Theme) {
  try {
    if (th === "auto") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, th);
  } catch {}
  const root = document.documentElement;
  if (th === "auto") delete root.dataset.theme;
  else root.dataset.theme = th;
  // The browser bar follows: a pinned theme overrides the media-matched <meta>s.
  const dark = th === "dark" || (th === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  for (const m of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) m.content = dark ? THEME_COLOR.dark : THEME_COLOR.light;
}
