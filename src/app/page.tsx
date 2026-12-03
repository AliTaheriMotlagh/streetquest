import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/drive/icons";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { VisitCount } from "@/components/VisitCount";
import { prisma } from "@/lib/db";
import { findCats } from "@/lib/findHome";
import type { IconName } from "@/lib/iconPaths";
import { ALT_NAMES, ldJson, pageAlternates } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { fmtNum, msg } from "@/lib/i18n";
import { getT } from "@/server/i18n";
import { visitTotals } from "@/server/visits";
import "./landing.css";

export const dynamic = "force-dynamic";
// No `alternates` here: Next.js resolves "/?lang=fa" to the bare origin, so the home page writes its canonical and
// hreflang links itself (below; React puts <link> into <head>).
export const metadata: Metadata = {};

// The home page: what StreetQuest is in one line, the three things you do with it, the case for shop owners, the
// categories (each a link straight into Search), how it works and the questions people ask. Every claim here is
// something the app really does (README.md); keep it that way.

/** The things you do (two rows of three on a computer). */
const PILLARS: [IconName, string, string, string, string][] = [
  ["search", msg("Find anything near you"), msg("Restaurants, supermarkets, doctors, pharmacies, repair shops — with phone numbers, hours, menus, prices and directions, gathered from Snappfood, Divar, Torob and more into one list."), "/play", msg("Start searching")],
  ["megaphone", msg("Post for free"), msg("Sell or rent anything with an ad, list your products with their prices, or put your whole store on the map. Buyers call, message, or order for pickup."), "/play?post=1", msg("Post an ad")],
  ["cube", msg("See it in 3D before you go"), msg("Your real streets in 3D: drive there, walk the block, step inside a store and look at its shelves and prices."), "/play?drive=1", msg("See your street")],
  ["plane", msg("Plan a whole trip"), msg("Flights, trains and buses from Alibaba, MrBilit and Respina24 side by side, hotels and stays, outings with their price a person — and the bill for everyone going."), "/play?travel=1", msg("Plan a trip")],
  ["star", msg("Read and write reviews"), msg("Stars and a few words on any restaurant, store or shop on the map. Owners answer, and reports keep it honest."), "/play?view=list", msg("Find a place")],
  ["people", msg("Meet new people"), msg("For 18 and over: make a card, like or pass; when you both like each other, chat or call. Never your exact place."), "/play?panel=meet", msg("Meet people")],
];

/** Where the live data comes from (each card in the app names its own). */
const SOURCES = [msg("Snappfood"), msg("Divar"), msg("Torob"), msg("Takhfifan"), msg("Basalam"), msg("Okala"), msg("Netbarg"), msg("Sheypoor"), msg("Alibaba"), msg("MrBilit"), msg("Respina24"), msg("Jabama"), msg("Jajiga"), msg("Cinematicket"), msg("OpenStreetMap")];

/** Why a shop owner puts their store here. */
const OWNER: [IconName, string][] = [
  ["store", msg("A free store page on the map, in search and in the 3D city")],
  ["tag", msg("Products with photos, prices and discounts")],
  ["bag", msg("Orders for pickup with a pickup code — paid to you at the counter")],
  ["wallet", msg("No fees, no commission: your own payment link if you like")],
  ["check", msg("A verified badge once you show the store is yours")],
  ["chat", msg("Customers call you or message you in the app")],
];

const FAQ = [
  [msg("Is StreetQuest free?"), msg("Yes. Searching, posting ads and having a store page are all free, in any phone's browser. You can add it to your home screen like an app — no app store needed.")],
  [msg("Where does the information come from?"), msg("From public store and delivery sites — Snappfood, Divar, Torob, Takhfifan, cinemas and others — and from people and shop owners who post here. Every card says where it comes from.")],
  [msg("How do I post an ad?"), msg("Tap ＋ Post, choose \"An ad\", add photos, a title and a price. It goes live after a quick automatic check, where you are on the map.")],
  [msg("How do I put my store on the map?"), msg("Tap ＋ Post → \"My store\", give it a name, phone and hours, and add your products. To get the verified badge, show that the store is yours.")],
  [msg("How do I pay for an order?"), msg("At the store when you pick it up — cash, card or the seller's own payment link. You get a pickup code to show. StreetQuest never holds your money.")],
  [msg("Does it work in my city?"), msg("Yes, anywhere in Iran — Tehran, Mashhad, Isfahan, Shiraz, Tabriz and smaller towns — and in Turkey. The 3D city works anywhere on Earth.")],
  [msg("Is my location shared?"), msg("No. Your location is used to find what's near you. Only friends you add can see where you are, and only while you have the app open.")],
];

const STEPS = [
  [msg("Open it"), msg("No download, no sign-up. Allow your location, or pick a city.")],
  [msg("Search or tap a category"), msg("Food, shops, prices, ads, deals, health, travel, the metro.")],
  [msg("Call, go, or order"), msg("Call them, get directions, see it in 3D, or order for pickup.")],
];

export default async function Home() {
  const { t, locale } = await getT();
  const [announcements, people, visits] = await Promise.all([
    prisma.announcement.findMany({ where: { active: true }, orderBy: { createdAt: "desc" }, take: 2 }).catch(() => []),
    prisma.user.count().catch(() => 0),
    visitTotals().catch(() => ({ total: 0, today: 0, unique: 0 })),
  ]);
  const cats = findCats(true);
  const catHref = (c: (typeof cats)[number]) => ("open" in c.go ? "/play?view=map" : `/play?view=list&cat=${c.key}`);

  const alt = pageAlternates("/", locale, SITE.url);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: SITE.name,
      alternateName: ALT_NAMES,
      url: SITE.url,
      description: t(SITE.description),
      inLanguage: locale,
      applicationCategory: "LifestyleApplication",
      applicationSubCategory: "Local search",
      operatingSystem: "Any (web browser)",
      offers: { "@type": "Offer", price: "0", priceCurrency: "IRR" },
    },
    // Who runs the site and its name in search results (sitelinks, the knowledge panel).
    { "@context": "https://schema.org", "@type": "Organization", name: SITE.name, alternateName: ALT_NAMES, url: SITE.url, logo: `${SITE.url}/icons/icon-512.png`, founder: { "@type": "Person", name: SITE.maker.name, url: SITE.maker.url } },
    // The sitelinks search box: a search on Google can land straight in Search (ListView reads ?q=).
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE.name,
      alternateName: ALT_NAMES,
      url: SITE.url,
      inLanguage: locale,
      description: t(SITE.tagline),
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITE.url}/play?view=list&q={search_term_string}` }, "query-input": "required name=search_term_string" },
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: t(q), acceptedAnswer: { "@type": "Answer", text: t(a) } })) },
  ];

  return (
    <main className="page lp">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(jsonLd) }} />
      <link rel="canonical" href={alt.canonical} />
      {Object.entries(alt.languages).map(([l, href]) => <link key={l} rel="alternate" hrefLang={l} href={href} />)}
      <SiteHeader />
      <div className="wrap">
        {announcements.map((a) => (
          <div className="announce" key={a.id}>
            <b dir="auto">{a.title}</b>
            <span className="grow muted" style={{ minWidth: 180 }} dir="auto">{a.body}</span>
            {a.ctaUrl && <a className="lp-btn ghost small" href={a.ctaUrl}>{a.ctaLabel ?? t("Go")}</a>}
          </div>
        ))}

        <section className="lp-hero">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow">{t("Free · in your browser · no sign-up")}</span>
            <h1>{t("Everything near you, in one search.")}</h1>
            <p className="lp-lead">{t("Food, stores, prices, ads and trips around you — with phone numbers, hours and directions. Post your own ad or put your store on the map, free. And see your street in 3D.")}</p>
            <form className="lp-search" action="/play" method="get" role="search">
              <input type="hidden" name="view" value="list" />
              <Icon name="search" size={20} />
              <label htmlFor="lp-q" className="sr-only">{t("Search")}</label>
              <input id="lp-q" name="q" type="search" placeholder={t("Pizza, a pharmacy, an iPhone, a flat…")} enterKeyHint="search" />
              <button type="submit" className="lp-btn primary">{t("Search")}</button>
            </form>
            <div className="lp-cta">
              <Link href="/play?post=1" className="lp-btn ghost">＋ {t("Post a free ad")}</Link>
              <Link href="/features/store-on-map" className="lp-btn ghost">{t("Put your store on the map")}</Link>
            </div>
          </div>

          {/* A drawn phone with the real home screen: light, fast, and exactly what opens. */}
          <div className="lp-device" aria-hidden>
            <div className="lp-phone">
              <div className="lp-screen">
                <span className="m-where"><Icon name="pin" size={12} /> {t("Near you")}</span>
                <b className="m-q">{t("What are you looking for?")}</b>
                <span className="m-search"><Icon name="search" size={14} /> {t("Food, a product, an ad, a store, a phone number…")}</span>
                <span className="m-cats">
                  {cats.map((c) => (
                    <span key={c.key} className="m-cat"><i><Icon name={c.icon} size={18} /></i>{t(c.label)}</span>
                  ))}
                </span>
                <b className="m-h">{t("Near you")}</b>
                {[["food", t("Restaurants & fast food"), t("{n} m", { n: 350 })], ["store", t("Supermarkets"), t("{n} m", { n: 600 })], ["medical", t("Pharmacies"), t("{n} m", { n: 900 })]].map(([ic, name, d]) => (
                  <span key={ic} className="m-row"><i><Icon name={ic as IconName} size={16} /></i><span>{name}<small>{d}</small></span></span>
                ))}
                <span className="m-nav">
                  {(["search", "map", "plus", "cube", "user"] as IconName[]).map((ic) => <i key={ic} className={ic === "plus" ? "post" : ic === "search" ? "on" : ""}><Icon name={ic} size={16} /></i>)}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section" aria-labelledby="lp-cats-h">
          <h2 className="lp-h2" id="lp-cats-h">{t("What are you looking for?")}</h2>
          <nav className="lp-cats">
            {cats.map((c) => (
              <Link key={c.key} href={catHref(c)} className="lp-cat">
                <span className="lp-cat-ic"><Icon name={c.icon} size={26} /></span>
                {t(c.label)}
              </Link>
            ))}
            <Link href="/play?view=list&cat=hotels" className="lp-cat">
              <span className="lp-cat-ic"><Icon name="bed" size={26} /></span>
              {t("Hotels")}
            </Link>
          </nav>
        </section>

        <section className="lp-pillars" aria-label={t("What you can do")}>
          {PILLARS.map(([ic, title, d, href, cta]) => (
            <article className="lp-pillar" key={title}>
              <span className="lp-pillar-ic"><Icon name={ic} size={28} /></span>
              <h2>{t(title)}</h2>
              <p>{t(d)}</p>
              <Link href={href} className="lp-more-link">{t(cta)} <span aria-hidden>{locale === "en" || locale === "tr" ? "→" : "←"}</span></Link>
            </article>
          ))}
        </section>

        <section className="lp-sources" aria-labelledby="lp-src-h">
          <h2 id="lp-src-h">{t("Live prices and places from")}</h2>
          <ul>{SOURCES.map((n) => <li key={n}>{t(n)}</li>)}</ul>
        </section>

        <section className="lp-section lp-owner" aria-labelledby="lp-owner-h">
          <div className="lp-owner-copy">
            <span className="lp-eyebrow">{t("For shop owners")}</span>
            <h2 className="lp-h2" id="lp-owner-h">{t("Bring the people nearby through your door.")}</h2>
            <p className="lp-lead">{t("Shops, restaurants, cafés, salons and repair shops: open your store page in a minute. People near you find you on the map, in search, and walking down your street in 3D.")}</p>
            <Link href="/play?post=1" className="lp-btn primary">{t("Put your store on the map — free")}</Link>
          </div>
          <ul className="lp-owner-list">
            {OWNER.map(([ic, text]) => (
              <li key={text}><span className="lp-tick"><Icon name={ic} size={20} /></span>{t(text)}</li>
            ))}
          </ul>
        </section>

        <section className="lp-section">
          <h2 className="lp-h2">{t("How it works")}</h2>
          <ol className="lp-steps">
            {STEPS.map(([title, d], i) => (
              <li className="lp-step" key={title}>
                <span className="lp-step-n">{fmtNum(i + 1, locale)}</span>
                <h3>{t(title)}</h3>
                <p>{t(d)}</p>
              </li>
            ))}
          </ol>
          <dl className="lp-stats">
            <div><dt>{t("People using it")}</dt><dd>{fmtNum(people, locale)}</dd></div>
            <VisitCount total={visits.total} today={visits.today} unique={visits.unique} />
            <div><dt>{t("Price")}</dt><dd>{t("Free")}</dd></div>
          </dl>
        </section>

        <section className="lp-section lp-faq">
          <h2 className="lp-h2">{t("Questions")}</h2>
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{t(q)}</summary>
              <p>{t(a)}</p>
            </details>
          ))}
          <p className="lp-more"><Link href="/features">{t("Everything StreetQuest does, in detail →")}</Link></p>
        </section>

        <section className="lp-final">
          <h2>{t("Everything near you, in one search.")}</h2>
          <p>{t("Free in your browser. No download, no sign-up.")}</p>
          <Link href="/play" className="lp-btn primary">{t("Start searching")}</Link>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
