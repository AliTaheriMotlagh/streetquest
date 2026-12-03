// Meet new people (rules: lib/meet.ts): profiles, browsing, likes, matches, block and report.
// A match is an accepted Friendship, so chat, calls and the friends list work as for any friend; unmatching or
// blocking ends it. Blocks and reports share the video chat's VchatBlock (a block anywhere hides both ways
// everywhere; reports count towards the same 24-hour lock-out). Never sent: exact positions, birth years, photos of
// someone who hid their profile.
import { prisma } from "../lib/db";
import { t } from "../lib/i18n";
import { ageOf, coarse, kmBetween, NEAR_KM, PAGE, rankCandidates, sharedInterests, shownKm, type CleanProfile } from "../lib/meet";
import { notify } from "./hub";
import { HttpError } from "./http";
import { vchatBan } from "./vchat";

export type MeetCard = { id: string; name: string; age: number; city: string; bio: string; interests: string[]; shared: string[]; looking: string; km: number | null; photo: string | null; likedMe: boolean };
export type MyProfile = { name: string; birthYear: number; city: string; bio: string; interests: string[]; looking: string; on: boolean; photo: string | null };

const photoUrl = (userId: string, at: Date | null) => (at ? `/api/meet/photo/${userId}?v=${at.getTime()}` : null);

export async function myProfile(userId: string): Promise<MyProfile | null> {
  const p = await prisma.meetProfile.findUnique({ where: { userId }, select: { name: true, birthYear: true, city: true, bio: true, interests: true, looking: true, on: true, photoAt: true } });
  return p && { name: p.name, birthYear: p.birthYear, city: p.city, bio: p.bio, interests: p.interests, looking: p.looking, on: p.on, photo: photoUrl(userId, p.photoAt) };
}

/** Save the card (position rounded to ~1 km from the last known one); a photo replaces the old one, null removes it. */
export async function saveProfile(user: { id: string; lastLat: number | null; lastLng: number | null }, p: CleanProfile, photo?: { bytes: Buffer; type: string } | null) {
  const pic = photo === undefined ? {} : photo ? { photo: new Uint8Array(photo.bytes), photoType: photo.type, photoAt: new Date() } : { photo: null, photoType: null, photoAt: null };
  const where = { lat: coarse(user.lastLat), lng: coarse(user.lastLng) };
  await prisma.meetProfile.upsert({ where: { userId: user.id }, create: { userId: user.id, ...p, ...where, ...pic }, update: { ...p, ...where, ...pic } });
  return myProfile(user.id);
}

export const setVisible = (userId: string, on: boolean) => prisma.meetProfile.updateMany({ where: { userId }, data: { on } });

/** Everyone this person never wants to see, or who never wants to see them (blocks either way). */
async function blockedEither(me: string): Promise<Set<string>> {
  const rows = await prisma.vchatBlock.findMany({ where: { OR: [{ userId: me }, { blockedId: me }] }, select: { userId: true, blockedId: true } });
  return new Set(rows.map((r) => (r.userId === me ? r.blockedId : r.userId)));
}

/**
 * People to look at: visible, 18+ (only 18+ can save a card), not me, not answered yet, no block either way, not
 * banned; near = within NEAR_KM of my rounded position. Ranked (lib/meet.ts rankCandidates), PAGE at a time.
 */
export async function browse(me: string, near: boolean): Promise<{ people: MeetCard[]; total: number }> {
  const mine = await prisma.meetProfile.findUnique({ where: { userId: me } });
  if (!mine) throw new HttpError(400, t("Make your card first"));
  const [answered, blocked] = await Promise.all([prisma.meetLike.findMany({ where: { fromId: me }, select: { toId: true } }), blockedEither(me)]);
  const skip = new Set([me, ...answered.map((a) => a.toId), ...blocked]);
  const box = near && mine.lat != null && mine.lng != null ? { lat: { gte: mine.lat - NEAR_KM / 111, lte: mine.lat + NEAR_KM / 111 }, lng: { gte: mine.lng - NEAR_KM / 80, lte: mine.lng + NEAR_KM / 80 } } : {};
  const rows = await prisma.meetProfile.findMany({
    where: { on: true, ...box, user: { banned: false } },
    select: { userId: true, name: true, birthYear: true, city: true, bio: true, interests: true, looking: true, lat: true, lng: true, photoAt: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 500,
  });
  const likedMe = new Set((await prisma.meetLike.findMany({ where: { toId: me, kind: "like" }, select: { fromId: true } })).map((l) => l.fromId));
  const pool = rows
    .filter((r) => !skip.has(r.userId))
    .filter((r) => !near || (kmBetween(mine, r) ?? Infinity) <= NEAR_KM)
    .map((r) => ({ ...r, updatedAt: r.updatedAt.getTime(), likedMe: likedMe.has(r.userId), hasPhoto: !!r.photoAt }));
  const ranked = rankCandidates(mine, pool).slice(0, PAGE);
  return {
    total: pool.length,
    people: ranked.map((r) => ({
      id: r.userId, name: r.name, age: ageOf(r.birthYear), city: r.city, bio: r.bio, interests: r.interests, shared: sharedInterests(r.interests, mine.interests),
      looking: r.looking, km: shownKm(kmBetween(mine, r)), photo: photoUrl(r.userId, r.photoAt), likedMe: r.likedMe,
    })),
  };
}

async function befriend(a: string, b: string) {
  const f = await prisma.friendship.findFirst({ where: { OR: [{ requesterId: a, addresseeId: b }, { requesterId: b, addresseeId: a }] } });
  if (f) await prisma.friendship.update({ where: { id: f.id }, data: { status: "ACCEPTED" } });
  else await prisma.friendship.create({ data: { requesterId: a, addresseeId: b, status: "ACCEPTED" } });
}

/** Like or pass. Two likes = a match: they become friends (chat, calls) and both hear about it. */
export async function answer(me: string, to: string, kind: "like" | "pass"): Promise<{ match: boolean }> {
  if (me === to) throw new HttpError(400, t("That's you"));
  const [them, mine] = await Promise.all([
    prisma.meetProfile.findUnique({ where: { userId: to }, select: { on: true, name: true } }),
    prisma.meetProfile.findUnique({ where: { userId: me }, select: { name: true } }),
  ]);
  if (!them?.on || !mine) throw new HttpError(404, t("Not found"));
  if ((await blockedEither(me)).has(to)) throw new HttpError(404, t("Not found"));
  await prisma.meetLike.upsert({ where: { fromId_toId: { fromId: me, toId: to } }, create: { fromId: me, toId: to, kind }, update: { kind } });
  if (kind !== "like") return { match: false };
  const back = await prisma.meetLike.findUnique({ where: { fromId_toId: { fromId: to, toId: me } } });
  if (back?.kind !== "like") return { match: false };
  await befriend(me, to);
  await Promise.all([
    notify(to, () => ({ kind: "social", link: "meet", title: t("💞 It's a match!"), body: t("You and {name} like each other — say hello", { name: mine.name }) })),
    notify(me, () => ({ kind: "social", link: "meet", title: t("💞 It's a match!"), body: t("You and {name} like each other — say hello", { name: them.name }) })),
  ]);
  return { match: true };
}

/** My matches (both liked), newest first, with their card's name and photo. */
export async function matches(me: string) {
  const mine = await prisma.meetLike.findMany({ where: { fromId: me, kind: "like" }, select: { toId: true, createdAt: true } });
  const back = await prisma.meetLike.findMany({ where: { toId: me, kind: "like", fromId: { in: mine.map((m) => m.toId) } }, select: { fromId: true, createdAt: true } });
  const blocked = await blockedEither(me);
  const ids = back.map((b) => b.fromId).filter((id) => !blocked.has(id));
  const cards = await prisma.meetProfile.findMany({ where: { userId: { in: ids } }, select: { userId: true, name: true, birthYear: true, photoAt: true, user: { select: { username: true, avatar: true } } } });
  const when = new Map([...mine.map((m) => [m.toId, m.createdAt] as const), ...back.map((b) => [b.fromId, b.createdAt] as const)].sort((a, b) => a[1].getTime() - b[1].getTime()));
  return cards
    .map((c) => ({ id: c.userId, name: c.name, age: ageOf(c.birthYear), photo: photoUrl(c.userId, c.photoAt), username: c.user.username, avatar: c.user.avatar, at: when.get(c.userId)?.getTime() ?? 0 }))
    .sort((a, b) => b.at - a.at);
}

/** Unmatch: my like becomes a pass, and the friendship the match made ends. */
export async function unmatch(me: string, other: string) {
  await prisma.meetLike.updateMany({ where: { fromId: me, toId: other }, data: { kind: "pass" } });
  await prisma.friendship.deleteMany({ where: { OR: [{ requesterId: me, addresseeId: other }, { requesterId: other, addresseeId: me }] } });
}

/** Block (with a reason: report) — never shown to each other again here or in video chat; any match ends. */
export async function block(me: string, other: string, reason: string | null) {
  if (me === other) throw new HttpError(400, t("That's you"));
  const r = reason ? `report:${reason}` : "block";
  await prisma.vchatBlock.upsert({ where: { userId_blockedId: { userId: me, blockedId: other } }, create: { userId: me, blockedId: other, reason: r }, update: { reason: r } });
  if (reason) console.warn("[meet-report]", JSON.stringify({ by: me, user: other, reason }));
  await unmatch(me, other);
}

/** Someone several people reported lately can't browse or like (the video chat's rule). */
export async function meetLockedUntil(userId: string) {
  return vchatBan(userId);
}

/** A card's photo, for signed-in people, unless its owner hid the card or blocked the viewer. */
export async function cardPhoto(viewer: string, owner: string) {
  const p = await prisma.meetProfile.findUnique({ where: { userId: owner }, select: { on: true, photo: true, photoType: true } });
  if (!p?.photo || !p.photoType) return null;
  if (viewer !== owner && (!p.on || (await blockedEither(viewer)).has(owner))) return null;
  return { bytes: p.photo, type: p.photoType };
}
