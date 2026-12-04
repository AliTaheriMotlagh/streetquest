// My tickets (lib/tickets.ts has the rules): save, edit, remove, list, and the reminders — sent by the 5-minute cron
// (/api/cron/tickets, docker/cron.mjs) and, as a backstop when no cron runs (dev, a serverless host), on a player's
// own sync poll at most every few minutes (remindSoon). Each reminder goes out once: `sent` is pushed to in a
// conditional update, so the cron and a sync racing each other can't both send it.
import { after } from "next/server";
import { prisma } from "../lib/db";
import { fmtDate, t } from "../lib/i18n";
import { BE_THERE_EARLY, checkTicket, dueReminder, KEEP_PAST_MS, MAX_TICKETS, passedReminders, REMIND_CHOICES, TICKET_KINDS, type TicketInput, type TicketKind, type TicketZone, isTicketZone } from "../lib/tickets";
import { HttpError } from "./http";
import { notify } from "./hub";

export type TicketView = {
  id: string;
  kind: TicketKind;
  title: string;
  at: number;
  tz: TicketZone;
  place: string | null;
  lat: number | null;
  lng: number | null;
  link: string | null;
  code: string | null;
  people: number;
  note: string | null;
  remind: number[];
  sent: number[];
  source: string | null;
};

type Row = Awaited<ReturnType<typeof prisma.ticket.findFirstOrThrow>>;
const view = (r: Row): TicketView => ({
  id: r.id,
  kind: (r.kind in TICKET_KINDS ? r.kind : "other") as TicketKind,
  title: r.title,
  at: r.at.getTime(),
  tz: isTicketZone(r.tz) ? r.tz : "Asia/Tehran",
  place: r.place,
  lat: r.lat,
  lng: r.lng,
  link: r.link,
  code: r.code,
  people: r.people,
  note: r.note,
  remind: r.remind,
  sent: r.sent,
  source: r.source,
});

/** Upcoming and the last two days' tickets. */
export async function myTickets(userId: string, now = Date.now()) {
  const rows = await prisma.ticket.findMany({ where: { userId, at: { gt: new Date(now - KEEP_PAST_MS) } }, orderBy: { at: "asc" }, take: MAX_TICKETS + 20 });
  return rows.map(view);
}

function checked(d: TicketInput, now: number) {
  const c = checkTicket(d, now);
  if ("error" in c) throw new HttpError(400, t(c.error));
  return c.ok;
}

/** Save a ticket; one added again from the same place (same `source`) is updated instead of doubled. */
export async function saveTicket(userId: string, d: TicketInput, id?: string, now = Date.now()) {
  const ok = checked(d, now);
  const data = { ...ok, at: new Date(ok.at), sent: passedReminders(ok.at, ok.remind, now) };
  const same = id
    ? await prisma.ticket.findFirst({ where: { id, userId } })
    : ok.source
      ? await prisma.ticket.findFirst({ where: { userId, source: ok.source, at: { gt: new Date(now - KEEP_PAST_MS) } } })
      : null;
  if (id && !same) throw new HttpError(404, t("That's no longer there — refresh and try again"));
  if (same) {
    // A moved ticket reminds again; an unchanged time keeps what was already sent.
    const sent = same.at.getTime() === ok.at ? [...new Set([...same.sent.filter((m) => ok.remind.includes(m)), ...data.sent])] : data.sent;
    return view(await prisma.ticket.update({ where: { id: same.id }, data: { ...data, sent } }));
  }
  const upcoming = await prisma.ticket.count({ where: { userId, at: { gt: new Date(now) } } });
  if (upcoming >= MAX_TICKETS) throw new HttpError(400, t("You have {n} tickets coming up — remove an old one first", { n: MAX_TICKETS }));
  return view(await prisma.ticket.create({ data: { ...data, userId } }));
}

export async function removeTicket(userId: string, id: string) {
  await prisma.ticket.deleteMany({ where: { id, userId } });
}

export async function oneTicket(userId: string, id: string) {
  const r = await prisma.ticket.findFirst({ where: { id, userId } });
  if (!r) throw new HttpError(404, t("That's no longer there — refresh and try again"));
  return view(r);
}

const BIGGEST = Math.max(...REMIND_CHOICES);

/** Send every reminder that's due (all players, or one). Returns how many went out. */
export async function sendDueReminders(now = Date.now(), userId?: string) {
  const rows = await prisma.ticket.findMany({
    where: { ...(userId ? { userId } : {}), at: { gt: new Date(now - 3600_000), lte: new Date(now + BIGGEST * 60_000) } },
    orderBy: { at: "asc" },
    take: 2000,
  });
  let sent = 0;
  for (const r of rows) {
    const { send, mark } = dueReminder({ at: r.at.getTime(), remind: r.remind, sent: r.sent }, now);
    if (!mark.length) continue;
    // Claimed only if no one else marked the first of them meanwhile.
    const won = await prisma.ticket.updateMany({ where: { id: r.id, NOT: { sent: { has: mark[0] } } }, data: { sent: { push: mark } } });
    if (!won.count || send == null) continue;
    const x = view(r);
    await notify(r.userId, () => reminderNotice(x, send));
    sent++;
  }
  return sent;
}

/** The reminder's words, in the player's language (called inside notify's builder). */
export function reminderNotice(x: TicketView, lead: number) {
  const time = fmtDate(x.at, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: x.tz });
  const emoji = TICKET_KINDS[x.kind].emoji;
  const title =
    lead >= 1440
      ? t("{emoji} Tomorrow at {time}: {title}", { emoji, time, title: x.title })
      : lead >= 60
        ? t("{emoji} In {n, plural, one {# hour} other {# hours}}: {title}", { emoji, n: Math.round(lead / 60), title: x.title })
        : t("{emoji} In {n} min: {title}", { emoji, n: lead, title: x.title });
  const early = BE_THERE_EARLY[x.kind];
  const by = early && lead > early ? fmtDate(x.at - early * 60_000, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: x.tz }) : null;
  const body = [
    by && (x.kind === "flight" ? t("Be at the airport by {time}", { time: by }) : x.kind === "train" ? t("Be at the station by {time}", { time: by }) : x.kind === "bus" ? t("Be at the terminal by {time}", { time: by }) : t("Be there by {time}", { time: by })),
    x.place,
    x.code && t("Booking code {code}", { code: x.code }),
  ].filter(Boolean);
  return { kind: "event" as const, link: "tickets" as const, title, body: body.join(" • ") || undefined };
}

// ---------------------------------------------------------------- the backstop on sync
const lastCheck = new Map<string, number>();
const CHECK_EVERY_MS = 4 * 60_000;
/** On a player's sync poll: their own due reminders, at most every few minutes per server. Never throws. */
export function remindSoon(userId: string, now = Date.now()) {
  if (now - (lastCheck.get(userId) ?? 0) < CHECK_EVERY_MS) return;
  lastCheck.set(userId, now);
  if (lastCheck.size > 20_000) for (const [k, at] of lastCheck) if (now - at > CHECK_EVERY_MS) lastCheck.delete(k);
  const job = sendDueReminders(now, userId).catch((e) => console.error("[tickets] reminders", e));
  try {
    after(job); // a serverless host would freeze it after the answer otherwise
  } catch {}
}

/** Daily cleanup: tickets that ended more than two days ago. */
export const dropOldTickets = (now = Date.now()) => prisma.ticket.deleteMany({ where: { at: { lt: new Date(now - KEEP_PAST_MS) } } });
