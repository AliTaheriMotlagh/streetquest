// Meet new people's rules (lib/meet.ts): who may make a card, what it keeps, who is shown first.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ageOf, checkProfile, coarse, kmBetween, MAX_INTERESTS, rankCandidates, sharedInterests, shownKm } from "../src/lib/meet";

const NOW = new Date("2026-12-03T12:00:00Z");

describe("meet new people", () => {
  it("is for 18 and over, with a real name and year", () => {
    assert.deepEqual(checkProfile({ name: "Sara", birthYear: 2009 }, NOW), { error: "Meeting new people is for 18 and over" });
    assert.ok("ok" in checkProfile({ name: "Sara", birthYear: 2008 }, NOW), "18 this year");
    assert.deepEqual(checkProfile({ name: " a ", birthYear: 1990 }, NOW), { error: "Write your first name" });
    assert.deepEqual(checkProfile({ name: "Old", birthYear: 1900 }, NOW), { error: "Check your year of birth" });
    assert.equal(ageOf(1990, NOW), 36);
  });
  it("keeps only known interests (no repeats, at most eight), a known 'here for', trimmed text", () => {
    const r = checkProfile({ name: "  Ali   Reza ", birthYear: 1995, interests: ["sea", "sea", "nope", "food", "coffee", "music", "movies", "books", "sport", "gym", "hiking"], looking: "weird", bio: "  hi  \n", city: " Kish " }, NOW);
    assert.ok("ok" in r);
    if (!("ok" in r)) return;
    assert.equal(r.ok.name, "Ali Reza");
    assert.equal(r.ok.interests.length, MAX_INTERESTS);
    assert.deepEqual(r.ok.interests.slice(0, 2), ["sea", "food"]);
    assert.equal(r.ok.looking, "friends");
    assert.deepEqual([r.ok.bio, r.ok.city], ["hi", "Kish"]);
  });
  it("never keeps or shows an exact place", () => {
    assert.equal(coarse(35.72187), 35.72);
    assert.equal(coarse(null), null);
    assert.equal(shownKm(0.2), 1, "never closer than 1 km");
    assert.equal(shownKm(null), null);
    const km = kmBetween({ lat: 35.7, lng: 51.4 }, { lat: 35.8, lng: 51.4 })!;
    assert.ok(km > 11 && km < 11.2);
  });
  it("shows first who shares the most, is here for the same, is close and active — only reorders", () => {
    const me = { interests: ["sea", "food", "music"], looking: "chat", lat: 35.7, lng: 51.4 };
    const base = { looking: "friends", lat: 36.5, lng: 52.5, updatedAt: NOW.getTime() - 30 * 86_400_000, likedMe: false, hasPhoto: false };
    const list = [
      { userId: "far-nothing", interests: [], ...base },
      { userId: "shares-two", interests: ["sea", "music"], ...base },
      { userId: "close-same", interests: ["sea"], ...base, looking: "chat", lat: 35.71, lng: 51.41, updatedAt: NOW.getTime() - 3600_000 },
    ];
    const order = rankCandidates(me, list, NOW.getTime()).map((c) => c.userId);
    assert.deepEqual(order, ["close-same", "shares-two", "far-nothing"]);
    assert.equal(rankCandidates(me, list, NOW.getTime()).length, list.length);
    assert.deepEqual(sharedInterests(["sea", "food"], ["food", "sea", "x"]), ["sea", "food"]);
  });
});
