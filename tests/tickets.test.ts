import { test } from "node:test";
import assert from "node:assert/strict";
import { checkTicket, dueReminder, icsOf, nextReminder, passedReminders, sortTickets, untilParts, zoneParts, zoneTime, DEFAULT_REMIND, MAX_AHEAD_DAYS } from "../src/lib/tickets";

const now = Date.parse("2026-12-04T12:00:00Z");
const H = 3600_000, M = 60_000;

test("Tehran and Istanbul wall clocks become the right instant and back", () => {
  assert.equal(zoneTime("2026-12-05T18:30"), Date.parse("2026-12-05T18:30:00+03:30"));
  assert.equal(zoneTime("2026-12-05T18:30", "Europe/Istanbul"), Date.parse("2026-12-05T18:30:00+03:00"));
  assert.deepEqual(zoneParts(Date.parse("2026-12-05T23:00:00Z")), { day: "2026-12-06", time: "02:30" });
  assert.ok(Number.isNaN(zoneTime("tomorrow")));
});

test("checkTicket tidies the form and refuses what can't be reminded", () => {
  const ok = checkTicket({ kind: "flight", title: "  Tehran   → Kish  ", at: now + 30 * H + 20_000, link: "javascript:alert(1)", people: 99, lat: 999, lng: 1 }, now);
  assert.ok("ok" in ok);
  if (!("ok" in ok)) return;
  assert.equal(ok.ok.title, "Tehran → Kish");
  assert.equal(ok.ok.link, null, "only http(s) links");
  assert.equal(ok.ok.people, 20);
  assert.equal(ok.ok.lat, null);
  assert.deepEqual(ok.ok.remind, DEFAULT_REMIND.flight);
  assert.equal(ok.ok.tz, "Asia/Tehran");
  assert.deepEqual(checkTicket({ kind: "cinema", title: " ", at: now + H }, now), { error: "Give it a name" });
  assert.deepEqual(checkTicket({ kind: "cinema", title: "x", at: now - 3 * 86_400_000 }, now), { error: "That time has already passed" });
  assert.deepEqual(checkTicket({ kind: "cinema", title: "x", at: now + (MAX_AHEAD_DAYS + 1) * 86_400_000 }, now), { error: "That's too far ahead" });
  const r = checkTicket({ kind: "other", title: "x", at: now + H, remind: [10, 1440, 10, 7] }, now);
  assert.ok("ok" in r && r.ok.remind.join() === "1440,10", "known choices only, biggest first, no repeats");
});

test("a reminder whose time went by before saving is never sent late", () => {
  assert.deepEqual(passedReminders(now + 2 * H, [1440, 180, 60], now), [1440, 180]);
});

test("dueReminder sends the closest due one once, nothing after the start", () => {
  const at = now + 50 * M;
  assert.deepEqual(dueReminder({ at, remind: [1440, 60, 30], sent: [1440] }, now), { send: 60, mark: [60] });
  // The cron was down: 60 and 30 due together → one reminder (30), both marked.
  assert.deepEqual(dueReminder({ at, remind: [60, 30], sent: [] }, at - 20 * M), { send: 30, mark: [60, 30] });
  assert.deepEqual(dueReminder({ at, remind: [60, 30], sent: [60, 30] }, at - 20 * M), { send: null, mark: [] });
  assert.deepEqual(dueReminder({ at, remind: [60], sent: [] }, at + M), { send: null, mark: [60] });
  assert.deepEqual(dueReminder({ at, remind: [30], sent: [] }, now), { send: null, mark: [] });
});

test("nextReminder and untilParts for the list", () => {
  assert.equal(nextReminder({ at: now + 3 * H, remind: [1440, 60], sent: [1440] }, now), now + 2 * H);
  assert.equal(nextReminder({ at: now + 3 * H, remind: [1440], sent: [1440] }, now), null);
  assert.deepEqual(untilParts(now + 25 * M, now), { n: 25, unit: "min" });
  assert.deepEqual(untilParts(now + 80 * M, now), { n: 80, unit: "min" }, "not «1 hour» for 80 minutes");
  assert.deepEqual(untilParts(now + 90 * M, now), { n: 90, unit: "min" }, "not «2 hours» for 90 minutes");
  assert.deepEqual(untilParts(now + 5 * H, now), { n: 5, unit: "h" });
  assert.deepEqual(untilParts(now + 3 * 86_400_000, now), { n: 3, unit: "d" });
  assert.equal(untilParts(now - 1, now), null);
});

test("sortTickets: soonest first, then the last two days' newest first", () => {
  const list = [{ at: now + 5 * H }, { at: now - H }, { at: now + H }, { at: now - 3 * 86_400_000 }, { at: now - 5 * H }];
  const s = sortTickets(list, now);
  assert.deepEqual(s.upcoming.map((x) => x.at), [now + H, now + 5 * H]);
  assert.deepEqual(s.past.map((x) => x.at), [now - H, now - 5 * H]);
});

test("icsOf: a calendar event with an alarm per reminder, escaped and folded", () => {
  const ics = icsOf(
    { id: "t1", kind: "cinema", title: "فیلم; سینما, آزادی", at: Date.parse("2026-12-05T15:00:00Z"), place: "سینما آزادی • سالن ۱", lat: 35.7, lng: 51.4, code: "AB12", remind: [180, 30], link: "https://cinematicket.org/cinema/detail/1" },
    now,
    { code: "کد رزرو", alarm: "یادآوری" },
  );
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.match(ics, /DTSTART:20261205T150000Z/);
  assert.match(ics, /DTEND:20261205T170000Z/, "a film lasts two hours by default");
  assert.equal((ics.match(/BEGIN:VALARM/g) ?? []).length, 2);
  assert.match(ics, /TRIGGER:-PT180M/);
  assert.ok(ics.replace(/\r\n /g, "").includes("SUMMARY:🎬 فیلم\\; سینما\\, آزادی"), "text escaped");
  for (const line of ics.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, `folded: ${line}`);
});

test("icsOf folds a long Persian line without splitting a letter", () => {
  const ics = icsOf({ id: "t2", kind: "outing", title: "پاراسل در ساحل مرجان کیش با قایق تندرو و عکاس".repeat(3), at: now + H, remind: [] }, now, { code: "c", alarm: "a" });
  const lines = ics.split("\r\n");
  assert.ok(lines.some((l) => l.startsWith(" ")), "folded");
  for (const l of lines) assert.ok(new TextEncoder().encode(l).length <= 75 && !l.includes("�"));
  assert.ok(ics.replace(/\r\n /g, "").includes("پاراسل در ساحل مرجان کیش".slice(0, 10)));
});
