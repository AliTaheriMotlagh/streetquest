import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { preload } from "react-dom";
import { Analytics } from "@/components/Analytics";
import { DialogHost } from "@/components/Dialogs";
import { I18nProvider } from "@/components/I18nProvider";
import { ClientLog } from "@/components/ClientLog";
import { Pwa } from "@/components/Pwa";
import { dirOf, LOCALE_META, dot } from "@/lib/i18n";
import { SITE, siteText } from "@/lib/site";
import { ALT_NAMES, siteVerification } from "@/lib/seo";
import { THEME_BOOT, THEME_COLOR } from "@/lib/theme";
import { getT, pageLocale } from "@/server/i18n";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./world.css";
import "./arena.css";
import "./theme.css";
import "./social.css";
import "./controls.css";
import "./storefront.css";
import "./hud.css";
import "./directory.css";
import "./filters.css";
import "./travel.css";
import "./list.css";
import "./gallery.css";
import "./drive-talk.css";
import "./map-pins.css";
import "./loading.css";
import "./simple.css";
import "./compact.css";

// Self-hosted at build time: no render-blocking request to Google, no layout shift.
const inter = Inter({ subsets: ["latin", "latin-ext"], weight: ["400", "600", "800"], display: "swap", variable: "--font-inter" });
// One family for everything (the old game's rounded display and engraved title faces are gone: fewer bytes, calmer
// pages); app/simple.css points --display and --title at it.

/** Persian UI font (public/fonts, @font-face in globals.css). Only Persian pages fetch it. */
const VAZIRMATN = ["/fonts/Vazirmatn-UI-FD-Regular.woff2", "/fonts/Vazirmatn-UI-FD-Black.woff2"];

export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  const s = siteText(t);
  // The preview picture follows the page's language (crawlers don't send the cookie; ?lang= does).
  const ogCard = { url: `/og-card?lang=${locale}`, width: 1200, height: 630, alt: `${SITE.name} — ${s.tagline}` };
  return {
    metadataBase: new URL(SITE.url),
    // Persian titles carry the brand in Persian letters too: «استریت کوئست» is what Persian speakers type.
    title: locale === "fa" ? { default: `${ALT_NAMES[0]} (${SITE.name}) — ${s.tagline}`, template: `%s${dot(locale)}${ALT_NAMES[0]}` } : { default: `${SITE.name} — ${s.tagline}`, template: `%s${dot(locale)}${SITE.name}` },
    description: s.description,
    keywords: s.keywords,
    applicationName: SITE.name,
    openGraph: { type: "website", siteName: SITE.name, title: `${SITE.name} — ${s.tagline}`, description: s.description, url: SITE.url, locale: LOCALE_META[locale].og, images: [ogCard] },
    twitter: { card: "summary_large_image", title: SITE.name, description: s.description, images: [ogCard.url] },
    appleWebApp: { capable: true, statusBarStyle: "default", title: SITE.name },
    icons: { icon: [{ url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }], apple: "/icons/apple-touch-icon.png" },
    manifest: "/manifest.webmanifest",
    robots: { index: true, follow: true },
    formatDetection: { telephone: false },
    verification: siteVerification(process.env),
  };
}

export const viewport: Viewport = {
  // Light by default, dark with the phone (lib/theme.ts); a pinned theme rewrites these (components/game/theme.ts).
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await pageLocale();
  if (locale === "fa") for (const href of VAZIRMATN) preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return (
    <html lang={locale} dir={dirOf(locale)} className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Before the first paint: a theme pinned in Me → Settings (no flash of the other one). */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>
        <I18nProvider locale={locale}>
          {children}
          <DialogHost />
          <Pwa />
        </I18nProvider>
        <Analytics />
        <ClientLog />
      </body>
    </html>
  );
}
