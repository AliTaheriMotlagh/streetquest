// Random video chat with strangers (like the "next / skip" video chat apps): the rules, pure.
// Server: server/vchat.ts + /api/vchat (queue, matching, reports). Phone: components/game/VideoChat.tsx,
// whose media is the 1:1 call's WebRTC session (Call.tsx); the match is a Call row with random=true.

/** "Near me": only people this close (km), by their last known position. */
export const NEAR_KM = 50;
/** A waiting phone that hasn't polled for this long has gone: it's skipped when matching. */
export const QUEUE_STALE_MS = 12_000;
/** Two people aren't matched again for this long after they met (so Next shows someone new). */
export const REMATCH_MS = 15 * 60_000;
/** Reports from this many different people within REPORT_WINDOW_MS keep someone out for BAN_MS. */
export const REPORTS_TO_BAN = 3;
export const REPORT_WINDOW_MS = 24 * 3600_000;
export const BAN_MS = 24 * 3600_000;
/** A match that hasn't connected in this long moves on to the next person by itself. */
export const CONNECT_GIVE_UP_MS = 20_000;
/** How often a waiting phone asks for a match (ms). */
export const WAIT_POLL_MS = 1500;
/** Text chat inside a video chat: longest message. */
export const MSG_MAX = 300;

export const REPORT_REASONS = ["nudity", "minor", "abuse", "spam", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

type At = { lat: number | null; lng: number | null };

/** Rough distance in km (equirectangular: plenty for "within 50 km"). Null when either side has no position. */
export function kmBetween(a: At, b: At): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const x = ((b.lng - a.lng) * Math.PI) / 180 * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.hypot(x, y) * 6371;
}

/** Whether two waiting people may be matched by distance: either one asking for "near" needs both positions, within NEAR_KM. */
export function nearEnough(a: At & { near: boolean }, b: At & { near: boolean }): boolean {
  if (!a.near && !b.near) return true;
  const km = kmBetween(a, b);
  return km != null && km <= NEAR_KM;
}

/** Shown to the other side instead of a distance: only whether they're near (never how far, never where). */
export const nearLabel = (km: number | null): "near" | null => (km != null && km <= NEAR_KM ? "near" : null);

/** Until when someone is kept out, from the times different people reported them (null: not banned). */
export function bannedUntil(reportTimes: Date[], now = Date.now()): Date | null {
  const recent = reportTimes.map((d) => d.getTime()).filter((t) => now - t < REPORT_WINDOW_MS).sort((a, b) => a - b);
  if (recent.length < REPORTS_TO_BAN) return null;
  const until = recent[recent.length - REPORTS_TO_BAN] + BAN_MS;
  return until > now ? new Date(until) : null;
}

/** A text message as it may be sent: trimmed, one line of at most MSG_MAX characters, or null if empty. */
export function cleanMsg(s: string): string | null {
  const v = s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MSG_MAX);
  return v || null;
}
