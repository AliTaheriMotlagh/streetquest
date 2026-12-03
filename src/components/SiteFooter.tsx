// The public pages' footer: the name and what it's for, three short columns of links (crawlers follow them all), the
// safety line, who made it, and the languages. Its language links are plain <a href="?lang=…" hreflang> — the in-app
// language switch is a button, which crawlers can't follow, so without these the Persian and Turkish pages are never
// found. Styles: globals.css «site footer». Phones: the columns stack two by two and the bottom clears the home bar.
import Link from "next/link";
import { fmtNum, LOCALE_META, LOCALES } from "@/lib/i18n";
import { hreflang } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { getT } from "@/server/i18n";

export async function SiteFooter() {
  const { t, locale } = await getT();
  const cols: { title: string; links: { href: string; label: string }[] }[] = [
    { title: t("Find"), links: [
      { href: "/play", label: t("Open the app") },
      { href: "/play?view=list&cat=hotels", label: t("Places to stay") },
      { href: "/things-to-do", label: t("Things to do") },
      { href: "/events", label: t("Events") },
    ] },
    { title: t("Add yours"), links: [
      { href: "/play?post=1", label: t("Post a free ad") },
      { href: "/features/store-on-map", label: t("Put your store on the map") },
    ] },
    { title: t("About"), links: [
      { href: "/features", label: t("Features") },
      { href: "/developers", label: t("Developers") },
      { href: "/credits", label: t("Credits") },
    ] },
  ];
  return (
    <footer className="footer site-foot">
      <div className="wrap sf-top">
        <div className="sf-brand">
          <b className="sf-name">{t(SITE.name)}</b>
          <p>{t(SITE.tagline)}</p>
        </div>
        {cols.map((c) => (
          <nav className="sf-col" key={c.title} aria-label={c.title}>
            <h2>{c.title}</h2>
            {c.links.map((l) => <Link key={l.href} href={l.href}>{l.label}</Link>)}
          </nav>
        ))}
      </div>
      <p className="wrap sf-safe">🛡️ {t("Meet in public places, see what you buy before you pay, and never share a bank code.")}</p>
      <div className="wrap sf-bottom">
        <span>© {fmtNum(new Date().getFullYear(), locale).replace(/٬|,/g, "")} {t(SITE.name)}</span>
        <a className="sf-maker" href={SITE.maker.url} target="_blank" rel="noopener author">{t("Made by {name}", { name: t(SITE.maker.name) })} ↗</a>
        <nav className="footer-langs" aria-label={t("Language")}>
          {LOCALES.map((l) =>
            l === locale ? (
              <b key={l} lang={l} aria-current="true">{LOCALE_META[l].name}</b>
            ) : (
              <a key={l} href={`?lang=${l}`} hrefLang={hreflang(l)} lang={l}>
                {LOCALE_META[l].name}
              </a>
            ),
          )}
        </nav>
      </div>
    </footer>
  );
}
