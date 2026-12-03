// Places that some sources put on one shared point. Irangaah, for instance, files hundreds of doctors
// with no exact address on their district's middle (347 on Vanak Square): drawn, they are one "99+"
// bubble that never splits however far in you zoom, sitting on whoever stands there. Real shops
// almost never share a spot to the metre more than a few at a time (a few in one building), so a
// bigger pile is a guess, not a position: the map leaves it out (lists and search still have them). Pure.

/** More places than this on one point (to ~1 m) is a pile. */
export const PILE_MAX = 6;

const spot = (p: { lat: number; lng: number }) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

/** The items that aren't in a pile, in their order. */
export function dropPiles<T extends { lat: number; lng: number }>(items: T[], max = PILE_MAX): T[] {
  const n = new Map<string, number>();
  for (const it of items) n.set(spot(it), (n.get(spot(it)) ?? 0) + 1);
  return items.some((it) => n.get(spot(it))! > max) ? items.filter((it) => n.get(spot(it))! <= max) : items;
}
