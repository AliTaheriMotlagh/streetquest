import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { breadcrumbLd, ldJson, metaDescription, pageAlternates } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { cityByKey } from "@/lib/travel";
import { MOOD_KEYS, MOODS } from "@/lib/travel/activities";
import { todoCities, todoPath } from "@/lib/thingsToDo";
import { getT } from "@/server/i18n";
import "../landing.css";
import "../features/features.css";
import "./things-to-do.css";

// Every city with outings (lib/thingsToDo.ts), by mood — the hub the city pages hang from.
export async function generateMetadata(): Promise<Metadata> {
  const { t, locale } = await getT();
  const title = t("Things to do in Iran, city by city");
  const description = metaDescription(t("Diving and parasailing on Kish, Persepolis from Shiraz, Isfahan's bridges, Tehran's mountains — {n} cities, every outing with its price a person.", { n: todoCities().length }));
  return { title, description, alternates: pageAlternates("/things-to-do", locale), openGraph: { title, description, url: "/things-to-do" } };
}

export default async function TodoIndex() {
  const { t, locale } = await getT();
  const B = SITE.url;
  const cities = todoCities();
  const nameOf = (k: string) => (locale === "fa" ? cityByKey(k)!.fa : cityByKey(k)!.en);
  const inMood = new Set(MOOD_KEYS.flatMap((m) => MOODS[m].cities));
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: t("Things to do in Iran, city by city"),
      itemListElement: cities.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: t("Things to do in {city}", { city: nameOf(c.key) }), url: `${B}${todoPath(c.key)}?lang=${locale}` })),
    },
    breadcrumbLd(B, [[SITE.name, `/?lang=${locale}`], [t("Things to do"), `/things-to-do?lang=${locale}`]]),
  ];
  const card = (k: string, n: number) => (
    <li key={k}>
      <Link href={todoPath(k)}>
        {nameOf(k)} <small className="muted">{t("{n} ideas", { n })}</small>
      </Link>
    </li>
  );
  const count = new Map(cities.map((c) => [c.key, c.n]));
  return (
    <main className="page lp feat todo">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <SiteHeader />
      <div className="wrap">
        <section className="feat-hero">
          <h1>{t("Things to do in Iran, city by city")}</h1>
          <p className="lp-lead">{t("Every outing with its price a person and how long it takes — and the trip planner to book it all.")}</p>
        </section>
        {MOOD_KEYS.map((m) => {
          const list = MOODS[m].cities.filter((k) => count.has(k));
          if (!list.length) return null;
          return (
            <section className="lp-section" key={m}>
              <h2 className="lp-h2">{MOODS[m].emoji} {t(MOODS[m].label)}</h2>
              <ul className="feat-more">{list.map((k) => card(k, count.get(k)!))}</ul>
            </section>
          );
        })}
        {cities.some((c) => !inMood.has(c.key)) && (
          <section className="lp-section">
            <h2 className="lp-h2">{t("More cities")}</h2>
            <ul className="feat-more">{cities.filter((c) => !inMood.has(c.key)).map((c) => card(c.key, c.n))}</ul>
          </section>
        )}
        <section className="lp-final">
          <h2>{t("Plan the whole trip in one place.")}</h2>
          <p>{t("Tickets, stays, outings and the bill for everyone — free in your browser.")}</p>
          <Link href="/play" className="lp-btn primary">{t("Start planning")}</Link>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
