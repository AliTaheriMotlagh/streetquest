// Meet new people (pure; tests/meet.test.ts): a profile card — first name, age (18+), city, a photo, interests and
// what you're here for — then browse people near you or anywhere, ❤️ like or pass; when two people like each other
// it's a match, and they can chat and call (server/meet.ts makes them friends). Photos are blurred until tapped
// (VideoChat's setting), and anyone can be blocked or reported (the video chat's VchatBlock, which also keeps them
// out of video chat). Decided 2026-12-03: "meet new people", not a dating app; no gender filters.
import { msg } from "./i18n";

export const MIN_AGE = 18;
export const MAX_AGE = 99;
export const NAME_MAX = 20;
export const BIO_MAX = 300;
export const MAX_INTERESTS = 8;
/** "Near me": within this far (km), by each person's rounded last position. */
export const NEAR_KM = 30;
/** People shown per page while browsing. */
export const PAGE = 20;
/** Positions are kept rounded to this many degrees (~1.1 km) — never the exact spot. */
export const COARSE_DEG = 0.01;

export const LOOKING = {
  friends: { emoji: "🤝", label: msg("New friends") },
  chat: { emoji: "💬", label: msg("Someone to talk to") },
  more: { emoji: "❤️", label: msg("Maybe more") },
} as const;
export type Looking = keyof typeof LOOKING;
export const LOOKING_KEYS = Object.keys(LOOKING) as Looking[];

export const INTERESTS = {
  travel: { emoji: "✈️", label: msg("Travel") },
  food: { emoji: "🍲", label: msg("Food") },
  coffee: { emoji: "☕", label: msg("Cafés") },
  music: { emoji: "🎵", label: msg("Music") },
  movies: { emoji: "🎬", label: msg("Films") },
  books: { emoji: "📚", label: msg("Books") },
  sport: { emoji: "⚽", label: msg("Sport") },
  gym: { emoji: "🏋️", label: msg("Gym") },
  hiking: { emoji: "🥾", label: msg("Hiking") },
  sea: { emoji: "🌊", label: msg("Sea & diving") },
  games: { emoji: "🎮", label: msg("Games") },
  art: { emoji: "🎨", label: msg("Art") },
  photo: { emoji: "📷", label: msg("Photography") },
  tech: { emoji: "💻", label: msg("Tech") },
  cars: { emoji: "🚗", label: msg("Cars") },
  pets: { emoji: "🐾", label: msg("Pets") },
  cooking: { emoji: "👩‍🍳", label: msg("Cooking") },
  languages: { emoji: "🗣️", label: msg("Languages") },
  business: { emoji: "💼", label: msg("Business") },
  nature: { emoji: "🌿", label: msg("Nature") },
} as const;
export type Interest = keyof typeof INTERESTS;
export const INTEREST_KEYS = Object.keys(INTERESTS) as Interest[];

/** Age this year (Gregorian; good to a year, which is all a card shows). */
export const ageOf = (birthYear: number, now = new Date()) => now.getUTCFullYear() - birthYear;
export const coarse = (v: number | null | undefined) => (v == null || !Number.isFinite(v) ? null : Math.round(v / COARSE_DEG) * COARSE_DEG);

export type ProfileInput = { name: string; birthYear: number; city?: string; bio?: string; interests?: string[]; looking?: string };
export type CleanProfile = { name: string; birthYear: number; city: string; bio: string; interests: Interest[]; looking: Looking };
/** Why a profile can't be saved (an English message for t()), or the profile cleaned up. */
export function checkProfile(p: ProfileInput, now = new Date()): { error: string } | { ok: CleanProfile } {
  const name = (p.name ?? "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
  if (name.length < 2) return { error: msg("Write your first name") };
  const age = ageOf(p.birthYear, now);
  if (!Number.isInteger(p.birthYear) || age < MIN_AGE) return { error: msg("Meeting new people is for 18 and over") };
  if (age > MAX_AGE) return { error: msg("Check your year of birth") };
  const interests = [...new Set((p.interests ?? []).filter((i): i is Interest => i in INTERESTS))].slice(0, MAX_INTERESTS);
  const looking = (p.looking && p.looking in LOOKING ? p.looking : "friends") as Looking;
  return { ok: { name, birthYear: p.birthYear, city: (p.city ?? "").trim().slice(0, 40), bio: (p.bio ?? "").replace(/\s+\n/g, "\n").trim().slice(0, BIO_MAX), interests, looking } };
}

/** Rough distance in km; null when either side has no position. */
export function kmBetween(a: { lat: number | null; lng: number | null }, b: { lat: number | null; lng: number | null }): number | null {
  if (a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
  const x = (((b.lng - a.lng) * Math.PI) / 180) * Math.cos((((a.lat + b.lat) / 2) * Math.PI) / 180);
  const y = ((b.lat - a.lat) * Math.PI) / 180;
  return Math.hypot(x, y) * 6371;
}
/** "3 km" style, never closer than 1 km (positions are rounded, and an exact distance would say too much). */
export const shownKm = (km: number | null) => (km == null ? null : Math.max(1, Math.round(km)));

export type Candidate = { userId: string; interests: string[]; looking: string; lat: number | null; lng: number | null; updatedAt: number; likedMe: boolean; hasPhoto: boolean };
/**
 * Who to show first: shared interests, the same "here for", close by, recently active, a photo, and people who
 * already liked you a little higher (so matches happen) — never hiding anyone: it only orders.
 */
export function rankCandidates<C extends Candidate>(me: { interests: string[]; looking: string; lat: number | null; lng: number | null }, list: C[], now = Date.now()): C[] {
  const mine = new Set(me.interests);
  const score = (c: C) => {
    const shared = c.interests.filter((i) => mine.has(i)).length;
    const km = kmBetween(me, c);
    const daysAgo = (now - c.updatedAt) / 86_400_000;
    return shared * 3 + (c.looking === me.looking ? 2 : 0) + (km == null ? 0 : km < 5 ? 3 : km < 30 ? 2 : km < 200 ? 1 : 0) + (daysAgo < 1 ? 2 : daysAgo < 7 ? 1 : 0) + (c.hasPhoto ? 1 : 0) + (c.likedMe ? 1.5 : 0);
  };
  return list.map((c) => ({ c, s: score(c) })).sort((a, b) => b.s - a.s || b.c.updatedAt - a.c.updatedAt || a.c.userId.localeCompare(b.c.userId)).map((x) => x.c);
}
/** Interests two people share, in the list's order. */
export const sharedInterests = (a: string[], b: string[]) => a.filter((i) => b.includes(i));
