"use client";
// Search → «Ads»: every ad near you in one list (lib/adsNear.ts) — people's own ads posted here, Divar's
// latest by neighbourhood, Sheypoor's — with a search box and a chip per source. A person's ad opens their
// shop in the Market (call / chat from there); a site's ad opens its neighbourhood card, which has the ad.
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { fmtNum, t } from "@/lib/i18n";
import { formatDistance, type LatLng } from "@/lib/geo";
import { filterAds, mergeAds, type AdSource, type NearAd, type PeopleAd } from "@/lib/adsNear";
import type { DivarArea } from "@/lib/localData";
import type { AdArea } from "@/lib/stores/directory";
import { api, fmtTime } from "../game/client";
import { Chip, Meta, SearchField } from "../game/Filters";
import { Pic } from "../game/StoreInfo";
import { Sheet } from "../game/ui";

const SOURCES: { key: AdSource; label: string; color: string }[] = [
  { key: "people", label: "People here", color: "#2b6cff" },
  { key: "divar", label: "Divar", color: "#a62626" },
  { key: "sheypoor", label: "Sheypoor", color: "#7a3cff" },
];
const PAGE = 40;

export function AdsList({ at, title, initialQ, onClose, onShop, onArea, onPost }: {
  at: LatLng | null;
  title: string;
  initialQ?: string;
  onClose: () => void;
  /** A person's ad: their shop in the Market. */
  onShop: (shopId: string) => void;
  /** A site's ad: its neighbourhood's card. */
  onArea: (a: { type: "divar"; data: DivarArea } | { type: "ads"; data: AdArea }) => void;
  /** «Post an ad»: ＋ Post. */
  onPost: () => void;
}) {
  const [people, setPeople] = useState<PeopleAd[] | null>(null);
  const [divar, setDivar] = useState<DivarArea[] | null>(null);
  const [sheypoor, setSheypoor] = useState<AdArea[] | null>(null);
  const [q, setQ] = useState(initialQ ?? "");
  const [source, setSource] = useState<AdSource | "all">("all");
  const [shown, setShown] = useState(PAGE);
  const dq = useDeferredValue(q);
  const key = at ? `${at.lat.toFixed(3)},${at.lng.toFixed(3)}` : "";

  useEffect(() => {
    if (!at) return;
    const ll = `lat=${at.lat.toFixed(4)}&lng=${at.lng.toFixed(4)}`;
    let live = true;
    api<{ ads: PeopleAd[] }>(`/api/ads/near?${ll}`).then((r) => live && setPeople(r.ads), () => live && setPeople([]));
    api<{ areas: DivarArea[] }>(`/api/local?divar=1&${ll}`).then((r) => live && setDivar(r.areas), () => live && setDivar([]));
    api<{ ads: AdArea[] }>(`/api/stores?near=1&${ll}&sites=none&ads=1`).then((r) => live && setSheypoor(r.ads ?? []), () => live && setSheypoor([]));
    return () => void (live = false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const all = useMemo(() => mergeAds(people ?? [], divar ?? [], sheypoor ?? [], at, (n) => t("{n} toman", { n: fmtNum(n) }), (ms) => fmtTime(ms)), [people, divar, sheypoor, at]);
  const rows = useMemo(() => filterAds(all, dq, source), [all, dq, source]);
  useEffect(() => setShown(PAGE), [dq, source]);
  const loading = people == null || divar == null || sheypoor == null;
  const count = (s: AdSource) => all.filter((a) => a.source === s).length;

  const open = (a: NearAd) => {
    if (a.source === "people" && a.shopId) return onShop(a.shopId);
    const area = a.source === "divar" ? divar?.find((d) => `${d.city}-${d.id}` === a.areaId) : sheypoor?.find((s) => s.id === a.areaId);
    if (area) onArea(a.source === "divar" ? { type: "divar", data: area as DivarArea } : { type: "ads", data: area as AdArea });
    else if (a.url) window.open(a.url, "_blank", "noopener");
  };

  return (
    <Sheet title={title} onClose={onClose} tall>
      <div className="fx-stack">
        <div className="fx-sticky">
          <SearchField value={q} onChange={setQ} placeholder={t("Search ads: sofa, iPhone, Pride…")} />
          <div className="ads-chips" role="group" aria-label={t("Sites")}>
            <Chip label={t("All")} on={source === "all"} onClick={() => setSource("all")} />
            {SOURCES.map((s) => (
              <Chip key={s.key} label={t(s.label)} color={s.color} n={count(s.key)} on={source === s.key} onClick={() => setSource(source === s.key ? "all" : s.key)} />
            ))}
          </div>
          <p className={`fx-status${loading ? " busy" : ""}`} aria-live="polite">
            {t("{n} ads", { n: fmtNum(rows.length) })}
          </p>
        </div>
        {!at ? (
          <div className="empty">{t("Turn on location to see ads near you")}</div>
        ) : loading && !all.length ? (
          <div className="fx-list" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <div key={i} className="fx-skel" />)}</div>
        ) : !rows.length ? (
          <div className="empty">
            <p>{q ? t("No ads match «{q}» here", { q }) : t("No ads near you yet")}</p>
          </div>
        ) : (
          <div className="fx-list">
            {rows.slice(0, shown).map((a) => {
              const src = SOURCES.find((s) => s.key === a.source)!;
              return (
                <button key={a.id} type="button" className="fx-row ad-row" onClick={() => open(a)}>
                  {a.photo ? <Pic src={a.photo} className="fx-thumb" /> : <span className="fx-thumb ad-nopic" aria-hidden>📢</span>}
                  <span className="fx-body">
                    <span className="fx-title" dir="auto">{a.title}</span>
                    {a.price && <span className="ad-price" dir="auto">{a.price}</span>}
                    <Meta parts={[a.where, a.distanceM != null && formatDistance(a.distanceM), a.ago]} />
                    <span className="fx-tags">
                      <span className="ad-src" style={{ "--c": src.color } as React.CSSProperties}>{t(src.label)}</span>
                    </span>
                  </span>
                </button>
              );
            })}
            {rows.length > shown && (
              <button type="button" className="btn ghost block" onClick={() => setShown((n) => n + PAGE)}>
                {t("Show more")}
              </button>
            )}
          </div>
        )}
        <button type="button" className="btn cyan block ads-post" onClick={onPost}>
          {t("Post a free ad")}
        </button>
      </div>
    </Sheet>
  );
}
