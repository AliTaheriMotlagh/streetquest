"use client";
// Reviews on a store card (rules lib/reviews.ts, server /api/reviews): the rating with a bar per star, your own review
// (stars you tap, a few words — edit or delete it any time), everyone's in the order you pick, "helpful", report, and
// the owner's answer (the owner gets a box to answer each one). Works on every place the card can show: the key is
// Siktir's (a Snappfood code, "torob:<id>", an OSM id, "shop:<id>", or the spot). Styles: simple.css «reviews».
import { useCallback, useEffect, useRef, useState } from "react";
import { fmtDate, fmtNum, t } from "@/lib/i18n";
import { distShare, REPORT_LABEL, REVIEW_LIMITS, REVIEW_REPORTS, REVIEW_SORTS, SORT_LABEL, STAR_WORD, type RatingSummary, type ReviewReport, type ReviewSort } from "@/lib/reviews";
import { api, type LatLng } from "./client";
import { useGame } from "./ui";

type Review = { id: string; name: string; avatar: string; stars: number; body: string; reply: string; replyAt: number | null; createdAt: number; edited: boolean; helpful: number; votedByMe: boolean; mine: boolean };
type State = { key: string; summary: RatingSummary; reviews: Review[]; more: boolean; mine: { id: string; stars: number; body: string; hidden: boolean } | null; canReply: boolean };

const qs = (placeKey: string | null, at: LatLng) => (placeKey ? `placeKey=${encodeURIComponent(placeKey)}&` : "") + `lat=${at.lat.toFixed(6)}&lng=${at.lng.toFixed(6)}`;

/** Five stars, filled to `value` (read-only). */
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const full = Math.round(value);
  return (
    <span className="rv-stars" style={{ fontSize: size }} aria-label={t("{n} of 5 stars", { n: fmtNum(Math.round(value * 10) / 10) })} role="img">
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= full ? "on" : ""} aria-hidden>★</i>)}
    </span>
  );
}

/** Tap a star (or use the arrow keys): a radio group, with the word for the choice beside it. */
function StarPick({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="rv-pick">
      <div role="radiogroup" aria-label={t("Your rating")} className="rv-pick-stars" onPointerLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={t("{n} of 5 stars", { n: fmtNum(i) })}
            tabIndex={value === i || (!value && i === 1) ? 0 : -1}
            className={i <= shown ? "on" : ""}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(i)}
            onClick={() => onChange(i)}
            onKeyDown={(e) => {
              const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
              if (!d) return;
              e.preventDefault();
              // In Persian the row runs right to left: the arrow that points to the next star.
              const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
              const n = Math.max(1, Math.min(5, (value || 0) + (rtl && (e.key === "ArrowRight" || e.key === "ArrowLeft") ? -d : d)));
              onChange(n);
              (e.currentTarget.parentElement?.children[n - 1] as HTMLElement | undefined)?.focus();
            }}
          >
            ★
          </button>
        ))}
      </div>
      <span className="rv-pick-word" aria-live="polite">{shown ? t(STAR_WORD[shown]) : t("Tap a star")}</span>
    </div>
  );
}

export function PlaceReviews({ placeKey, name, at }: { placeKey: string | null; name: string; at: LatLng }) {
  const { toast } = useGame();
  const [s, setS] = useState<State | null>(null);
  const [sort, setSort] = useState<ReviewSort>("helpful");
  const [page, setPage] = useState(0);
  const [list, setList] = useState<Review[]>([]);
  const [writing, setWriting] = useState(false);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  const load = useCallback(
    async (p = 0, so: ReviewSort = sort) => {
      const r = await api<State>(`/api/reviews?${qs(placeKey, at)}&sort=${so}&page=${p}`).catch(() => null);
      if (!r) return;
      setS(r);
      setList((l) => (p ? [...l, ...r.reviews.filter((x) => !l.some((y) => y.id === x.id))] : r.reviews));
      setPage(p);
    },
    [placeKey, at.lat, at.lng, sort], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    setS(null);
    setList([]);
    setWriting(false);
    void load(0);
  }, [placeKey, at.lat, at.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  const startWrite = () => {
    setStars(s?.mine?.stars ?? 0);
    setText(s?.mine?.body ?? "");
    setWriting(true);
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const send = async () => {
    if (!stars || busy) return;
    setBusy(true);
    try {
      const had = !!s?.mine;
      const r = await api<State>("/api/reviews", { body: { placeKey, lat: at.lat, lng: at.lng, placeName: name, stars, body: text } });
      setS(r);
      setList(r.reviews);
      setPage(0);
      setWriting(false);
      toast({ kind: "social", title: had ? t("Your review is updated") : t("Thanks — your review is up") });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (busy || !confirm(t("Delete your review?"))) return;
    setBusy(true);
    try {
      const r = await api<State>(`/api/reviews?${qs(placeKey, at)}`, { method: "DELETE" });
      setS(r);
      setList(r.reviews);
      setWriting(false);
      toast({ kind: "info", title: t("Review deleted") });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  const patch = (id: string, f: Partial<Review>) => setList((l) => l.map((r) => (r.id === id ? { ...r, ...f } : r)));
  const vote = async (r: Review) => {
    patch(r.id, { votedByMe: !r.votedByMe, helpful: r.helpful + (r.votedByMe ? -1 : 1) });
    try {
      const v = await api<{ helpful: number; votedByMe: boolean }>("/api/reviews", { body: { vote: r.id } });
      patch(r.id, v);
    } catch (e) {
      patch(r.id, { votedByMe: r.votedByMe, helpful: r.helpful });
      toast({ kind: "error", title: (e as Error).message });
    }
  };
  const report = async (r: Review, reason: ReviewReport) => {
    try {
      await api("/api/reviews", { body: { report: r.id, reason } });
      setList((l) => l.filter((x) => x.id !== r.id));
      toast({ kind: "info", title: t("Reported — thanks. We'll take a look.") });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    }
  };
  const reply = async (r: Review, txt: string) => {
    try {
      const v = await api<{ reply: string; replyAt: number | null }>("/api/reviews", { body: { reply: r.id, text: txt } });
      patch(r.id, v);
      toast({ kind: "social", title: v.reply ? t("Your answer is up") : t("Answer removed") });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    }
  };

  const sum = s?.summary;
  const shares = sum ? distShare(sum) : [];
  const shown = all ? list : list.slice(0, 3);
  return (
    <section className="rv" aria-labelledby={`rv-h-${s?.key ?? "x"}`}>
      <div className="rv-head">
        <h3 id={`rv-h-${s?.key ?? "x"}`}>{t("Reviews")}</h3>
        {!writing && s && !s.canReply && (
          <button type="button" className="btn small primary" onClick={startWrite}>
            {s.mine ? `✏️ ${t("Edit my review")}` : `✍️ ${t("Write a review")}`}
          </button>
        )}
      </div>

      {sum && sum.count > 0 ? (
        <div className="rv-sum">
          <div className="rv-avg">
            <b>{fmtNum(sum.avg)}</b>
            <Stars value={sum.avg} size={15} />
            <small>{t("{n} reviews", { n: fmtNum(sum.count) })}</small>
          </div>
          <ul className="rv-bars" aria-label={t("Ratings by stars")}>
            {[5, 4, 3, 2, 1].map((n) => (
              <li key={n}>
                <span>{fmtNum(n)}★</span>
                <i><b style={{ width: `${shares[n - 1]}%` }} /></i>
                <small>{fmtNum(sum.dist[n - 1])}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : s && !writing ? (
        <p className="rv-empty">{s.canReply ? t("No reviews of your place yet.") : t("No reviews yet — be the first to say how it was.")}</p>
      ) : !s ? (
        <div className="rv-skel" aria-hidden />
      ) : null}

      {s?.mine?.hidden && <p className="rv-note">⚠️ {t("Your review is hidden while we check reports about it.")}</p>}

      {writing && (
        <div className="rv-form" ref={formRef}>
          <StarPick value={stars} onChange={setStars} />
          <textarea
            value={text}
            maxLength={REVIEW_LIMITS.body}
            rows={4}
            dir="auto"
            onChange={(e) => setText(e.target.value)}
            placeholder={t("What was it like? The food, the prices, the staff, the wait… (optional)")}
            aria-label={t("Your review")}
          />
          <div className="rv-form-foot">
            <small className="muted">{t("Shown with your player name. No phone numbers or links.")}</small>
            <small className="muted rv-count">{fmtNum(text.length)}/{fmtNum(REVIEW_LIMITS.body)}</small>
          </div>
          <div className="rv-form-btns">
            <button type="button" className="btn primary" disabled={!stars || busy} onClick={send}>{s?.mine ? t("Save") : t("Post review")}</button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setWriting(false)}>{t("Cancel")}</button>
            {s?.mine && <button type="button" className="btn ghost danger" disabled={busy} onClick={remove}>{t("Delete")}</button>}
          </div>
        </div>
      )}

      {list.length > 1 && (
        <div className="rv-sort fx-chips" role="radiogroup" aria-label={t("Sort reviews")}>
          {REVIEW_SORTS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={sort === k} className={`chip small${sort === k ? " on" : ""}`} onClick={() => (setSort(k), setAll(true), void load(0, k))}>
              {t(SORT_LABEL[k])}
            </button>
          ))}
        </div>
      )}

      {!!shown.length && (
        <ul className="rv-list">
          {shown.map((r) => <ReviewItem key={r.id} r={r} canReply={!!s?.canReply} onVote={() => vote(r)} onReport={(why) => report(r, why)} onReply={(txt) => reply(r, txt)} onEdit={startWrite} />)}
        </ul>
      )}
      {(!all && list.length > 3) || (all && s?.more) ? (
        <button type="button" className="link-btn small rv-more" onClick={() => (all ? void load(page + 1) : setAll(true))}>
          {t("More reviews")}
        </button>
      ) : null}
    </section>
  );
}

function ReviewItem({ r, canReply, onVote, onReport, onReply, onEdit }: { r: Review; canReply: boolean; onVote: () => void; onReport: (why: ReviewReport) => void; onReply: (text: string) => void; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState(r.reply);
  const day = (ms: number) => fmtDate(ms, { day: "numeric", month: "short", year: "numeric" });
  const cut = r.body.length > 280 && !long;
  return (
    <li className={`rv-item${r.mine ? " mine" : ""}`}>
      <div className="rv-who">
        <span className="rv-av" aria-hidden>{r.avatar}</span>
        <b dir="auto">{r.name}</b>
        {r.mine && <span className="rv-tag">{t("You")}</span>}
        <span className="grow" />
        <time dateTime={new Date(r.createdAt).toISOString()}>{day(r.createdAt)}</time>
      </div>
      <Stars value={r.stars} />
      {r.body && (
        <p className="rv-body" dir="auto">
          {cut ? `${r.body.slice(0, 260)}…` : r.body}
          {cut && <button type="button" className="link-btn small" onClick={() => setLong(true)}> {t("Read more")}</button>}
        </p>
      )}
      {r.edited && <small className="muted">{t("Edited")}</small>}
      {r.reply && !answering && (
        <div className="rv-reply">
          <b>🏪 {t("The owner answered")}</b>
          <p dir="auto">{r.reply}</p>
        </div>
      )}
      {answering && (
        <div className="rv-form">
          <textarea value={answer} maxLength={REVIEW_LIMITS.reply} rows={3} dir="auto" onChange={(e) => setAnswer(e.target.value)} placeholder={t("Thank them, or say what you've changed…")} aria-label={t("Your answer")} />
          <div className="rv-form-btns">
            <button type="button" className="btn small primary" onClick={() => (onReply(answer), setAnswering(false))}>{t("Post answer")}</button>
            <button type="button" className="btn small ghost" onClick={() => setAnswering(false)}>{t("Cancel")}</button>
          </div>
        </div>
      )}
      <div className="rv-acts">
        {r.mine ? (
          <button type="button" className="link-btn small" onClick={onEdit}>✏️ {t("Edit")}</button>
        ) : (
          <button type="button" className={`rv-help${r.votedByMe ? " on" : ""}`} aria-pressed={r.votedByMe} onClick={onVote}>
            👍 {t("Helpful")}{r.helpful > 0 ? ` · ${fmtNum(r.helpful)}` : ""}
          </button>
        )}
        {canReply && !r.mine && !answering && (
          <button type="button" className="link-btn small" onClick={() => setAnswering(true)}>💬 {r.reply ? t("Edit answer") : t("Answer")}</button>
        )}
        {!r.mine && (
          <details className="rv-report" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
            <summary aria-label={t("Report this review")}>⚑</summary>
            <div className="rv-report-menu" role="menu">
              {REVIEW_REPORTS.map((k) => (
                <button key={k} type="button" role="menuitem" onClick={() => (setOpen(false), onReport(k))}>{t(REPORT_LABEL[k])}</button>
              ))}
            </div>
          </details>
        )}
      </div>
    </li>
  );
}
