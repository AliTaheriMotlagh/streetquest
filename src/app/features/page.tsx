import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/drive/icons";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { FEATURES } from "@/lib/features";
import { breadcrumbLd, ldJson, pageAlternates } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { getT } from "@/server/i18n";
import "../landing.css";
import "./features.css";

// Every part of the app on one page, each linking to its own page (lib/features.ts) — the hub crawlers start from.
export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  return {
    title: t("Everything you can do in StreetQuest"),
    description: t("Find stores, food and prices near you, post a free ad, put your store on the map, see your street in 3D, plan trips and ride the metro — free in your browser."),
    alternates: pageAlternates("/features", locale),
  };
}

export default async function Features() {
  const { t, locale } = await getT();
  const B = SITE.url;
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: t("Everything you can do in StreetQuest"),
      itemListElement: FEATURES.map((f, i) => ({ "@type": "ListItem", position: i + 1, name: t(f.title), url: `${B}/features/${f.slug}?lang=${locale}` })),
    },
    breadcrumbLd(B, [
      [SITE.name, `/?lang=${locale}`],
      [t("Features"), `/features?lang=${locale}`],
    ]),
  ];
  return (
    <main className="page lp feat">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <SiteHeader />
      <div className="wrap">
        <section className="feat-hero">
          <h1>{t("Everything you can do in StreetQuest")}</h1>
          <p className="lp-lead">{t("One app for everything near you: stores, food and prices, free ads, your own store page, your street in 3D, trips and the metro. Free in your browser.")}</p>
        </section>
        <section className="lp-section">
          <div className="lp-features">
            {FEATURES.map((f) => (
              <Link className="lp-feature feat-card" href={`/features/${f.slug}`} key={f.slug}>
                <span className="lp-feature-ic"><Icon name={f.icon} size={28} /></span>
                <div>
                  <h2 className="feat-h">{t(f.title)}</h2>
                  <p>{t(f.description)}</p>
                </div>
              </Link>
            ))}
          </div>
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
