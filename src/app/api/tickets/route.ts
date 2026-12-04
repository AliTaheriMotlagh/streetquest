// My tickets (lib/tickets.ts, server/tickets.ts): things booked on another site, kept to be reminded before them.
//   GET                → { tickets }            (also sends this player's due reminders)
//   GET ?ics=<id>      → the ticket as a calendar file with an alarm per reminder
//   POST {action:"save", id?, kind, title, at, tz?, place?, lat?, lng?, link?, code?, people?, note?, remind?, source?}
//   POST {action:"remove", id}
import { z } from "zod";
import { t } from "@/lib/i18n";
import { CODE_MAX, icsOf, MAX_PEOPLE, NOTE_MAX, PLACE_MAX, REMIND_CHOICES, TICKET_KIND_KEYS, TICKET_ZONES, TITLE_MAX, type TicketKind, type TicketZone } from "@/lib/tickets";
import { requireUser } from "@/server/auth";
import { body, route } from "@/server/http";
import { myTickets, oneTicket, remindSoon, removeTicket, saveTicket } from "@/server/tickets";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const u = await requireUser();
  const id = new URL(req.url).searchParams.get("ics");
  if (id) {
    const x = await oneTicket(u.id, id);
    const file = icsOf(x, Date.now(), { code: t("Booking code"), alarm: x.title });
    return new Response(file, {
      headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="ticket-${x.id}.ics"`, "cache-control": "private, no-store" },
    });
  }
  remindSoon(u.id);
  return { tickets: await myTickets(u.id) };
});

const Save = z.object({
  action: z.literal("save"),
  id: z.string().min(5).max(40).optional(),
  kind: z.enum(TICKET_KIND_KEYS as [TicketKind, ...TicketKind[]]),
  title: z.string().max(TITLE_MAX * 2),
  at: z.number(),
  tz: z.enum(Object.keys(TICKET_ZONES) as [TicketZone, ...TicketZone[]]).optional(),
  place: z.string().max(PLACE_MAX * 2).nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
  link: z.string().max(1200).nullable().optional(),
  code: z.string().max(CODE_MAX * 2).nullable().optional(),
  people: z.number().int().min(1).max(MAX_PEOPLE).optional(),
  note: z.string().max(NOTE_MAX * 2).nullable().optional(),
  remind: z.array(z.number().int().refine((m) => (REMIND_CHOICES as readonly number[]).includes(m))).max(REMIND_CHOICES.length).optional(),
  source: z.string().max(200).nullable().optional(),
});
const Schema = z.discriminatedUnion("action", [Save, z.object({ action: z.literal("remove"), id: z.string().min(5).max(40) })]);

export const POST = route(async (req) => {
  const u = await requireUser();
  const d = await body(req, Schema);
  if (d.action === "remove") {
    await removeTicket(u.id, d.id);
    return { ok: true };
  }
  const { action: _a, id, ...input } = d;
  return { ticket: await saveTicket(u.id, input, id) };
});
