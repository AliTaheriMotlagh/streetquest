"use client";
// The 3D view's «Outings» tab: every city's real outings that play as 3D games (lib/outings3d.ts) — the city you're
// in first, any other city one tap away (you can parasail off Kish from Tehran) — each with what the real one costs
// and how long it takes, your best here, and a link to book the real thing. Under them, the city's sights to visit
// in 3D (the travel guide's places): the 3D city opens there.
import { useMemo, useState } from "react";
import { dot, fmtNum, getLocale, msg, t } from "@/lib/i18n";
import { bestKey, playableIn, playCities, type OutingGame, type Playable } from "@/lib/outings3d";
import { cityByKey } from "@/lib/travel";
import { activityUrl } from "@/lib/travel/activities";
import { GUIDE_KINDS, guideOf, type GuidePlace } from "@/lib/travel/guide";

export const GAME_LABEL: Record<OutingGame, string> = {
  parasail: msg("Fly through the rings"),
  dive: msg("Dive for pearls"),
  ride: msg("Race the buoys"),
  cable: msg("Photos from the cabin"),
  slope: msg("Brake for the bends"),
  dunes: msg("Find every flag"),
};

export function readBest(id: string): number | null {
  try {
    const v = Number(localStorage.getItem(bestKey(id)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function OutingPicker({ here, onPlay, onVisit, onMall }: { here: string | null; onPlay: (p: Playable) => void; onVisit: (p: GuidePlace) => void; /** Walk round a mall with the real stores round here. */ onMall?: () => void }) {
  const cities = useMemo(() => playCities(here), [here]);
  const [city, setCity] = useState(() => (here && playableIn(here).length ? here : (cities[0]?.city ?? "kish")));
  const fa = getLocale() === "fa";
  const name = (k: string) => {
    const c = cityByKey(k);
    return c ? (fa ? c.fa : c.en) : k;
  };
  const list = playableIn(city);
  const places = useMemo(() => (guideOf(city)?.places ?? []).filter((p) => p.kind !== "fun" || !p.act).slice(0, 14), [city]);
  return (
    <div className="drive-tab outings">
      {onMall && (
        <button type="button" className="drive-job sky-start" onClick={onMall}>
          <span className="ic" aria-hidden>🛍️</span>
          <span className="grow">
            <b>{t("Walk round a mall")}</b>
            <span className="small muted">{t("Two floors of shops — the real ones near you lit up to walk into — and a Haft-sin hunt")}</span>
          </span>
        </button>
      )}
      <div className="out-cities" role="tablist" aria-label={t("Cities")}>
        {cities.map((c) => (
          <button key={c.city} type="button" role="tab" aria-selected={c.city === city} className={c.city === city ? "on" : ""} onClick={() => setCity(c.city)}>
            {c.city === here && <span aria-hidden>📍</span>}
            {name(c.city)}
            <span className="n">{fmtNum(c.n)}</span>
          </button>
        ))}
      </div>
      <p className="small muted out-lead">{city === here ? t("The outings here, as 3D games") : t("{city}'s outings — play them from anywhere", { city: name(city) })}</p>
      <div className="out-list">
        {list.map((p) => {
          const best = readBest(p.id);
          return (
            <div key={p.id} className="out-card">
              <span className="out-ic" aria-hidden>{p.act.emoji}</span>
              <div className="grow">
                <b>{t(p.act.title)}</b>
                <span className="small muted">{t(GAME_LABEL[p.game])}</span>
                <span className="small muted">
                  {p.act.price ? t("Real one: about {price} a person", { price: t("{n} toman", { n: fmtNum(p.act.price) }) }) : t("The real one is free")}
                  {dot()}
                  {t("{n} h", { n: fmtNum(p.act.hours) })}
                </span>
                {best != null && <span className="small out-best">🏆 {t("Your best: {n}", { n: fmtNum(best) })}</span>}
              </div>
              <div className="out-go">
                <button type="button" className="btn primary small" onClick={() => onPlay(p)}>▶ {t("Play")}</button>
                <a className="link-btn small" href={activityUrl(p.act)} target="_blank" rel="noopener noreferrer">{t("Book the real one ↗")}</a>
              </div>
            </div>
          );
        })}
      </div>
      {places.length > 0 && (
        <>
          <h3 className="out-h">{t("Visit {city} in 3D", { city: name(city) })}</h3>
          {places.map((pl) => (
            <button key={pl.id} type="button" className="drive-job" onClick={() => onVisit(pl)}>
              <span className="ic" aria-hidden>{GUIDE_KINDS[pl.kind]?.emoji ?? "📍"}</span>
              <span className="grow">
                <b>{fa ? pl.fa : pl.en}</b>
                <span className="small muted">{GUIDE_KINDS[pl.kind] ? t(GUIDE_KINDS[pl.kind].label) : ""}</span>
              </span>
              <span className="small out-3d">{t("Go there")} ›</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}
