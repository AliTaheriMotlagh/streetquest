// Store reviews (rules: lib/reviews.ts). One PlaceReview per player per place; helpful marks and reports are their own
// rows so each player counts once. The place's owner — a player's own shop ("shop:<id>"), or a business on the game
// that is that OSM place, Snappfood restaurant or Torob shop — can answer, and is told when someone reviews it.
import { prisma } from "../lib/db";
import { t } from "../lib/i18n";
import { dislikeKey } from "../lib/siktir";
import { snappfoodCode, torobShopId } from "../lib/localData";
import { cleanReply, cleanReview, ratingSummary, REVIEW_LIMITS, reviewAllowed, sortReviews, type ReviewReport, type ReviewSort } from "../lib/reviews";
import { HttpError } from "./http";
import { notify } from "./hub";

export type PlaceRef = { placeKey: string | null; lat: number; lng: number };
export type ReviewOut = {
  id: string;
  name: string;
  avatar: string;
  stars: number;
  body: string;
  reply: string;
  replyAt: number | null;
  createdAt: number;
  edited: boolean;
  helpful: number;
  votedByMe: boolean;
  mine: boolean;
};

const keyOf = (p: PlaceRef) => dislikeKey(p.placeKey, p);

/** Players who run this place on the game (their shop, or a business that is this place). */
export async function ownersOf(full: string): Promise<string[]> {
  if (!full.startsWith("p:")) return []; // a bare spot has no owner
  const key = full.slice(2);
  if (key.startsWith("shop:")) {
    const s = await prisma.shop.findUnique({ where: { id: key.slice(5) }, select: { ownerId: true } }).catch(() => null);
    return s ? [s.ownerId] : [];
  }
  const torob = /^torob:(\d+)$/.exec(key)?.[1];
  const biz = await prisma.business
    .findMany({
      where: torob ? { torob: { contains: `/shop/${torob}` } } : /^[nwr]\d+$/.test(key) ? { osmId: key } : /^[0-9a-z]{6}$/.test(key) ? { snappfood: { contains: key, mode: "insensitive" } } : { id: "-" },
      select: { ownerId: true, snappfood: true, torob: true, osmId: true },
      take: 5,
    })
    .catch(() => []);
  // The `contains` above is a first cut; keep only the exact match.
  return biz
    .filter((b) => (torob ? torobShopId(b.torob) === Number(torob) : b.osmId === key || snappfoodCode(b.snappfood) === key))
    .map((b) => b.ownerId);
}

/** A place's reviews: the summary, a page of them in the asked order, mine, and whether I may answer them. */
export async function placeReviews(userId: string | null, p: PlaceRef, sort: ReviewSort = "helpful", page = 0) {
  const key = keyOf(p);
  const rows = await prisma.placeReview.findMany({
    where: { key, hidden: false },
    select: { id: true, userId: true, stars: true, body: true, reply: true, replyAt: true, helpful: true, createdAt: true, updatedAt: true, user: { select: { username: true, avatar: true } } },
    take: 500,
  });
  const summary = ratingSummary(rows.map((r) => r.stars));
  const flat = rows.map((r) => ({ ...r, createdAt: r.createdAt.getTime() }));
  const ordered = sortReviews(flat, sort);
  const slice = ordered.slice(page * REVIEW_LIMITS.page, (page + 1) * REVIEW_LIMITS.page);
  const voted = userId && slice.length ? new Set((await prisma.placeReviewVote.findMany({ where: { userId, reviewId: { in: slice.map((r) => r.id) } }, select: { reviewId: true } })).map((v) => v.reviewId)) : new Set<string>();
  const reviews: ReviewOut[] = slice.map((r) => ({
    id: r.id,
    name: r.user.username,
    avatar: r.user.avatar,
    stars: r.stars,
    body: r.body,
    reply: r.reply,
    replyAt: r.replyAt?.getTime() ?? null,
    createdAt: r.createdAt,
    edited: r.updatedAt.getTime() - r.createdAt > 60_000 && !r.replyAt,
    helpful: r.helpful,
    votedByMe: voted.has(r.id),
    mine: r.userId === userId,
  }));
  const mineRow = userId ? await prisma.placeReview.findUnique({ where: { userId_key: { userId, key } }, select: { id: true, stars: true, body: true, hidden: true } }) : null;
  const owners = userId ? await ownersOf(key) : [];
  return { key, summary, reviews, more: ordered.length > (page + 1) * REVIEW_LIMITS.page, mine: mineRow, canReply: !!userId && owners.includes(userId) };
}

/** Write, or change, my review of a place. A new one counts against the day's limit; the owner hears about it. */
export async function saveReview(userId: string, p: PlaceRef & { placeName?: string; stars: unknown; body?: unknown }) {
  const c = cleanReview(p);
  if ("error" in c) throw new HttpError(400, c.error);
  const key = keyOf(p);
  const where = { userId_key: { userId, key } };
  const old = await prisma.placeReview.findUnique({ where, select: { id: true } });
  if (!old) {
    const recent = await prisma.placeReview.findMany({ where: { userId, createdAt: { gt: new Date(Date.now() - 86_400_000) } }, select: { createdAt: true } });
    const ok = reviewAllowed(recent.map((r) => r.createdAt.getTime()));
    if (!ok.ok) throw new HttpError(429, ok.error);
    const owners = await ownersOf(key);
    if (owners.includes(userId)) throw new HttpError(403, t("You can't review your own place — answer reviews instead"));
  }
  const d = c.ok;
  await prisma.placeReview.upsert({
    where,
    create: { userId, key, placeName: d.placeName, lat: p.lat, lng: p.lng, stars: d.stars, body: d.body },
    // `hidden` stays as an admin set it: an edit can't bring a hidden review back.
    update: { stars: d.stars, body: d.body, placeName: d.placeName || undefined },
  });
  if (!old) {
    const name = d.placeName;
    for (const o of await ownersOf(key)) void notify(o, () => ({ kind: "social", title: t("⭐ New review: {n} stars", { n: d.stars }), body: name ? t("On {place} — tap to read and answer it", { place: name }) : undefined, link: "store" }));
  }
  return placeReviews(userId, p);
}

export async function deleteReview(userId: string, p: PlaceRef) {
  await prisma.placeReview.deleteMany({ where: { userId, key: keyOf(p) } });
  return placeReviews(userId, p);
}

/** Mark a review helpful, or take the mark back. Not my own. */
export async function voteReview(userId: string, id: string) {
  const r = await prisma.placeReview.findUnique({ where: { id }, select: { userId: true } });
  if (!r) throw new HttpError(404, t("That review is gone"));
  if (r.userId === userId) throw new HttpError(400, t("That's your own review"));
  const had = await prisma.placeReviewVote.findUnique({ where: { reviewId_userId: { reviewId: id, userId } } });
  if (had) {
    await prisma.$transaction([prisma.placeReviewVote.delete({ where: { reviewId_userId: { reviewId: id, userId } } }), prisma.placeReview.update({ where: { id }, data: { helpful: { decrement: 1 } } })]);
  } else {
    await prisma.$transaction([prisma.placeReviewVote.create({ data: { reviewId: id, userId } }), prisma.placeReview.update({ where: { id }, data: { helpful: { increment: 1 } } })]);
  }
  const n = await prisma.placeReview.findUnique({ where: { id }, select: { helpful: true } });
  return { id, helpful: Math.max(0, n?.helpful ?? 0), votedByMe: !had };
}

/** Report a review; enough reports hide it until an admin decides. */
export async function reportReview(userId: string, id: string, reason: ReviewReport) {
  const r = await prisma.placeReview.findUnique({ where: { id }, select: { userId: true } });
  if (!r) throw new HttpError(404, t("That review is gone"));
  if (r.userId === userId) throw new HttpError(400, t("That's your own review"));
  const had = await prisma.placeReviewReport.findUnique({ where: { reviewId_userId: { reviewId: id, userId } } });
  if (!had) {
    await prisma.placeReviewReport.create({ data: { reviewId: id, userId, reason } });
    const n = await prisma.placeReview.update({ where: { id }, data: { reports: { increment: 1 } }, select: { reports: true } });
    if (n.reports >= REVIEW_LIMITS.hideAfter) await prisma.placeReview.update({ where: { id }, data: { hidden: true } });
  }
  return { ok: true };
}

/** The place's owner answers a review (an empty answer takes it back). */
export async function replyReview(userId: string, id: string, text: unknown) {
  const c = cleanReply(text);
  if ("error" in c) throw new HttpError(400, c.error);
  const r = await prisma.placeReview.findUnique({ where: { id }, select: { key: true, userId: true, placeName: true } });
  if (!r) throw new HttpError(404, t("That review is gone"));
  if (!(await ownersOf(r.key)).includes(userId)) throw new HttpError(403, t("Only the place's owner can answer"));
  await prisma.placeReview.update({ where: { id }, data: { reply: c.ok, replyAt: c.ok ? new Date() : null } });
  if (c.ok) void notify(r.userId, () => ({ kind: "social", title: t("💬 The owner answered your review"), body: r.placeName || undefined }));
  return { id, reply: c.ok, replyAt: c.ok ? Date.now() : null };
}

/** A shop's public page: its rating and newest reviews with words (for the page and its structured data). */
export async function shopReviews(shopId: string) {
  const rows = await prisma.placeReview.findMany({
    where: { key: dislikeKey(`shop:${shopId}`, { lat: 0, lng: 0 }), hidden: false },
    select: { stars: true, body: true, reply: true, createdAt: true, user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return {
    summary: ratingSummary(rows.map((r) => r.stars)),
    reviews: rows.filter((r) => r.body).slice(0, 10).map((r) => ({ stars: r.stars, body: r.body, reply: r.reply, author: r.user.username, createdAt: r.createdAt.getTime() })),
  };
}

// ---------------------------------------------------------------- admin
/** Reported or hidden reviews first, then the newest; `q` searches the place and the words. */
export async function adminReviews(q: string) {
  const where = q ? { OR: [{ placeName: { contains: q, mode: "insensitive" as const } }, { body: { contains: q, mode: "insensitive" as const } }] } : {};
  const rows = await prisma.placeReview.findMany({
    where,
    orderBy: [{ reports: "desc" }, { createdAt: "desc" }],
    take: 100,
    select: { id: true, key: true, placeName: true, stars: true, body: true, reply: true, reports: true, hidden: true, createdAt: true, user: { select: { username: true } }, flags: { select: { reason: true } } },
  });
  return rows.map((r) => ({ ...r, createdAt: r.createdAt.getTime(), user: r.user.username, reasons: [...new Set(r.flags.map((f) => f.reason))], flags: undefined }));
}

export async function adminReviewAction(id: string, action: "hide" | "unhide" | "delete") {
  if (action === "delete") await prisma.placeReview.delete({ where: { id } });
  else await prisma.placeReview.update({ where: { id }, data: action === "hide" ? { hidden: true } : { hidden: false, reports: 0 } });
  return { ok: true };
}
