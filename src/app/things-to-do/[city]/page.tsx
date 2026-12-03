import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { fmtNum } from "@/lib/i18n";
import { breadcrumbLd, faqLd, ldJson, metaDescription, pageAlternates } from "@/lib/seo";
import { SITE } from "@/lib/site";
import { cityByKey } from "@/lib/travel";
import { ACT_KINDS, activitiesIn } from "@/lib/travel/activities";
import { bookableCity, experienceSite, experienceUrl, matchExperience, type Experience } from "@/lib/travel/experiences";
import { guideOf, GUIDE_KINDS } from "@/lib/travel/guide";
import { placeOf, priceRange, relatedCities, todoCities, todoGroups, todoLd, todoPath } from "@/lib/thingsToDo";
import { getT } from "@/server/i18n";
import { experiencesIn } from "@/server/travel";
import "../../landing.css";
import "../../features/features.css";
import "../things-to-do.css";

// One city's outings for search engines and people planning a trip (lib/thingsToDo.ts): by kind, with a price a
// person and how long each takes, today's price and a booking link where a site sells it (Jabama Events, kish-takhfif),
// the guide's highlights, and «Plan the trip» into the app.
export const dynamicParams = false;
export const generateStaticParams = () => todoCities().map((c) => ({ city: c.key }));

type Props = { params: Promise<{ city: string }> };
/** Bookable experiences, never holding the page up: whatever the cache has within 2.5 s, else none. */
const BOOKABLE_WAIT_MS = 2500;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const key = (await params).city;
  const c = cityByKey(key);
  const { t, locale } = await getT();
  if (!c || !activitiesIn(key).length) return { title: t("Page not found"), robots: { index: false } };
  const name = locale === "fa" ? c.fa : c.en;
  const acts = activitiesIn(key);
  const title = t("Things to do in {city}: {n} ideas with prices", { city: name, n: acts.length });
  const description = metaDescription(t("{list} and more in {city} — what each costs a person, how long it takes, and where to book.", { list: acts.slice(0, 4).map((a) => t(a.title)).join(locale === "fa" ? "، " : ", "), city: name }));
  const og = { url: `/og-card?lang=${locale}`, width: 1200, height: 630, alt: title };
  return {
    title,
    description,
    alternates: pageAlternates(todoPath(key), locale),
    openGraph: { type: "article", title, description, url: todoPath(key), images: [og] },
    twitter: { card: "summary_large_image", title, description, images: [og.url] },
  };
}

export default async function CityTodo({ params }: Props) {
  const key = (await params).city;
  const c = cityByKey(key);
  if (!c || !activitiesIn(key).length) notFound();
  const { t, locale } = await getT();
  const B = SITE.url;
  const name = locale === "fa" ? c.fa : c.en;
  const toman = (n: number) => t("{n} toman", { n: fmtNum(n, locale) });
  const bookable: Experience[] = bookableCity(key)
    ? await Promise.race([experiencesIn(key).then((r) => r.experiences).catch(() => []), new Promise<Experience[]>((r) => setTimeout(() => r([]), BOOKABLE_WAIT_MS))])
    : [];
  const groups = todoGroups(key);
  const range = priceRange(key);
  const highlights = (guideOf(key)?.places ?? []).filter((p) => !p.osm && p.kind !== "go" && p.kind !== "health" && p.kind !== "help").slice(0, 12);
  const faq: [string, string][] = [
    [t("What is there to do in {city}?", { city: name }), t("{list}. {n} ideas in all, from free ones to day trips.", { list: activitiesIn(key).slice(0, 6).map((a) => t(a.title)).join(locale === "fa" ? "، " : ", "), n: activitiesIn(key).length })],
    ...(range.max
      ? [[t("How much do outings cost in {city}?", { city: name }), t("From about {min} to {max} a person; {free} of them are free. Prices are a guide — the planner shows today's price where a site sells it.", { min: toman(range.min), max: toman(range.max), free: range.free })] as [string, string]]
      : []),
    [t("How do I plan a trip to {city}?", { city: name }), t("Open the trip planner: tickets from your city, places to stay, these outings with their prices, and the whole bill for everyone going.")],
  ];
  const ld = [todoLd(B, key, locale, t), breadcrumbLd(B, [[SITE.name, `/?lang=${locale}`], [t("Things to do"), `/things-to-do?lang=${locale}`], [name, `${todoPath(key)}?lang=${locale}`]]), faqLd(faq)];
  return (
    <main className="page lp feat todo">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />
      <SiteHeader />
      <div className="wrap">
        <nav className="feat-crumbs" aria-label={t("Breadcrumb")}>
          <Link href="/">{SITE.name}</Link> <span aria-hidden>›</span> <Link href="/things-to-do">{t("Things to do")}</Link>
        </nav>
        <section className="feat-hero">
          <h1>{t("Things to do in {city}", { city: name })}</h1>
          <p className="lp-lead">
            {range.max
              ? t("{n} ideas, from free to about {max} a person — with today's price where a site sells it.", { n: activitiesIn(key).length, max: toman(range.max) })
              : t("{n} ideas, all free.", { n: activitiesIn(key).length })}
          </p>
          <div className="lp-cta">
            <Link href={`/play?travel=${key}`} className="lp-btn primary">{t("Plan a trip to {city}", { city: name })}</Link>
          </div>
        </section>

        {groups.map((g) => (
          <section className="lp-section" key={g.kind} aria-labelledby={`k-${g.kind}`}>
            <h2 className="lp-h2" id={`k-${g.kind}`}>{ACT_KINDS[g.kind].emoji} {t(ACT_KINDS[g.kind].label)}</h2>
            <ul className="todo-list">
              {g.acts.map((a) => {
                const live = bookable.length ? matchExperience(a, bookable, c.fa) : null;
                const place = placeOf(a);
                const price = live?.price || a.price;
                return (
                  <li key={a.id} className="todo-item">
                    <span className="todo-emoji" aria-hidden>{a.emoji}</span>
                    <div className="grow">
                      <h3>{t(a.title)}</h3>
                      <p className="todo-meta">
                        {price ? (live ? t("{price} a person", { price: toman(price) }) : t("about {price} a person", { price: toman(price) })) : t("Free")}
                        {" · "}
                        {t("{n} h", { n: fmtNum(a.hours, locale) })}
                        {place ? <> · <span>📍 {locale === "fa" ? place.fa : place.en}</span></> : null}
                      </p>
                    </div>
                    {live && (
                      <a className="lp-btn ghost todo-book" href={experienceUrl(live)} target="_blank" rel="noopener nofollow">
                        {t("Book on {site}", { site: t(experienceSite(live)) })}
                      </a>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {highlights.length > 0 && (
          <section className="lp-section">
            <h2 className="lp-h2">{t("On the map in {city}", { city: name })}</h2>
            <ul className="feat-more">
              {highlights.map((p) => (
                <li key={p.id}>
                  <a href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=17/${p.lat}/${p.lng}`} target="_blank" rel="noopener nofollow">
                    {GUIDE_KINDS[p.kind].emoji} {locale === "fa" ? p.fa : p.en}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="lp-section lp-faq">
          <h2 className="lp-h2">{t("FAQ")}</h2>
          {faq.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </section>

        <section className="lp-section">
          <h2 className="lp-h2">{t("Things to do in other cities")}</h2>
          <ul className="feat-more">
            {relatedCities(key).map((k) => (
              <li key={k}>
                <Link href={todoPath(k)}>{locale === "fa" ? cityByKey(k)!.fa : cityByKey(k)!.en}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
