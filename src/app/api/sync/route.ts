// Polled every few seconds by the game: new notifications, unread chat count, incoming calls.
// Most polls find nothing new: those answer { same: true } from the session's user row alone (lib/pulse.ts).
import { prisma } from "@/lib/db";
import { inboxUnread } from "@/server/inbox";
import { requireUser } from "@/server/auth";
import { route } from "@/server/http";
import { RING_MS } from "@/server/calls";
import { settingsVersion } from "@/server/settings";
import { canSkipSync } from "@/lib/pulse";
import { remindSoon } from "@/server/tickets";

/** When this server instance last checked each player's timers (keys stop repeats across instances). */

export const GET = route(async (req) => {
  // The answer's time is taken before anything is read: whatever commits after it is newer than it.
  const now = new Date();
  const u = await requireUser();
  const sp = new URL(req.url).searchParams;
  const since = new Date(Number(sp.get("since")) || Date.now() - 60_000);
  // Presence stays fresh even when the player is standing still with GPS idle.
  // My tickets' reminders, when no cron runs them (at most every few minutes; a sent one pulses the next poll).
  remindSoon(u.id, now.getTime());
  const seen = !u.lastSeenAt || now.getTime() - u.lastSeenAt.getTime() > 30_000 ? prisma.user.update({ where: { id: u.id }, data: { lastSeenAt: now } }) : null;

  // Nothing stamped for this player since the last full answer (lib/pulse.ts): skip the reads.
  // The client keeps its `since` for the next poll, and only asks for this (q=1) once it has one.
  if (canSkipSync({ quiet: sp.get("q") === "1", since: since.getTime(), pulseAt: u.pulseAt, alertsMade: 0 })) {
    const [cfg] = await Promise.all([settingsVersion(), seen]);
    return { now: now.getTime(), same: true, cfg };
  }

  // Everything in one round trip (one poll per player every few seconds: latency and connections add up).
  const [events, myShop] = await Promise.all([
    prisma.eventParticipant.findMany({ where: { userId: u.id }, select: { eventId: true } }),
    prisma.shop.findUnique({ where: { ownerId: u.id }, select: { id: true } }),
  ]);
  const [notifications, unread, inbox, ring, cfg] = await Promise.all([
    prisma.notification.findMany({ where: { userId: u.id, createdAt: { gt: since } }, orderBy: { createdAt: "asc" }, take: 20, select: { id: true, kind: true, tag: true, title: true, body: true, link: true } }),
    // Private rooms only (DMs + my events) count toward the unread badge (Message @@index([createdAt]): only the last seconds are read).
    prisma.message.count({
      where: {
        createdAt: { gt: since },
        authorId: { not: u.id },
        OR: [
          { room: { startsWith: "dm:", contains: u.id } },
          { room: { in: events.map((e) => `event:${e.eventId}`) } },
          // Shop chats: mine as a buyer ("shop:<shop>:<me>"), and every buyer's when I run the shop.
          { room: { startsWith: "shop:", endsWith: `:${u.id}` } },
          ...(myShop ? [{ room: { startsWith: `shop:${myShop.id}:` } }] : []),
        ],
      },
    }),
    prisma.notification.count({ where: inboxUnread(u.id) }),
    // A crew member ringing this player right now.
    prisma.call.findFirst({
      where: { calleeId: u.id, status: "RINGING", createdAt: { gt: new Date(now.getTime() - RING_MS) } },
      orderBy: { createdAt: "desc" },
      select: { id: true, video: true, caller: { select: { id: true, username: true, avatar: true } } },
    }),
    settingsVersion(),
    seen,
  ]);
  // cfg: the admin settings' version — a client that sees it change reloads them (/api/me), so a save reaches every open game in seconds.
  return { now: now.getTime(), notifications, unread, inbox, call: ring && { id: ring.id, video: ring.video, peer: ring.caller }, cfg };
});
