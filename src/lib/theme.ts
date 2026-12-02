// Light, dark, or follow the phone (pure; tests/theme.test.ts). The app is light by default and goes dark
// with the phone's dark mode; Me → Settings → Theme can pin either. The choice sits on <html data-theme>
// (set before the first paint by the script in app/layout.tsx), and app/simple.css reads it.
import { msg } from "./i18n";

export type Theme = "auto" | "light" | "dark";
export const THEMES: { key: Theme; label: string }[] = [
  { key: "auto", label: msg("Auto") },
  { key: "light", label: msg("Light") },
  { key: "dark", label: msg("Dark") },
];
export const THEME_KEY = "sq_theme";
export const parseTheme = (v: string | null | undefined): Theme => (v === "light" || v === "dark" ? v : "auto");

/** The browser bar's colour for each look (manifest + <meta name="theme-color">). */
export const THEME_COLOR = { light: "#ffffff", dark: "#0f1218" } as const;

/**
 * The tiny script that runs before the page paints (no flash of the wrong theme): reads the saved choice and
 * sets data-theme. Inline in <head>, so it's a string; kept here so the key and values can't drift.
 */
export const THEME_BOOT = `try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)});if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
