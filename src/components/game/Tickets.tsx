"use client";
// My tickets (lib/tickets.ts, /api/tickets): what the player booked on another site — an outing, a film, a flight,
// a train, a bus — with its time, so the game reminds them before it (inbox + toast, a push when the app is closed;
// the reminders are sent by the server). Opened from Me, a reminder, or «⏰ Remind me» next to «Book it» / a trip /
// a film's time (openTicket with what's known filled in). Mounted once in Game, above the 3D city too (TicketHost).
// Styles: app/simple.css (.tk-*).
import { useEffect, useMemo, useState } from "react";
import { dot, fmtDate, fmtNum, t } from "@/lib/i18n";
import {
  DEFAULT_REMIND, MAX_PEOPLE, REMIND_CHOICES, TICKET_KINDS, TICKET_KIND_KEYS, nextReminder, sortTickets, untilParts, zoneParts, zoneTime,
  type TicketKind, type TicketZone,
} from "@/lib/tickets";
import { api } from "./client";
import { Sheet, useGame } from "./ui";
import { Chip } from "./Filters";
import { enablePush, isIos, pushSupported } from "../pwaClient";

export type TicketDraft = {
  kind?: TicketKind;
  title?: string;
  at?: number;
  tz?: TicketZone;
  place?: string | null;
  lat?: number | null;
  lng?: number | null;
  link?: string | null;
  code?: string | null;
  people?: number;
  source?: string | null;
};
type Ticket = Required<Pick<TicketDraft, "kind" | "title" | "at" | "tz" | "people">> & {
  id: string;
  place: string | null;
  lat: number | null;
  lng: number | null;
  link: string | null;
  code: string | null;
  note: string | null;
  remind: number[];
  sent: number[];
  source: string | null;
};

const EVENT = "sq-ticket";
/** Open My tickets — with a draft, straight on the form with what's known filled in. */
export const openTicket = (draft?: TicketDraft) => window.dispatchEvent(new CustomEvent(EVENT, { detail: draft ?? null }));

/** Listens for openTicket() and shows the sheet. One in the game; `onOpen` tells it (the tab bar steps aside). */
export function TicketHost({ onOpen }: { onOpen?: (open: boolean) => void }) {
  const [open, setOpen] = useState<{ draft: TicketDraft | null; n: number } | null>(null);
  useEffect(() => onOpen?.(!!open), [!!open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const on = (e: Event) => setOpen((o) => ({ draft: (e as CustomEvent<TicketDraft | null>).detail, n: (o?.n ?? 0) + 1 }));
    addEventListener(EVENT, on);
    return () => removeEventListener(EVENT, on);
  }, []);
  return open ? <TicketsSheet key={open.n} draft={open.draft} onClose={() => setOpen(null)} /> : null;
}

const remindLabel = (m: number) => (m >= 1440 ? t("1 day before") : m >= 60 ? t("{n, plural, one {# hour} other {# hours}} before", { n: m / 60 }) : t("{n} min before", { n: m }));
const untilLabel = (at: number, now: number) => {
  const u = untilParts(at, now);
  if (!u) return t("Started");
  return u.unit === "d" ? t("in {n, plural, one {# day} other {# days}}", { n: u.n }) : u.unit === "h" ? t("in {n, plural, one {# hour} other {# hours}}", { n: u.n }) : t("in {n} min", { n: u.n });
};
const whenLabel = (at: number, tz: TicketZone) => fmtDate(at, { weekday: "short", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
const localZone = (): TicketZone => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone === "Europe/Istanbul" ? "Europe/Istanbul" : "Asia/Tehran";
  } catch {
    return "Asia/Tehran";
  }
};

function TicketsSheet({ draft, onClose }: { draft: TicketDraft | null; onClose: () => void }) {
  const { toast } = useGame();
  const [list, setList] = useState<Ticket[] | null>(null);
  const [form, setForm] = useState<(TicketDraft & { id?: string; note?: string | null; remind?: number[] }) | null>(draft);
  const load = () => api<{ tickets: Ticket[] }>("/api/tickets").then((r) => setList(r.tickets)).catch(() => setList([]));
  useEffect(() => void load(), []);
  // Adding what's already saved (same trip / film / outing) edits that one.
  useEffect(() => {
    if (!draft?.source || !list) return;
    const had = list.find((x) => x.source === draft.source);
    if (had && form && !form.id) setForm({ ...had, ...draft, id: had.id, remind: had.remind, code: had.code ?? draft.code, note: had.note });
  }, [list]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (x: Ticket) => {
    if (!confirm(t("Remove «{title}»?", { title: x.title }))) return;
    await api("/api/tickets", { body: { action: "remove", id: x.id } }).catch((e: Error) => toast({ kind: "error", title: e.message }));
    setList((l) => l?.filter((y) => y.id !== x.id) ?? l);
  };

  const now = Date.now();
  const { upcoming, past } = sortTickets(list ?? [], now);
  // One sheet for the list and the form (its title and Back change), like Me: two sheets swapped would run one's
  // phone-Back cleanup into the other and close it.
  const title = form ? (form.id ? t("Edit ticket") : t("Remind me")) : t("My tickets");
  return (
    <Sheet title={title} onClose={onClose} onBack={form && !(draft && !form.id) ? () => setForm(null) : undefined}>
      {form ? (
        <TicketForm
          key={form.id ?? "new"}
          start={form}
          onSaved={(x) => {
            setList((l) => [...(l ?? []).filter((y) => y.id !== x.id), x]);
            const next = nextReminder(x, Date.now());
            toast({ kind: "event", title: next ? t("⏰ We'll remind you {when}", { when: untilLabel(next, Date.now()) }) : t("Saved to My tickets") });
            // Opened from «Remind me» somewhere: done, back to where they were; from the list: back to the list.
            if (draft && !form.id) onClose();
            else setForm(null);
          }}
        />
      ) : (
      <div className="tk">
        <p className="small muted">{t("Booked something on another site? Add it here and you'll get a reminder before it starts.")}</p>
        <button type="button" className="btn block" onClick={() => setForm({ kind: "outing", tz: localZone() })}>＋ {t("Add a ticket")}</button>
        <PushNote />
        {list == null && <p className="small muted">⏳ {t("Loading…")}</p>}
        {list && !upcoming.length && !past.length && <p className="tk-empty muted">🎟️ {t("No tickets yet. «⏰ Remind me» next to an outing, a trip or a film's time adds one.")}</p>}
        {upcoming.length > 0 && <ul className="tk-list">{upcoming.map((x) => <TicketRow key={x.id} x={x} now={now} onEdit={() => setForm(x)} onRemove={() => remove(x)} />)}</ul>}
        {past.length > 0 && (
          <>
            <h3 className="tk-head">{t("Past")}</h3>
            <ul className="tk-list past">{past.map((x) => <TicketRow key={x.id} x={x} now={now} onEdit={() => setForm(x)} onRemove={() => remove(x)} />)}</ul>
          </>
        )}
      </div>
      )}
    </Sheet>
  );
}

function TicketRow({ x, now, onEdit, onRemove }: { x: Ticket; now: number; onEdit: () => void; onRemove: () => void }) {
  const next = nextReminder(x, now);
  const soon = x.at > now && x.at - now < 3 * 3600_000;
  return (
    <li className={`tk-item${soon ? " soon" : ""}`}>
      <button type="button" className="tk-main" onClick={onEdit}>
        <span className="tk-emoji" aria-hidden>{TICKET_KINDS[x.kind].emoji}</span>
        <span className="grow">
          <b dir="auto">{x.title}</b>
          <small>{[whenLabel(x.at, x.tz), x.people > 1 && t("{n} people", { n: fmtNum(x.people) })].filter(Boolean).join(dot())}</small>
          {x.place && <small dir="auto">📍 {x.place}</small>}
          {x.code && <small>{t("Booking code")}: <bdi className="tk-code" dir="ltr">{x.code}</bdi></small>}
          <small className="tk-next">{x.at > now ? (next ? `⏰ ${t("Reminder {when}", { when: untilLabel(next, now) })}` : t("No reminder left")) : ""}</small>
        </span>
        <span className={`tk-until${soon ? " soon" : ""}`}>{untilLabel(x.at, now)}</span>
      </button>
      <div className="tk-acts">
        <a className="btn small ghost" href={`/api/tickets?ics=${x.id}`} download>📅 {t("Add to calendar")}</a>
        {x.lat != null && x.lng != null && <a className="btn small ghost" href={`https://www.google.com/maps/dir/?api=1&destination=${x.lat},${x.lng}`} target="_blank" rel="noreferrer noopener">🧭 {t("Directions")}</a>}
        {x.link && <a className="btn small ghost" href={x.link} target="_blank" rel="noreferrer noopener">{t("Booking ↗")}</a>}
        <button type="button" className="link-btn small tk-del" onClick={onRemove}>{t("Remove")}</button>
      </div>
    </li>
  );
}

/** Whether the reminders can reach this phone when the app is closed, and the switch to make them. */
function PushNote() {
  const { toast } = useGame();
  const [perm, setPerm] = useState<string>(() => (pushSupported() ? Notification.permission : "none"));
  if (perm === "granted") return null;
  if (perm === "none")
    return <p className="tk-note small">🔔 {isIos() ? t("On iPhone, reminders reach you when the app is closed only from the Home Screen app — or add each ticket to your calendar.") : t("This browser shows reminders only while the app is open — add each ticket to your calendar to be sure.")}</p>;
  return (
    <div className="tk-note small">
      <span>🔔 {t("Turn on notifications so reminders reach you when the app is closed.")}</span>
      <button
        type="button"
        className="btn small"
        onClick={() =>
          enablePush()
            .then(() => (setPerm("granted"), toast({ kind: "event", title: t("Notifications on") })))
            .catch((e: Error) => toast({ kind: "error", title: e.message }))
        }
      >
        {t("Turn on")}
      </button>
    </div>
  );
}

/** The days to pick from, in the ticket's zone: from today (or the ticket's own day, if it's past) a year ahead. */
function useDays(tz: TicketZone, from: string) {
  return useMemo(() => {
    const today = zoneParts(Date.now(), tz).day;
    const first = from && from < today ? from : today;
    const out: { day: string; label: string }[] = [];
    const t0 = Date.parse(`${first}T12:00:00Z`);
    for (let i = 0; i < 370; i++) {
      const day = new Date(t0 + i * 86_400_000).toISOString().slice(0, 10);
      const d = fmtDate(`${day}T12:00:00Z`, { weekday: "short", day: "numeric", month: "long", ...(day.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}), timeZone: "UTC" });
      out.push({ day, label: day === today ? `${t("Today")}${dot()}${d}` : day === zoneParts(Date.now() + 86_400_000, tz).day ? `${t("Tomorrow")}${dot()}${d}` : d });
    }
    return out;
  }, [tz, from]);
}

function TicketForm({ start, onSaved }: { start: TicketDraft & { id?: string; note?: string | null; remind?: number[] }; onSaved: (x: Ticket) => void }) {
  const { toast } = useGame();
  const tz = start.tz ?? "Asia/Tehran";
  const [kind, setKind] = useState<TicketKind>(start.kind ?? "outing");
  const [title, setTitle] = useState(start.title ?? "");
  const startParts = start.at ? zoneParts(start.at, tz) : { day: "", time: "" };
  const [day, setDay] = useState(startParts.day || zoneParts(Date.now() + 86_400_000, tz).day);
  const [time, setTime] = useState(startParts.time || "18:00");
  const [place, setPlace] = useState(start.place ?? "");
  const [code, setCode] = useState(start.code ?? "");
  const [people, setPeople] = useState(start.people ?? 1);
  const [note, setNote] = useState(start.note ?? "");
  const [remind, setRemind] = useState<number[]>(start.remind ?? DEFAULT_REMIND[start.kind ?? "outing"]);
  const [busy, setBusy] = useState(false);
  const days = useDays(tz, startParts.day);
  const at = zoneTime(`${day}T${time}`, tz);
  const pickKind = (k: TicketKind) => {
    setKind(k);
    if (!start.remind) setRemind(DEFAULT_REMIND[k]);
  };
  const save = async () => {
    if (!title.trim()) return toast({ kind: "error", title: t("Give it a name") });
    setBusy(true);
    try {
      const r = await api<{ ticket: Ticket }>("/api/tickets", {
        body: { action: "save", id: start.id, kind, title, at, tz, place: place || null, lat: start.lat ?? null, lng: start.lng ?? null, link: start.link ?? null, code: code || null, people, note: note || null, remind, source: start.source ?? null },
      });
      onSaved(r.ticket);
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };
  return (
      <div className="tk tk-form">
        <div className="fx-chips tk-kinds">
          {TICKET_KIND_KEYS.map((k) => <Chip key={k} emoji={TICKET_KINDS[k].emoji} label={t(TICKET_KINDS[k].label)} on={kind === k} onClick={() => pickKind(k)} />)}
        </div>
        <label className="tk-field">
          <span>{t("What")}</span>
          <input className="input" dir="auto" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder={t("e.g. Parasailing in Kish")} />
        </label>
        <div className="tk-two">
          <label className="tk-field grow">
            <span>{t("Day")}</span>
            <select className="input" value={day} onChange={(e) => setDay(e.target.value)}>
              {days.map((d) => <option key={d.day} value={d.day}>{d.label}</option>)}
            </select>
          </label>
          <label className="tk-field">
            <span>{t("Time")}</span>
            <input className="input" type="time" dir="ltr" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} />
          </label>
        </div>
        {tz !== "Asia/Tehran" && <p className="tiny muted">{t("Istanbul time")}</p>}
        <label className="tk-field">
          <span>{t("Where")}</span>
          <input className="input" dir="auto" value={place} maxLength={120} onChange={(e) => setPlace(e.target.value)} placeholder={t("Optional")} />
        </label>
        <div className="tk-two">
          <label className="tk-field grow">
            <span>{t("Booking code")}</span>
            <input className="input tk-code" dir="ltr" value={code} maxLength={40} onChange={(e) => setCode(e.target.value)} placeholder={t("Optional")} />
          </label>
          <div className="tk-field">
            <span>{t("People")}</span>
            <div className="tp-step" role="group" aria-label={t("People")}>
              <button type="button" onClick={() => setPeople(Math.max(1, people - 1))} disabled={people <= 1} aria-label={t("Less")}>−</button>
              <output aria-live="polite">{fmtNum(people)}</output>
              <button type="button" onClick={() => setPeople(Math.min(MAX_PEOPLE, people + 1))} disabled={people >= MAX_PEOPLE} aria-label={t("More")}>+</button>
            </div>
          </div>
        </div>
        <div className="tk-field">
          <span>⏰ {t("Reminders")}</span>
          <div className="fx-chips">
            {REMIND_CHOICES.map((m) => <Chip key={m} label={remindLabel(m)} on={remind.includes(m)} onClick={() => setRemind(remind.includes(m) ? remind.filter((x) => x !== m) : [...remind, m])} />)}
          </div>
        </div>
        <label className="tk-field">
          <span>{t("Note")}</span>
          <input className="input" dir="auto" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={t("Optional")} />
        </label>
        {start.link && <p className="tiny muted" dir="auto">🔗 {new URL(start.link).hostname.replace(/^www\./, "")}</p>}
        {Number.isFinite(at) && at < Date.now() && <p className="tiny tk-warn">{t("That time has already passed")}</p>}
        <button type="button" className="btn block" disabled={busy} onClick={save}>{busy ? t("Saving…") : start.id ? t("Save") : t("Save and remind me")}</button>
      </div>
  );
}
