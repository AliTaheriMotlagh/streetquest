"use client";
// Explore mode's bar: says you're only looking (picking things up still needs you there), a box to go to any city
// (the travel list: 400+ towns with their centre), quick jumps to the big ones, and the way back to your own spot.
// Theme colours (light and dark); styles globals.css «explore bar».
import { useMemo, useState } from "react";
import { getLocale, t } from "@/lib/i18n";
import { EXPLORE_PLACES } from "@/lib/explore";
import type { LatLng } from "@/lib/geo";
import { findCities } from "@/lib/travel";
import { Button } from "@/components/Button";

export function ExploreBar({ onJump, onExit, hasMe }: { onJump: (at: LatLng) => void; onExit: () => void; hasMe: boolean }) {
  const [q, setQ] = useState("");
  const fa = getLocale() === "fa";
  const hits = useMemo(() => (q.trim() ? findCities(q, 8).filter((c) => c.lat != null && c.lng != null) : []), [q]);
  const go = (at: LatLng) => {
    setQ("");
    onJump(at);
  };
  return (
    <div className="explore-bar" role="region" aria-label={t("Exploring the map")}>
      <div className="explore-head">
        <span className="explore-ic" aria-hidden>🧭</span>
        <span className="grow">
          <b>{t("Exploring the map")}</b>
          <small>{t("Stores, food, ads and players load wherever the map is.")}</small>
        </span>
        <Button className="btn small primary" onClick={onExit}>
          {hasMe ? `◎ ${t("Back to me")}` : t("Done")}
        </Button>
      </div>
      <form
        className="explore-find"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (hits[0]) go({ lat: hits[0].lat!, lng: hits[0].lng! });
        }}
      >
        <input type="search" value={q} onChange={(e) => setQ(e.target.value.slice(0, 40))} placeholder={t("Go to a city…")} aria-label={t("Go to a city…")} enterKeyHint="go" />
      </form>
      {q.trim() ? (
        hits.length ? (
          <ul className="explore-hits">
            {hits.map((c) => (
              <li key={c.key}>
                <button type="button" onClick={() => go({ lat: c.lat!, lng: c.lng! })}>
                  <b>{fa ? c.fa : c.en}</b>
                  <small>{c.province}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="explore-none">{t("No city by that name")}</p>
        )
      ) : (
        <div className="explore-chips" role="list">
          {EXPLORE_PLACES.map((p) => (
            <Button key={p.id} role="listitem" className="chip small" onClick={() => go(p)}>
              {t(p.name)}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}
