// What deliveries and rides pay (pure; tests/jobPay.test.ts). Since the 2026-12 redesign there are no
// coins: the sender or rider pays the courier or driver in toman, cash or card, at the handover — the
// same as a store's pickup order. No money goes through StreetQuest, so nothing is held or refunded.
// Requests made before then carry currency "coins" and keep their old escrow rules.
import { distanceM, type LatLng } from "./geo";

export type PayCurrency = "toman" | "coins";
export const currencyOfJob = (c: string | null | undefined): PayCurrency => (c === "toman" ? "toman" : "coins");

export const JOB_MIN_TOMAN = 10_000;
export const JOB_MAX_TOMAN = 10_000_000;

const round5k = (n: number) => Math.round(n / 5_000) * 5_000;
const clamp = (n: number) => Math.min(JOB_MAX_TOMAN, Math.max(JOB_MIN_TOMAN, n));

/** A ride's suggested fare: a base plus a little per km, rounded to 5,000 toman. */
export const suggestRideToman = (from: LatLng, to: LatLng) => clamp(round5k(40_000 + (distanceM(from, to) / 1000) * 15_000));
/** A delivery's suggested pay: a base plus per km, rounded to 5,000 toman. */
export const suggestDeliveryToman = (from: LatLng, to: LatLng) => clamp(round5k(30_000 + (distanceM(from, to) / 1000) * 10_000));
