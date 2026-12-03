// Random video chat rules (lib/vchat.ts): who may be matched by distance, bans after reports, messages.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BAN_MS, bannedUntil, cleanMsg, kmBetween, MSG_MAX, NEAR_KM, nearEnough, nearLabel, REPORTS_TO_BAN } from "@/lib/vchat";

const tehran = { lat: 35.7, lng: 51.4 }, karaj = { lat: 35.83, lng: 50.99 }, shiraz = { lat: 29.6, lng: 52.5 };

describe("video chat matching", () => {
  it("measures distance roughly right, and null without a position", () => {
    const km = kmBetween(tehran, karaj)!;
    assert.ok(km > 35 && km < 45, String(km));
    assert.equal(kmBetween(tehran, { lat: null, lng: null }), null);
  });
  it("anyone with anyone; 'near' needs both positions within NEAR_KM", () => {
    assert.ok(nearEnough({ ...tehran, near: false }, { ...shiraz, near: false }));
    assert.ok(nearEnough({ ...tehran, near: true }, { ...karaj, near: false }));
    assert.ok(!nearEnough({ ...tehran, near: false }, { ...shiraz, near: true }));
    assert.ok(!nearEnough({ ...tehran, near: true }, { lat: null, lng: null, near: false }));
    assert.equal(nearLabel(NEAR_KM - 1), "near");
    assert.equal(nearLabel(NEAR_KM + 1), null);
  });
});

describe("video chat reports", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const ago = (h: number) => new Date(now - h * 3600_000);
  it(`bans after ${REPORTS_TO_BAN} reports in a day, for a day from the last one that made it`, () => {
    assert.equal(bannedUntil([ago(1), ago(2)], now), null);
    const until = bannedUntil([ago(5), ago(3), ago(1)], now)!;
    assert.equal(until.getTime(), ago(5).getTime() + BAN_MS);
  });
  it("old reports don't count", () => {
    assert.equal(bannedUntil([ago(30), ago(28), ago(1)], now), null);
  });
});

describe("video chat messages", () => {
  it("one trimmed line, capped, never empty", () => {
    assert.equal(cleanMsg("  hi\nthere\t "), "hi there");
    assert.equal(cleanMsg("   "), null);
    assert.equal(cleanMsg("x".repeat(MSG_MAX + 50))!.length, MSG_MAX);
  });
});
