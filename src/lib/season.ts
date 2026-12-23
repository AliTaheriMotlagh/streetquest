// The time of year, as the street trees show it: fresh green around Nowruz, gold in November,
// thin rust-brown crowns by New Year, bare branches until spring. Pure (graphics/trees.ts draws it).

export type Season = {
  /** 0 green … 1 fully turned. */
  autumn: number;
  /** How many of their leaves the trees that lose them still have, 0.18 … 1. */
  leaves: number;
  /** 1 at the first young leaves, gone by early summer. */
  spring: number;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const YEAR = 365.25;
/** Bare trees keep the odd dead leaf and their seed balls. */
const WINTER_LEAVES = 0.18;

/** Day of the year, 0 … 365, as its season falls north of the equator. */
function northernDay(date: Date, lat: number) {
  const day = (date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 1)) / 86400e3;
  return lat < 0 ? (day + YEAR / 2) % YEAR : day;
}

/** Leaves at this latitude on this day. Near the equator nothing falls; further north spring comes later and autumn earlier. */
export function seasonAt(date: Date, lat: number): Season {
  const a = Math.abs(lat), turns = smooth(20, 27, a);
  if (turns <= 0) return { autumn: 0, leaves: 1, spring: 0 };
  let d = northernDay(date, lat);
  const late = clamp01((a - 35) / 25) * 28, bud = 74 + late, gold = 288 - late, drop = 325 - late;
  // January still belongs to last autumn.
  if (d < bud) d += YEAR;
  const leaves = d < drop ? WINTER_LEAVES + (1 - WINTER_LEAVES) * smooth(bud, bud + 34, d) : 1 - (1 - WINTER_LEAVES) * smooth(drop, drop + 62, d);
  const autumn = smooth(gold, gold + 46, d), spring = 1 - smooth(bud + 26, bud + 78, d);
  return { autumn: autumn * turns, leaves: 1 - (1 - leaves) * turns, spring: spring * turns };
}
