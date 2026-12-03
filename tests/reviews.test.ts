import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanReply, cleanReview, distShare, ratingSummary, REVIEW_LIMITS, reviewAllowed, reviewsLd, sortReviews, starText, textProblem, tidy } from "../src/lib/reviews";

test("cleanReview: 1–5 whole stars, words optional and tidied", () => {
  assert.ok("error" in cleanReview({ stars: 0 }));
  assert.ok("error" in cleanReview({ stars: 6 }));
  assert.ok("error" in cleanReview({ stars: 3.5 }));
  assert.ok("error" in cleanReview({ stars: "x" }));
  const ok = cleanReview({ stars: 4, body: "  خیلی   خوب بود\n\n\n\nپیتزاش عالی  ", placeName: " پیتزا ایتالیا " });
  assert.ok("ok" in ok);
  assert.deepEqual(ok.ok, { stars: 4, body: "خیلی خوب بود\n\nپیتزاش عالی", placeName: "پیتزا ایتالیا" });
  const bare = cleanReview({ stars: 5 });
  assert.ok("ok" in bare && bare.ok.body === "", "stars alone are a review");
  const long = cleanReview({ stars: 2, body: "غذا سرد بود ".repeat(120) });
  assert.ok("ok" in long && long.ok.body.length === REVIEW_LIMITS.body);
});

test("textProblem: links, handles, phones (Persian digits too) and slurs are refused; criticism isn't", () => {
  assert.ok(textProblem("بیاید به سایت www.example.ir"));
  assert.ok(textProblem("join t.me/somechannel"));
  assert.ok(textProblem("پیج @best_food_shop رو ببینید"));
  assert.ok(textProblem("زنگ بزنید ۰۹۱۲۳۴۵۶۷۸۹"));
  assert.ok(textProblem("call 02188776655"));
  assert.ok(textProblem("جنده خانه"));
  assert.ok(textProblem("aaaaaaaaaaaaaaaa"));
  assert.equal(textProblem("خیلی بد بود، گرون و کثیف. دیگه نمیام."), null, "a bad review is still a review");
  assert.equal(textProblem("The worst pizza in town, cold and late."), null);
  assert.equal(textProblem("قیمتش ۲۵۰ هزار تومن بود"), null, "a price is not a phone");
});

test("cleanReply: same rules, empty takes the answer back", () => {
  assert.deepEqual(cleanReply("  ممنون از نظرتون  "), { ok: "ممنون از نظرتون" });
  assert.deepEqual(cleanReply(""), { ok: "" });
  assert.ok("error" in cleanReply("ما رو در instagram.com/shop دنبال کنید"));
});

test("reviewAllowed: a day's cap on new reviews", () => {
  const now = Date.now();
  assert.equal(reviewAllowed(Array(REVIEW_LIMITS.perDay - 1).fill(now - 1000), now).ok, true);
  assert.equal(reviewAllowed(Array(REVIEW_LIMITS.perDay).fill(now - 1000), now).ok, false);
  assert.equal(reviewAllowed(Array(REVIEW_LIMITS.perDay).fill(now - 2 * 86_400_000), now).ok, true, "yesterday's don't count");
});

test("ratingSummary + distShare + starText", () => {
  const s = ratingSummary([5, 5, 4, 1, 3, 9, 0]);
  assert.equal(s.count, 5, "out-of-range values are ignored");
  assert.equal(s.avg, 3.6);
  assert.deepEqual(s.dist, [1, 0, 1, 1, 2]);
  assert.deepEqual(distShare(s), [20, 0, 20, 20, 40]);
  assert.deepEqual(ratingSummary([]), { count: 0, avg: 0, dist: [0, 0, 0, 0, 0] });
  assert.equal(starText(3.6), "★★★★☆");
  assert.equal(starText(0), "☆☆☆☆☆");
});

test("sortReviews: helpful favours words and votes, newest by date, high/low by stars", () => {
  const now = Date.UTC(2026, 11, 3);
  const day = 86_400_000;
  const rows = [
    { id: "bare-new", stars: 5, body: "", helpful: 0, createdAt: now - day },
    { id: "words-old", stars: 2, body: "x".repeat(300), helpful: 0, createdAt: now - 200 * day },
    { id: "voted", stars: 3, body: "ok", helpful: 4, createdAt: now - 30 * day },
    { id: "words-new", stars: 4, body: "good food", helpful: 0, createdAt: now - 2 * day },
  ];
  assert.deepEqual(sortReviews(rows, "helpful", now).map((r) => r.id), ["voted", "words-new", "words-old", "bare-new"]);
  assert.deepEqual(sortReviews(rows, "newest", now).map((r) => r.id), ["bare-new", "words-new", "voted", "words-old"]);
  assert.deepEqual(sortReviews(rows, "high", now).map((r) => r.id), ["bare-new", "words-new", "voted", "words-old"]);
  assert.deepEqual(sortReviews(rows, "low", now).map((r) => r.id), ["words-old", "voted", "words-new", "bare-new"]);
  assert.equal(rows[0].id, "bare-new", "the input isn't reordered");
});

test("reviewsLd: schema.org rating and reviews with words; nothing when unrated", () => {
  assert.deepEqual(reviewsLd(ratingSummary([]), []), {});
  const ld = reviewsLd(ratingSummary([5, 4]), [
    { stars: 5, body: "عالی", author: "Hawk42", createdAt: Date.UTC(2026, 11, 1) },
    { stars: 4, body: "", author: "Raven", createdAt: Date.UTC(2026, 11, 2) },
  ]) as { aggregateRating: { ratingValue: number; reviewCount: number }; review: { author: { name: string }; datePublished: string }[] };
  assert.equal(ld.aggregateRating.ratingValue, 4.5);
  assert.equal(ld.aggregateRating.reviewCount, 2);
  assert.equal(ld.review.length, 1, "bare stars aren't written-out reviews");
  assert.equal(ld.review[0].author.name, "Hawk42");
  assert.equal(ld.review[0].datePublished, "2026-12-01");
});

test("tidy keeps single line breaks", () => {
  assert.equal(tidy("a\r\nb\n\n\n\nc", 100), "a\nb\n\nc");
});
