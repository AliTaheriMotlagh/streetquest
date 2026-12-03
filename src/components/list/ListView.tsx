"use client";
// Search — the app's home (lib/appView.ts "list"). One question, one box: "What are you looking for?",
// eight category tiles under it (lib/findHome.ts) and the places nearest to you. Typing and pressing
// Enter, or a tile, opens that section as a full page — the same screens the map opens as sheets
// (game/pageMode.tsx: the store list, product prices, the trip planner, hotels). On a wide screen a
// section's filters sit in the sidebar beside its results. Styles: app/list.css (.fh-*, .lv-*).
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fmtNum, t } from "@/lib/i18n";
import type { LatLng } from "@/lib/geo";
import { findCat, findCats, sectionTitle, type FindCat } from "@/lib/findHome";
import { LIST_TAB_KEY, parseListTab, type ListTab } from "@/lib/listTabs";
import { dropPiles } from "@/lib/mapPiles";
import { filterListings, hayOf, type Listing, type ListingRef } from "@/lib/stores/listing";
import type { StoreType } from "@/lib/stores/directory";
import { PageMode } from "../game/pageMode";
import { pushBack } from "../game/backStack";
import { StoreRow } from "../game/StoreBrowser";
import { Icon } from "../drive/icons";

/** Window event: the Search tab was tapped while Search was already showing. */
export const FIND_HOME = "sq:find-home";

/** What a section is opened with: the words typed on the home, a tile's kinds of store, deals only. */
export type SectionOpts = { q?: string; types?: StoreType[]; deals?: boolean; title: string; onClose: () => void; swap: (tab: ListTab) => void };
export type ListSections = Record<ListTab, (o: SectionOpts) => ReactNode>;

type Open = { tab: ListTab; cat: string | null; q?: string; types?: StoreType[]; deals?: boolean; n: number };
const NEAR_N = 6;

export function ListView({ sections, place, listings, at, loading, hasMetro, onPick, onOther, onMap }: {
  /** Each section's page, drawn only while it's open. */
  sections: ListSections;
  /** Where the lists are round (the neighbourhood's name, when known). */
  place?: string | null;
  /** Every store around (the "Near you" list is its closest few). */
  listings: Listing[];
  at: LatLng | null;
  loading?: boolean;
  hasMetro?: boolean;
  onPick: (ref: ListingRef) => void;
  /** A tile that opens another part of the app (the people's ads, the metro). */
  onOther: (what: "metro") => void;
  onMap: () => void;
}) {
  const [open, setOpen] = useState<Open | null>(null);
  const [q, setQ] = useState("");
  const seq = useRef(0);
  // A link can open a section: ?q=pizza (a search from the landing page or Google), ?cat=food (a tile), ?tab=hotels.
  useEffect(() => {
    try {
      const sp = new URLSearchParams(location.search);
      const words = sp.get("q")?.trim();
      const c = findCat(sp.get("cat"));
      if (words) setOpen({ tab: "stores", cat: null, q: words.slice(0, 80), n: ++seq.current });
      else if (c) "open" in c.go ? onOther(c.go.open) : setOpen({ cat: c.key, ...c.go, n: ++seq.current });
      else if (sp.get("tab")) setOpen({ tab: parseListTab(sp.get("tab")), cat: null, n: ++seq.current });
    } catch {}
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A results page is a step: the phone's Back (and Escape) returns to the Search home instead of leaving the app.
  const isOpen = !!open;
  useEffect(() => (isOpen ? pushBack(() => setOpen(null)) : undefined), [isOpen]);
  // Tapping Search in the bottom bar again: back to the Search home, as in every app with tabs.
  useEffect(() => {
    const home = () => setOpen(null);
    addEventListener(FIND_HOME, home);
    return () => removeEventListener(FIND_HOME, home);
  }, []);
  const go = (o: Omit<Open, "n">) => {
    setOpen({ ...o, n: ++seq.current });
    try {
      localStorage.setItem(LIST_TAB_KEY, o.tab);
    } catch {}
  };
  const pick = (c: FindCat) => ("open" in c.go ? onOther(c.go.open) : go({ cat: c.key, ...c.go }));
  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const words = q.trim();
    if (words) go({ tab: "stores", cat: null, q: words });
  };
  const cats = useMemo(() => findCats(!!hasMetro), [hasMetro]);
  const near = useMemo(() => {
    if (!listings.length) return [];
    const m = new Map<string, string>();
    const hay = (l: Listing) => m.get(l.key) ?? (m.set(l.key, hayOf(l, t)), m.get(l.key)!);
    // A source's pile on one guessed point (lib/mapPiles.ts) isn't "near you": its distance is made up.
    return filterListings(dropPiles(listings), { sort: "near" }, at, hay).rows.slice(0, NEAR_N);
  }, [listings, at]);

  const [dock, setDock] = useState<HTMLElement | null>(null);
  if (open) {
    const title = open.q ? `«${open.q}»` : t(sectionTitle(open.tab, open.cat));
    const close = () => setOpen(null);
    return (
      <div className="lv" data-tab={open.tab}>
        <header className="lv-top lv-sub">
          <button type="button" className="lv-back" onClick={close} aria-label={t("Back")}>
            <Icon name="back" size={22} />
          </button>
          <h1 className="lv-title" dir="auto">{title}</h1>
        </header>
        <div className="lv-body">
          <aside className="lv-side" ref={setDock} aria-label={t("Filters")} />
          <main className="lv-main">
            <PageMode dock={dock}>
              <div key={open.n} className="lv-page">
                {sections[open.tab]({ q: open.q, types: open.types, deals: open.deals, title, onClose: close, swap: (tab) => go({ tab, cat: null, q: open.q }) })}
              </div>
            </PageMode>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="lv fh">
      <main className="fh-main">
        <header className="fh-top">
          <span className="fh-where">
            <Icon name="pin" size={16} />
            <span dir="auto">{place || t("Near you")}</span>
          </span>
          <h1 className="fh-q">{t("What are you looking for?")}</h1>
          <form role="search" className="fh-search" onSubmit={search}>
            <Icon name="search" size={20} />
            <label htmlFor="fh-q" className="sr-only">{t("Search")}</label>
            <input id="fh-q" type="search" enterKeyHint="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Food, a product, an ad, a store, a phone number…")} autoComplete="off" />
            {q.trim() && <button type="submit" className="fh-go">{t("Search")}</button>}
          </form>
        </header>

        <nav className="fh-cats" aria-label={t("Categories")}>
          {cats.map((c) => (
            <button key={c.key} type="button" className="fh-cat" onClick={() => pick(c)}>
              <span className="fh-cat-ic"><Icon name={c.icon} size={26} /></span>
              <span>{t(c.label)}</span>
            </button>
          ))}
        </nav>

        <section className="fh-near" aria-labelledby="fh-near-h">
          <div className="fh-h">
            <h2 id="fh-near-h">{t("Near you")}</h2>
            <button type="button" className="link-btn" onClick={onMap}>{t("See on the map")}</button>
          </div>
          {near.length ? (
            <ul className="fx-list">
              {near.map(({ l, m }) => (
                <li key={l.key}>
                  <StoreRow l={l} m={at ? m : null} onPick={() => onPick(l.ref)} />
                </li>
              ))}
            </ul>
          ) : loading || !at ? (
            <div className="fx-list" aria-hidden>{[0, 1, 2].map((i) => <div key={i} className="fx-skel" />)}</div>
          ) : (
            <p className="fx-empty">{t("Nothing listed right here yet — try the map or another area.")}</p>
          )}
          {listings.length > NEAR_N && (
            <button type="button" className="btn ghost block fh-all" onClick={() => go({ tab: "stores", cat: null })}>
              {t("All {n} places around", { n: fmtNum(listings.length) })}
            </button>
          )}
        </section>
      </main>
    </div>
  );
}
