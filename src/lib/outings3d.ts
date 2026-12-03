// The city outings you can play in 3D (pure; tests/outings3d.test.ts). Every real outing the trip planner sells
// (lib/travel/activities.ts) that has a 3D game is listed here with the game that plays it and the place it's drawn
// as — Kish's parasail over turquoise water, Qeshm's boat through the Hara mangroves, Tochal's cable car over Tehran,
// Tabriz's mountain sled, the Kaluts in a buggy… Any city's outing can be played from anywhere (the 3D view's
// «Outings» tab has a city picker): the scenes are their own worlds (components/drive/sea3d.ts), not the street map.
// The rules of each game: parasail and dive in lib/seaFun.ts, the rest in lib/outingGames.ts.
import { ACTIVITIES, type Activity } from "./travel/activities";

/** The 3D games. */
export type OutingGame = "parasail" | "dive" | "ride" | "cable" | "slope" | "dunes";
/**
 * Where it's drawn: the water's colour, the shore, the hills, the light. `night` themes are at dusk with stars.
 *  kish — turquoise Gulf, white hotels, palms · qeshm — darker Gulf, cliffs and mangroves · lagoon — Anzali's green
 *  water, reeds and lilies · caspian — forest hills over the Caspian · alborz — Tehran's bare mountains, the city
 *  below · snow — snowy slopes · indoor — a snow hall · desert — Yazd's sand sea at dusk · kaluts — Shahdad's
 *  towering yardangs · chabahar — the Oman Sea's red cliffs.
 */
export type OutingTheme = "kish" | "qeshm" | "lagoon" | "caspian" | "alborz" | "snow" | "indoor" | "desert" | "kaluts" | "chabahar";
/** A game's way of playing (ride: what you ride; slope: what you slide on; dunes: what you drive). */
export type OutingVariant = "jetski" | "boat" | "banana" | "mangrove" | "dolphin" | "glass" | "coaster" | "tube" | "buggy" | "jeep" | "scooter" | "tow";

export type Playable = { id: string; city: string; game: OutingGame; theme: OutingTheme; variant?: OutingVariant; act: Activity };

/** Activity id → how it plays. Outings with no row here (museums, food, walks) are visited, not played. */
const PLAY: Record<string, [OutingGame, OutingTheme, OutingVariant?]> = {
  "kish:para": ["parasail", "kish"],
  "kish:dive": ["dive", "kish"],
  "kish:coral": ["dive", "kish"],
  "kish:seascooter": ["dive", "kish", "scooter"],
  "kish:jetski": ["ride", "kish", "jetski"],
  "kish:waterski": ["ride", "kish", "jetski"],
  "kish:shuttle": ["ride", "kish", "jetski"],
  "kish:banana": ["ride", "kish", "banana"],
  "kish:boat": ["ride", "kish", "boat"],
  "kish:yacht": ["ride", "kish", "boat"],
  "kish:glassboat": ["ride", "kish", "glass"],
  "kish:swimdolphin": ["ride", "kish", "dolphin"],
  "kish:cable": ["cable", "kish"],
  "kish:snow": ["slope", "indoor", "tube"],
  "qeshm:dive": ["dive", "qeshm"],
  "qeshm:hara": ["ride", "qeshm", "mangrove"],
  "qeshm:hengam": ["ride", "qeshm", "dolphin"],
  "rasht:anzali": ["ride", "lagoon", "mangrove"],
  "chabahar:beach": ["ride", "chabahar", "jetski"],
  "tehran:tochal": ["cable", "alborz"],
  "tehran:sled": ["slope", "alborz", "coaster"],
  "ramsar:telecabin": ["cable", "caspian"],
  "tabriz:sled": ["slope", "snow", "coaster"],
  "yazd:desert": ["dunes", "desert", "jeep"],
  "yazd:paraglide": ["parasail", "desert", "tow"],
  "kerman:kaluts": ["dunes", "kaluts", "buggy"],
};

const BY_ID = new Map(ACTIVITIES.map((a) => [a.id, a]));
/** Every playable outing, in the planner's order. */
export const PLAYABLE: Playable[] = Object.entries(PLAY)
  .map(([id, [game, theme, variant]]) => {
    const act = BY_ID.get(id);
    return act ? { id, city: act.city, game, theme, ...(variant ? { variant } : {}), act } : null;
  })
  .filter((p): p is Playable => !!p);

export const playable = (id: string): Playable | null => PLAYABLE.find((p) => p.id === id) ?? null;
export const playableIn = (city: string) => PLAYABLE.filter((p) => p.city === city);
/** The cities with something to play, `first` (the player's city) at the top, then by how much there is. */
export function playCities(first?: string | null): { city: string; n: number }[] {
  const n = new Map<string, number>();
  for (const p of PLAYABLE) n.set(p.city, (n.get(p.city) ?? 0) + 1);
  return [...n.entries()].map(([city, c]) => ({ city, n: c })).sort((a, b) => (a.city === first ? -1 : b.city === first ? 1 : b.n - a.n || a.city.localeCompare(b.city)));
}

/** The look of a theme: sky (zenith, horizon), sun (direction elevation°, azimuth°, colour), water, ground, fog. */
export type ThemeLook = { zenith: number; horizon: number; sunEl: number; sunAz: number; sun: number; water: number; deep: number; ground: number; fog: number; night: boolean };
export const THEMES: Record<OutingTheme, ThemeLook> = {
  kish: { zenith: 0x2f7fd0, horizon: 0xcfe9f7, sunEl: 38, sunAz: 210, sun: 0xfff0d2, water: 0x1fb3c4, deep: 0x0b5f86, ground: 0xead9a8, fog: 0xcde8f4, night: false },
  qeshm: { zenith: 0x3a78bf, horizon: 0xe6dcc4, sunEl: 22, sunAz: 240, sun: 0xffd9a0, water: 0x1c8fa0, deep: 0x0a4f6a, ground: 0xc9b28a, fog: 0xe2d8c0, night: false },
  lagoon: { zenith: 0x6f9fc8, horizon: 0xdfe8e4, sunEl: 30, sunAz: 200, sun: 0xfff3dc, water: 0x3f7f62, deep: 0x22483a, ground: 0x5f8f3f, fog: 0xd5e2dc, night: false },
  caspian: { zenith: 0x5b8fc6, horizon: 0xdbe6ee, sunEl: 34, sunAz: 190, sun: 0xfff3dc, water: 0x3d7f9a, deep: 0x1e4b60, ground: 0x3f7a3a, fog: 0xd2e0e8, night: false },
  alborz: { zenith: 0x3c79c4, horizon: 0xdfe3ea, sunEl: 30, sunAz: 225, sun: 0xfff2dc, water: 0x4b7fa3, deep: 0x23465e, ground: 0x9a8a72, fog: 0xd9dde4, night: false },
  snow: { zenith: 0x4f86c8, horizon: 0xe8eef5, sunEl: 26, sunAz: 200, sun: 0xfff6e8, water: 0x5a8fb0, deep: 0x2a4f66, ground: 0xf4f7fb, fog: 0xe4ebf3, night: false },
  indoor: { zenith: 0xbfd6ea, horizon: 0xe9f1f8, sunEl: 70, sunAz: 180, sun: 0xffffff, water: 0x8fb6cf, deep: 0x5f86a0, ground: 0xf7fafd, fog: 0xe8f0f8, night: false },
  desert: { zenith: 0x1e2c5a, horizon: 0xf2a65a, sunEl: 4, sunAz: 255, sun: 0xffb068, water: 0x4b6a8a, deep: 0x223a52, ground: 0xd8a466, fog: 0xc98a5a, night: true },
  kaluts: { zenith: 0x4a7cc0, horizon: 0xf1d9b0, sunEl: 16, sunAz: 250, sun: 0xffd6a0, water: 0x4b6a8a, deep: 0x223a52, ground: 0xc9874e, fog: 0xe8c9a0, night: false },
  chabahar: { zenith: 0x2e6fb8, horizon: 0xf0d8b8, sunEl: 12, sunAz: 260, sun: 0xffc488, water: 0x1f7fa0, deep: 0x0b4a66, ground: 0xb5653f, fog: 0xead2b4, night: false },
};
/** The sun's direction (unit vector, y up, yaw 0 = −z) for a theme. */
export function sunDir(look: ThemeLook): { x: number; y: number; z: number } {
  const el = (look.sunEl * Math.PI) / 180, az = (look.sunAz * Math.PI) / 180;
  return { x: Math.sin(az) * Math.cos(el), y: Math.sin(el), z: -Math.cos(az) * Math.cos(el) };
}

/** The best result kept on this device for an outing (points), and whether a new one beats it. */
export const bestKey = (id: string) => `sq.outing.best.${id}`;
export const isBest = (points: number, prev: number | null) => points > 0 && (prev == null || points > prev);
