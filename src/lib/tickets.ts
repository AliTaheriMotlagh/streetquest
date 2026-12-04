// My tickets: what a player booked on another site (an outing, a film, a flight, a train, a bus, an event, a
// stay), kept with its time so the game reminds them before it starts — inbox + toast, and a push to the phone
// when the app is closed (server/tickets.ts, the 5-minute cron in docker/cron.mjs). Also an .ics file with the
// same alarms, for phones that can't get pushes (an iPhone without the Home Screen app). Pure: no DB, no DOM.

import { msg } from "./i18n";

export const TICKET_KINDS = {
  outing: { emoji: "🎡", label: msg("Outing") },
  cinema: { emoji: "🎬", label: msg("Cinema") },
  event: { emoji: "🎟️", label: msg("Event or show") },
  flight: { emoji: "✈️", label: msg("Flight") },
  train: { emoji: "🚆", label: msg("Train") },
  bus: { emoji: "🚌", label: msg("Bus") },
  stay: { emoji: "🏨", label: msg("Check-in") },
  other: { emoji: "⏰", label: msg("Other") },
} as const;
export type TicketKind = keyof typeof TICKET_KINDS;
export const TICKET_KIND_KEYS = Object.keys(TICKET_KINDS) as TicketKind[];

/** Reminder choices, minutes before it starts. */
export const REMIND_CHOICES = [1440, 180, 60, 30, 10] as const;
/** What a new ticket of each kind reminds by default. */
export const DEFAULT_REMIND: Record<TicketKind, number[]> = {
  flight: [1440, 180],
  train: [1440, 60],
  bus: [1440, 60],
  cinema: [180, 30],
  outing: [1440, 60],
  event: [1440, 60],
  stay: [1440],
  other: [1440, 60],
};
/** Minutes to be there early (the reminder says by when): airports close check-in ~1 h before domestic flights. */
export const BE_THERE_EARLY: Partial<Record<TicketKind, number>> = { flight: 120, train: 30, bus: 30, cinema: 15, outing: 15 };

/** Time zones a ticket can be in (neither changes its clock any more, so a fixed offset is exact). */
export const TICKET_ZONES = { "Asia/Tehran": 210, "Europe/Istanbul": 180 } as const;
export type TicketZone = keyof typeof TICKET_ZONES;
export const isTicketZone = (z: unknown): z is TicketZone => typeof z === "string" && z in TICKET_ZONES;

export const TITLE_MAX = 120;
export const PLACE_MAX = 120;
export const CODE_MAX = 40;
export const NOTE_MAX = 300;
export const MAX_PEOPLE = 20;
/** Upcoming tickets one player can keep. */
export const MAX_TICKETS = 60;
/** How far ahead a ticket can be. */
export const MAX_AHEAD_DAYS = 400;
/** Past tickets stay listed (greyed) this long, then the daily cleanup deletes them. */
export const KEEP_PAST_MS = 2 * 86_400_000;

export type TicketInput = {
  kind: TicketKind;
  title: string;
  /** When it starts (ms since 1970). */
  at: number;
  tz?: TicketZone;
  place?: string | null;
  lat?: number | null;
  lng?: number | null;
  link?: string | null;
  code?: string | null;
  people?: number;
  note?: string | null;
  remind?: number[];
  /** What it was added from ("trip:<id>", "cinema:<id>:<time>", "act:<id>"): adding the same thing twice edits it. */
  source?: string | null;
};
export type TicketOk = Required<Pick<TicketInput, "kind" | "title" | "at" | "tz" | "people" | "remind">> &
  Pick<TicketInput, "place" | "lat" | "lng" | "link" | "code" | "note" | "source">;

const clean = (s: string | null | undefined, max: number) => {
  const v = (s ?? "").replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : null;
};

/** Checks and tidies a ticket from the form. The errors are English keys for t(). */
export function checkTicket(d: TicketInput, now: number): { ok: TicketOk } | { error: string } {
  const title = clean(d.title, TITLE_MAX);
  if (!title) return { error: "Give it a name" };
  if (!Number.isFinite(d.at)) return { error: "Pick a date and time" };
  if (d.at < now - KEEP_PAST_MS) return { error: "That time has already passed" };
  if (d.at > now + MAX_AHEAD_DAYS * 86_400_000) return { error: "That's too far ahead" };
  if (!(d.kind in TICKET_KINDS)) return { error: "Pick what it is" };
  let link = clean(d.link, 600);
  if (link) {
    try {
      const u = new URL(link);
      if (u.protocol !== "https:" && u.protocol !== "http:") link = null;
    } catch {
      link = null;
    }
  }
  const hasPos = d.lat != null && d.lng != null && Math.abs(d.lat) <= 90 && Math.abs(d.lng) <= 180;
  const remind = [...new Set((d.remind ?? DEFAULT_REMIND[d.kind]).filter((m) => (REMIND_CHOICES as readonly number[]).includes(m)))].sort((a, b) => b - a);
  return {
    ok: {
      kind: d.kind,
      title,
      at: Math.round(d.at),
      tz: isTicketZone(d.tz) ? d.tz : "Asia/Tehran",
      place: clean(d.place, PLACE_MAX),
      lat: hasPos ? d.lat : null,
      lng: hasPos ? d.lng : null,
      link,
      code: clean(d.code, CODE_MAX),
      people: Math.min(MAX_PEOPLE, Math.max(1, Math.round(d.people ?? 1))),
      note: clean(d.note, NOTE_MAX),
      remind,
      source: clean(d.source, 160),
    },
  };
}

/** The wall-clock time `local` ("2026-12-05T18:30") in zone `tz`, as ms since 1970. */
export function zoneTime(local: string, tz: TicketZone = "Asia/Tehran") {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(local);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - TICKET_ZONES[tz] * 60_000;
}
/** ms since 1970 → the day ("2026-12-05") and clock ("18:30") on the wall in `tz` (for the form). */
export function zoneParts(at: number, tz: TicketZone = "Asia/Tehran") {
  const iso = new Date(at + TICKET_ZONES[tz] * 60_000).toISOString();
  return { day: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/** Reminders whose time has already gone when a ticket is saved: they're marked sent, so nothing fires late. */
export const passedReminders = (at: number, remind: number[], now: number) => remind.filter((m) => at - m * 60_000 <= now);

/**
 * Which reminder to send now: of those due and not sent yet, the closest to the start (two due together — the cron
 * was down — send one). `mark` is every due one, to stop them all. Nothing once it has started.
 */
export function dueReminder(t: { at: number; remind: number[]; sent: number[] }, now: number): { send: number | null; mark: number[] } {
  const due = t.remind.filter((m) => !t.sent.includes(m) && t.at - m * 60_000 <= now);
  if (!due.length) return { send: null, mark: [] };
  if (now >= t.at) return { send: null, mark: due };
  return { send: Math.min(...due), mark: due };
}

/** The next reminder still to come (for the list: «Reminder in 3 h»), or null. */
export function nextReminder(t: { at: number; remind: number[]; sent: number[] }, now: number): number | null {
  const left = t.remind.filter((m) => !t.sent.includes(m) && t.at - m * 60_000 > now).map((m) => t.at - m * 60_000);
  return left.length ? Math.min(...left) : null;
}

/** How long until it starts, in the biggest unit that fits: { n, unit } (unit "min" | "h" | "d"), or null once started. */
export function untilParts(at: number, now: number): { n: number; unit: "min" | "h" | "d" } | null {
  const ms = at - now;
  if (ms <= 0) return null;
  const min = Math.ceil(ms / 60_000);
  if (min < 120) return { n: min, unit: "min" };
  if (min < 48 * 60) return { n: Math.round(min / 60), unit: "h" };
  return { n: Math.round(min / 1440), unit: "d" };
}

/** Upcoming first (soonest on top), then the ones that started in the last two days (most recent first). */
export function sortTickets<T extends { at: number }>(list: T[], now: number): { upcoming: T[]; past: T[] } {
  const upcoming = list.filter((x) => x.at > now).sort((a, b) => a.at - b.at);
  const past = list.filter((x) => x.at <= now && x.at > now - KEEP_PAST_MS).sort((a, b) => b.at - a.at);
  return { upcoming, past };
}

// ---------------------------------------------------------------- calendar file (RFC 5545)
/** How long each kind usually lasts (minutes) when the ticket doesn't say. */
const LASTS: Record<TicketKind, number> = { flight: 90, train: 360, bus: 480, cinema: 120, outing: 60, event: 120, stay: 60, other: 60 };

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsTime = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
/** Lines longer than 75 bytes folded (a CRLF and a space), never inside a character. */
function fold(line: string) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out: string[] = [];
  let cur = "", n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      n = 0;
    }
    cur += ch;
    n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export type IcsTicket = { id: string; kind: TicketKind; title: string; at: number; minutes?: number; place?: string | null; lat?: number | null; lng?: number | null; link?: string | null; code?: string | null; note?: string | null; remind: number[] };

/** A calendar file with the ticket and an alarm per reminder. `words` are already translated. */
export function icsOf(x: IcsTicket, now: number, words: { code: string; alarm: string }): string {
  const desc = [x.code && `${words.code}: ${x.code}`, x.note, x.link].filter(Boolean).join("\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StreetQuest//Tickets//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${x.id}@streetquest`,
    `DTSTAMP:${icsTime(now)}`,
    `DTSTART:${icsTime(x.at)}`,
    `DTEND:${icsTime(x.at + (x.minutes ?? LASTS[x.kind]) * 60_000)}`,
    `SUMMARY:${icsText(`${TICKET_KINDS[x.kind].emoji} ${x.title}`)}`,
    ...(x.place ? [`LOCATION:${icsText(x.place)}`] : []),
    ...(x.lat != null && x.lng != null ? [`GEO:${x.lat.toFixed(6)};${x.lng.toFixed(6)}`] : []),
    ...(desc ? [`DESCRIPTION:${icsText(desc)}`] : []),
    ...(x.link ? [`URL:${x.link}`] : []),
    ...x.remind.flatMap((m) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(words.alarm)}`, `TRIGGER:-PT${m}M`, "END:VALARM"]),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
