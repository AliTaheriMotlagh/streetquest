"use client";
// Admin → Reviews: players' store reviews, reported ones first (three reports hide one until you decide). Show it
// again (clears its reports), hide it, or delete it. Rules: lib/reviews.ts · server: server/reviews.ts.
import { useCallback, useEffect, useState } from "react";
import { askConfirm } from "@/components/Dialogs";
import { Button } from "@/components/Button";
import { REPORT_LABEL, starText, type ReviewReport } from "@/lib/reviews";
import { fmtNum, t } from "@/lib/i18n";

type Row = { id: string; key: string; placeName: string; stars: number; body: string; reply: string; reports: number; hidden: boolean; createdAt: number; user: string; reasons: string[] };

const call = async <T,>(path: string, body?: unknown): Promise<T> => {
  const r = await fetch(path, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "?");
  return j as T;
};

export default function AdminReviews({ onError }: { onError: (m: string) => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [q, setQ] = useState("");
  const load = useCallback((query: string) => call<{ reviews: Row[] }>(`/api/admin/reviews?q=${encodeURIComponent(query)}`).then((r) => setRows(r.reviews)).catch((e: Error) => onError(e.message)), [onError]);
  useEffect(() => {
    const id = setTimeout(() => void load(q), q ? 300 : 0);
    return () => clearTimeout(id);
  }, [q, load]);
  const act = async (r: Row, action: "hide" | "unhide" | "delete") => {
    if (action === "delete" && !(await askConfirm(t("Delete this review?"), { danger: true }))) return;
    try {
      await call("/api/admin/reviews", { action, id: r.id });
      await load(q);
    } catch (e) {
      onError((e as Error).message);
    }
  };
  return (
    <div className="card">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Search by place or words")} aria-label={t("Search by place or words")} style={{ width: "100%", marginBottom: 10 }} />
      {!rows ? (
        <p className="muted">{t("Loading…")}</p>
      ) : !rows.length ? (
        <p className="muted small">{t("No reviews yet")}</p>
      ) : (
        rows.map((r) => (
          <div key={r.id} className="row wrap" style={{ padding: "8px 0", borderTop: "1px solid var(--line)", opacity: r.hidden ? 0.55 : 1 }}>
            <div className="grow">
              <b dir="auto">{r.placeName || r.key}</b> <span style={{ color: "#f5a623" }}>{starText(r.stars)}</span>
              {r.hidden && <span className="tag">{t("hidden")}</span>}
              {r.reports > 0 && <span className="tag">⚑ {fmtNum(r.reports)} · {r.reasons.map((k) => (k in REPORT_LABEL ? t(REPORT_LABEL[k as ReviewReport]) : k)).join(", ")}</span>}
              <div className="small muted">{r.user} · {new Date(r.createdAt).toLocaleString()}</div>
              {r.body && <div className="small" dir="auto">“{r.body}”</div>}
              {r.reply && <div className="small muted" dir="auto">🏪 {r.reply}</div>}
            </div>
            <Button className="btn small ghost" onClick={() => act(r, r.hidden ? "unhide" : "hide")}>{r.hidden ? t("Show") : t("Hide")}</Button>
            <Button className="btn small red" onClick={() => act(r, "delete")}>{t("Delete")}</Button>
          </div>
        ))
      )}
      <p className="small muted">{t("Showing the latest {n}", { n: fmtNum(rows?.length ?? 0) })}</p>
    </div>
  );
}
