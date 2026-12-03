// Random video chat: the waiting queue, matching two strangers, and reports (rules: lib/vchat.ts).
// A match is a Call row (random=true) created ACTIVE: from there both phones run the ordinary 1:1
// call's WebRTC session over /api/calls (signals, staleness, ending — "skip" is just an end reason).
import { prisma } from "../lib/db";
import { bannedUntil, kmBetween, nearEnough, nearLabel, QUEUE_STALE_MS, REMATCH_MS, REPORT_WINDOW_MS } from "../lib/vchat";
import { endCall, iceServers } from "./calls";

type Q = { userId: string; near: boolean; lat: number | null; lng: number | null; lang: string | null; since: Date };
export type VchatPeer = { id: string; username: string; avatar: string; near: "near" | null };
export type VchatState =
  | { state: "waiting"; waiting: number; chatting: number }
  | { state: "idle"; waiting: number; chatting: number }
  | { state: "matched"; callId: string; role: "caller" | "callee"; peer: VchatPeer; iceServers: RTCIceServer[] };

/** Until when this person is kept out of video chat (reports from different people), or null. */
export async function vchatBan(userId: string) {
  const reps = await prisma.vchatBlock.findMany({ where: { blockedId: userId, reason: { startsWith: "report" }, createdAt: { gt: new Date(Date.now() - REPORT_WINDOW_MS) } }, select: { createdAt: true } });
  return bannedUntil(reps.map((r) => r.createdAt));
}

/** How many are looking right now, and how many are in a chat. */
async function counts() {
  const [waiting, live] = await Promise.all([
    prisma.vchatQueue.count({ where: { seenAt: { gt: new Date(Date.now() - QUEUE_STALE_MS) } } }),
    prisma.call.count({ where: { random: true, status: "ACTIVE", calleeSeen: { gt: new Date(Date.now() - 25_000) } } }),
  ]);
  return { waiting, chatting: live * 2 };
}

/**
 * Pair this waiting person with someone else waiting, atomically: both queue rows are locked (others
 * matching at the same moment skip them), the oldest suitable one wins — same language first — and
 * both rows go as the call is made. Never someone blocked either way or met in the last REMATCH_MS.
 */
async function tryMatch(me: string): Promise<{ callId: string; peerId: string; km: number | null } | null> {
  return prisma.$transaction(async (tx) => {
    const mine = await tx.$queryRaw<Q[]>`SELECT "userId", near, lat, lng, lang, since FROM "VchatQueue" WHERE "userId" = ${me} FOR UPDATE SKIP LOCKED`;
    const m = mine[0];
    if (!m) return null;
    const fresh = new Date(Date.now() - QUEUE_STALE_MS), recent = new Date(Date.now() - REMATCH_MS);
    const cands = await tx.$queryRaw<Q[]>`
      SELECT q."userId", q.near, q.lat, q.lng, q.lang, q.since FROM "VchatQueue" q
      WHERE q."userId" <> ${me} AND q."seenAt" > ${fresh}
        AND NOT EXISTS (SELECT 1 FROM "VchatBlock" b WHERE (b."userId" = ${me} AND b."blockedId" = q."userId") OR (b."userId" = q."userId" AND b."blockedId" = ${me}))
        AND NOT EXISTS (SELECT 1 FROM "Call" c WHERE c.random AND c."createdAt" > ${recent}
          AND ((c."callerId" = ${me} AND c."calleeId" = q."userId") OR (c."callerId" = q."userId" AND c."calleeId" = ${me})))
      ORDER BY (q.lang IS NOT DISTINCT FROM ${m.lang}) DESC, q.since ASC
      LIMIT 25
      FOR UPDATE OF q SKIP LOCKED`;
    const peer = cands.find((c) => nearEnough(m, c));
    if (!peer) return null;
    await tx.vchatQueue.deleteMany({ where: { userId: { in: [me, peer.userId] } } });
    const call = await tx.call.create({ data: { callerId: me, calleeId: peer.userId, video: true, random: true, status: "ACTIVE", answeredAt: new Date() } });
    return { callId: call.id, peerId: peer.userId, km: kmBetween(m, peer) };
  });
}

async function matched(callId: string, me: string, peerId: string, km?: number | null): Promise<VchatState> {
  const [peer, self] = await Promise.all([
    prisma.user.findUnique({ where: { id: peerId }, select: { id: true, username: true, avatar: true, lastLat: true, lastLng: true } }),
    km === undefined ? prisma.user.findUnique({ where: { id: me }, select: { lastLat: true, lastLng: true } }) : null,
  ]);
  const dist = km !== undefined ? km : kmBetween({ lat: self?.lastLat ?? null, lng: self?.lastLng ?? null }, { lat: peer?.lastLat ?? null, lng: peer?.lastLng ?? null });
  const c = await prisma.call.findUnique({ where: { id: callId }, select: { callerId: true } });
  return {
    state: "matched",
    callId,
    role: c?.callerId === me ? "caller" : "callee",
    peer: { id: peerId, username: peer?.username ?? "?", avatar: peer?.avatar ?? "🙂", near: nearLabel(dist) },
    iceServers: await iceServers(me),
  };
}

/** Start (or keep) looking. Ends this person's previous random chat; their position and language ride along for matching. */
export async function vchatJoin(user: { id: string; lastLat: number | null; lastLng: number | null }, near: boolean, lang: string | null): Promise<VchatState> {
  const prev = await prisma.call.findMany({ where: { random: true, status: "ACTIVE", OR: [{ callerId: user.id }, { calleeId: user.id }] } });
  for (const c of prev) await endCall(c, "skip");
  const at = { near, lat: user.lastLat, lng: user.lastLng, lang, seenAt: new Date() };
  await prisma.vchatQueue.upsert({ where: { userId: user.id }, create: { userId: user.id, ...at }, update: { ...at, since: new Date() } });
  // Now and then, rows of phones long gone.
  if (Math.random() < 0.05) await prisma.vchatQueue.deleteMany({ where: { seenAt: { lt: new Date(Date.now() - 3600_000) } } }).catch(() => {});
  return vchatPoll(user.id);
}

/** A waiting phone's poll: matched (as either side), still waiting, or idle (not in the queue, no chat). */
export async function vchatPoll(me: string): Promise<VchatState> {
  const q = await prisma.vchatQueue.findUnique({ where: { userId: me }, select: { userId: true } });
  if (q) {
    await prisma.vchatQueue.update({ where: { userId: me }, data: { seenAt: new Date() } }).catch(() => {});
    const m = await tryMatch(me);
    if (m) return matched(m.callId, me, m.peerId, m.km);
  } else {
    // Someone else's poll matched me (or my own match's answer got lost on the way).
    const c = await prisma.call.findFirst({
      where: { random: true, status: "ACTIVE", OR: [{ callerId: me }, { calleeId: me }], createdAt: { gt: new Date(Date.now() - 60_000) } },
      orderBy: { createdAt: "desc" },
    });
    if (c) return matched(c.id, me, c.callerId === me ? c.calleeId : c.callerId);
  }
  return { state: q ? "waiting" : "idle", ...(await counts()) };
}

export async function vchatLeave(me: string) {
  await prisma.vchatQueue.deleteMany({ where: { userId: me } });
}

/** Block (and with a reason, report) the other side of a random chat, and end it. */
export async function vchatBlock(me: string, callId: string, reason: string | null) {
  const c = await prisma.call.findUnique({ where: { id: callId } });
  if (!c || !c.random || (c.callerId !== me && c.calleeId !== me)) return false;
  const other = c.callerId === me ? c.calleeId : c.callerId;
  const r = reason ? `report:${reason}` : "block";
  await prisma.vchatBlock.upsert({ where: { userId_blockedId: { userId: me, blockedId: other } }, create: { userId: me, blockedId: other, reason: r, callId }, update: { reason: r, callId } });
  if (reason) console.warn("[vchat-report]", JSON.stringify({ callId, by: me, user: other, reason }));
  await endCall(c, reason ? "report" : "skip");
  return true;
}
