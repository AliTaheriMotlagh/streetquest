// Store reviews (lib/reviews.ts, server/reviews.ts).
//   GET ?placeKey=<id>&lat&lng[&sort=helpful|newest|high|low][&page]   a place's rating, a page of reviews, mine, canReply
//   POST {placeKey?, lat, lng, placeName?, stars, body?}               write or change my review
//   POST {vote: <reviewId>}                                            mark helpful / take the mark back
//   POST {report: <reviewId>, reason}                                  report a review (three hide it)
//   POST {reply: <reviewId>, text}                                     the owner answers ("" takes it back)
//   DELETE ?placeKey&lat&lng                                           delete my review
import { z } from "zod";
import { currentUser, requireUser } from "@/server/auth";
import { actionRoute, body, route } from "@/server/http";
import { deleteReview, placeReviews, replyReview, reportReview, saveReview, voteReview } from "@/server/reviews";
import { REVIEW_LIMITS, REVIEW_REPORTS, REVIEW_SORTS } from "@/lib/reviews";

const num = z.coerce.number().finite();
const Place = z.object({ placeKey: z.string().trim().max(60).nullish(), lat: num.min(-90).max(90), lng: num.min(-180).max(180) });
const Query = Place.extend({ sort: z.enum(REVIEW_SORTS).default("helpful"), page: z.coerce.number().int().min(0).max(50).default(0) });

export const GET = route(async (req) => {
  const u = await currentUser();
  const q = Query.parse(Object.fromEntries(new URL(req.url).searchParams));
  return placeReviews(u?.id ?? null, { placeKey: q.placeKey ?? null, lat: q.lat, lng: q.lng }, q.sort, q.page);
});

const Write = z.object({
  placeKey: z.string().trim().max(60).nullish(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  placeName: z.string().max(400).optional(),
  stars: z.number().int().min(1).max(5),
  body: z.string().max(REVIEW_LIMITS.body * 2).optional(),
});
const Act = z.union([
  z.object({ vote: z.string().min(1).max(40) }),
  z.object({ report: z.string().min(1).max(40), reason: z.enum(REVIEW_REPORTS) }),
  z.object({ reply: z.string().min(1).max(40), text: z.string().max(REVIEW_LIMITS.reply * 2) }),
  Write,
]);

export const POST = actionRoute(async (req) => {
  const u = await requireUser();
  const d = await body(req, Act);
  if ("vote" in d) return voteReview(u.id, d.vote);
  if ("report" in d) return reportReview(u.id, d.report, d.reason);
  if ("reply" in d) return replyReview(u.id, d.reply, d.text);
  return saveReview(u.id, { ...d, placeKey: d.placeKey ?? null });
});

export const DELETE = actionRoute(async (req) => {
  const u = await requireUser();
  const q = Place.parse(Object.fromEntries(new URL(req.url).searchParams));
  return deleteReview(u.id, { placeKey: q.placeKey ?? null, lat: q.lat, lng: q.lng });
});
