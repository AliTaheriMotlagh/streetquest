// Daily housekeeping (Vercel Cron, see vercel.json). Deletes only data the game no
// longer reads, so tables stay small and queries stay fast. Claims are kept: they
// drive achievements. Protected by CRON_SECRET (Vercel sends it as a Bearer token).
import { prisma } from "@/lib/db";
import { route, HttpError } from "@/server/http";
import { expireRides } from "@/server/rides";
import { drawDue } from "@/server/lottery";
import { shopHousekeeping } from "@/server/shops";
import { dropOldTickets } from "@/server/tickets";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";
const days = (n: number) => new Date(Date.now() - n * 86_400_000);

export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, t("Unauthorized"));
  const [notifications, lobbies, pings, waves, matches, strikes, locks, calls, arenaRooms] = await Promise.all([
    prisma.notification.deleteMany({ where: { createdAt: { lt: days(14) } } }),
    prisma.lobby.deleteMany({ where: { createdAt: { lt: days(1) } } }), // players cascade
    prisma.ping.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    prisma.wave.deleteMany({ where: { resolvedAt: { lt: days(7) } } }),
    prisma.match.deleteMany({ where: { status: "ENDED", createdAt: { lt: days(7) } } }),
    // Superweapon charge only looks back a few hours, so week-old launches are safe to drop.
    prisma.superstrike.deleteMany({ where: { launchAt: { lt: days(7) } } }),
    // Action locks left behind by requests that were killed mid-flight.
    prisma.actionLock.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    // Call handshakes are useless once the call is over (signals cascade).
    prisma.call.deleteMany({ where: { createdAt: { lt: days(1) } } }),
    // Street Arena matches whose host's browser went quiet (peers and messages cascade).
    prisma.arenaRoom.deleteMany({ where: { hostAt: { lt: new Date(Date.now() - 3600_000) } } }),
  ]);
  // Street combat is gone, so nobody can collect a bounty any more: refund every open one.
  let refunded = 0;
  for (const b of await prisma.bounty.findMany({ where: { claimedAt: null }, take: 500 })) {
    if ((await prisma.bounty.deleteMany({ where: { id: b.id, claimedAt: null } })).count) {
      await prisma.user.update({ where: { id: b.posterId }, data: { coins: { increment: b.amount } } });
      refunded++;
    }
  }
  // Lotteries nobody looked at after their draw time, and ride requests nobody took.
  await drawDue();
  const ridesExpired = await expireRides();
  // Shop orders nobody handed over in time are refunded; owners hear their shop is closing.
  const shops = await shopHousekeeping();
  // Tickets that ended two days ago (My tickets lists them greyed until then).
  const tickets = await dropOldTickets();
  return { refunded, ridesExpired, shops, deleted: { tickets: tickets.count, notifications: notifications.count, lobbies: lobbies.count, pings: pings.count, waves: waves.count, matches: matches.count, strikes: strikes.count, locks: locks.count, calls: calls.count, arenaRooms: arenaRooms.count } };
});
