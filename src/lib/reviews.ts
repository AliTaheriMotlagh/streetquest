// Store reviews (pure; tests/reviews.test.ts): stars 1–5 and a few words on any place on the map — a Snappfood
// restaurant, a Torob shop, an OpenStreetMap store, a player's own shop. One review per player per place (writing
// again edits it); its owner can answer once (and edit the answer). Everyone can mark a review helpful; three reports
// hide it until an admin looks. Server: server/reviews.ts, /api/reviews; UI: components/game/PlaceReviews.tsx; public
// shop pages (/s/<id>) show them and put the rating in the page's structured data (reviewsLd).
//
// Keys are the same as Siktir's (lib/siktir.ts dislikeKey): the store's id ("torob:123", a Snappfood code, an OSM
// "n123", "shop:<id>"), or the spot rounded to ~11 m for a place without one.
import { msg } from "./i18n";
import { fold } from "./stores/moderation";

export const REVIEW_LIMITS = {
  body: 1000,
  reply: 600,
  name: 120,
  /** New reviews a player may write in a day (edits are free). */
  perDay: 15,
  /** Reports that hide a review until an admin looks. */
  hideAfter: 3,
  /** Reviews a page. */
  page: 10,
} as const;

export const REVIEW_SORTS = ["helpful", "newest", "high", "low"] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];
export const SORT_LABEL: Record<ReviewSort, string> = {
  helpful: msg("Most helpful"),
  newest: msg("Newest"),
  high: msg("Highest"),
  low: msg("Lowest"),
};

export const REVIEW_REPORTS = ["spam", "offensive", "fake", "personal", "notHere", "other"] as const;
export type ReviewReport = (typeof REVIEW_REPORTS)[number];
export const REPORT_LABEL: Record<ReviewReport, string> = {
  spam: msg("Spam or an ad"),
  offensive: msg("Rude or hateful"),
  fake: msg("Fake — didn't go there"),
  personal: msg("Someone's private details"),
  notHere: msg("Not about this place"),
  other: msg("Something else"),
};

/** Words for each star, shown while picking. */
export const STAR_WORD = ["", msg("Terrible"), msg("Poor"), msg("OK"), msg("Good"), msg("Excellent")] as const;

/** Links, handles and phone numbers: a review is for the place, not a way to send people elsewhere. */
const LINK = /https?:\/\/|www\.|\.(ir|com|net|org|me|io)\b|t\.me\/|wa\.me\/|@[a-z0-9_.]{4,}/i;
const PHONE = /(\+?98|0)?9\d{9}\b|\b0\d{2,3}[ -]?\d{7,8}\b|\+\d{10,14}/;
/** Slurs and the worst insults (folded, whole words). Mild words ("bad", "بد") are fine: it's a review. */
const ABUSE = /(^|\s)(کیر|کس ?کش|کسکش|جنده|حرومزاده|حرامزاده|مادرجنده|کونی|گاییدم|fuck(er|ing)?|motherfucker|cunt|bitch|whore|nigg(er|a))(\s|$)/;

export type ReviewIn = { stars: unknown; body?: unknown; placeName?: unknown };
export type ReviewClean = { stars: number; body: string; placeName: string };

/** Whitespace tidied: no runs of blank lines or spaces, trimmed. */
export const tidy = (s: string, max: number) =>
  s
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

/** Why a text can't go up (null: it can). */
export function textProblem(text: string): string | null {
  const f = fold(text);
  if (LINK.test(f)) return msg("Leave links and usernames out — a review is about the place");
  if (PHONE.test(f)) return msg("Leave phone numbers out of a review");
  if (ABUSE.test(f)) return msg("Please say it without insults");
  if (text.length >= 12 && /^(.)\1+$/.test(text.replace(/\s/g, ""))) return msg("Write a few real words, or just leave the stars");
  return null;
}

export function cleanReview(i: ReviewIn): { error: string } | { ok: ReviewClean } {
  const stars = Number(i.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { error: msg("Pick 1 to 5 stars") };
  const body = tidy(typeof i.body === "string" ? i.body : "", REVIEW_LIMITS.body);
  const bad = body ? textProblem(body) : null;
  if (bad) return { error: bad };
  return { ok: { stars, body, placeName: tidy(typeof i.placeName === "string" ? i.placeName : "", REVIEW_LIMITS.name) } };
}

export function cleanReply(text: unknown): { error: string } | { ok: string } {
  const body = tidy(typeof text === "string" ? text : "", REVIEW_LIMITS.reply);
  const bad = body ? textProblem(body) : null;
  return bad ? { error: bad } : { ok: body };
}

/** May a player write another new review now? (`times`: when they wrote their recent ones, ms). */
export function reviewAllowed(times: number[], now = Date.now()): { ok: true } | { ok: false; error: string } {
  const day = times.filter((t) => now - t < 86_400_000).length;
  return day >= REVIEW_LIMITS.perDay ? { ok: false, error: msg("That's a lot of reviews for one day — try again tomorrow") } : { ok: true };
}

export type RatingSummary = { count: number; avg: number; /** How many gave 1…5 stars (index 0 = 1 star). */ dist: [number, number, number, number, number] };

export function ratingSummary(stars: number[]): RatingSummary {
  const dist: RatingSummary["dist"] = [0, 0, 0, 0, 0];
  let sum = 0;
  for (const s of stars) if (s >= 1 && s <= 5) (dist[Math.round(s) - 1]++, (sum += Math.round(s)));
  const count = dist.reduce((a, b) => a + b, 0);
  return { count, avg: count ? Math.round((sum / count) * 10) / 10 : 0, dist };
}

/** The share of each star row, 0–100 (for the bars), rounded. */
export const distShare = (s: RatingSummary) => s.dist.map((n) => (s.count ? Math.round((n / s.count) * 100) : 0));

export type ReviewRow = { id: string; stars: number; body: string; helpful: number; createdAt: number };

/**
 * Order: most helpful puts reviews with words and helpful marks first (a fresh one with words still beats an old bare
 * star), newest by date, high/low by stars then date.
 */
export function sortReviews<T extends ReviewRow>(rows: T[], sort: ReviewSort, now = Date.now()): T[] {
  const age = (r: T) => (now - r.createdAt) / 86_400_000;
  const score = (r: T) => r.helpful * 3 + (r.body ? 2 + Math.min(2, r.body.length / 200) : 0) - Math.min(3, age(r) / 120);
  const by: Record<ReviewSort, (a: T, b: T) => number> = {
    helpful: (a, b) => score(b) - score(a) || b.createdAt - a.createdAt,
    newest: (a, b) => b.createdAt - a.createdAt,
    high: (a, b) => b.stars - a.stars || b.createdAt - a.createdAt,
    low: (a, b) => a.stars - b.stars || b.createdAt - a.createdAt,
  };
  return [...rows].sort(by[sort]);
}

/** schema.org rating and the first reviews for a place's structured data (nothing when nobody has rated it). */
export function reviewsLd(s: RatingSummary, reviews: { stars: number; body: string; author: string; createdAt: number }[]) {
  if (!s.count) return {};
  return {
    aggregateRating: { "@type": "AggregateRating", ratingValue: s.avg, reviewCount: s.count, bestRating: 5, worstRating: 1 },
    review: reviews
      .filter((r) => r.body)
      .slice(0, 5)
      .map((r) => ({
        "@type": "Review",
        reviewRating: { "@type": "Rating", ratingValue: r.stars, bestRating: 5, worstRating: 1 },
        author: { "@type": "Person", name: r.author },
        datePublished: new Date(r.createdAt).toISOString().slice(0, 10),
        reviewBody: r.body.slice(0, 500),
      })),
  };
}

/** "★★★★☆" for a rating (rounded to the nearest half shows as the lower whole star). */
export const starText = (avg: number) => "★".repeat(Math.round(avg)) + "☆".repeat(5 - Math.round(avg));
