// Cinemas and their sessions from cinematicket.org's own JSON API (lib/cinema.ts holds the
// shapes). Polite and cheap, like the store data (server/localData.ts's fetch and cache):
//  - every cinema in Iran (about 400, read in pages) is one ExtCache row for a day — the
//    map layer and the 3D city's billboards pick the nearest from it;
//  - a cinema's sessions for today and tomorrow are cached ten minutes per cinema;
//  - CINEMATICKET_URL points at the site ("off" disables it — the e2e tests use a stub).
// It answers from abroad (Vercel's US servers), so it needs no relay in Iran.
import { distanceM, type LatLng } from "../lib/geo";
import { filmsFrom, parseCinema, sessionWindow, type Cinema, type CinemaShows } from "../lib/cinema";
import { osmCinemaQuery, parseOsmCinema, trailerOf, type Trailer } from "../lib/cinemaTr";
import { sourceAt } from "../lib/region";
import { overpass } from "./city";
import { cityAt } from "../lib/transit/network";
import { cached, getJson } from "./localData";
import { siteBase } from "../lib/relayUrl";

const base = () => siteBase("cinematicket", process.env.CINEMATICKET_URL, "https://cinematicket.org/api/v1");

const DAY_MS = 86_400_000, SESSIONS_MS = 10 * 60_000;
/** Pages of the cinema list read at most (100 each). */
const MAX_PAGES = 12;

/** Cinematicket didn't answer: don't wait on it again for a while (its timeouts held every cinema request ~30 s). */
const DOWN_MS = 10 * 60_000;
let downUntil = 0;

/** Every cinema with a position (cached a day). */
export async function allCinemas(): Promise<Cinema[]> {
  const b = base();
  if (!b) return [];
  if (Date.now() < downUntil) return (await cachedOnly()) ?? [];
  const list = await cached<Cinema[]>("ct:cinemas", DAY_MS, async () => {
    const out: Cinema[] = [];
    let url: string | null = `${b}/cinematicket/home/cinemas/?page_size=100`;
    for (let page = 0; url && page < MAX_PAGES; page++) {
      const r: { next?: string | null; results?: unknown[] } | null = await getJson(url);
      if (!r) return out.length ? out : null;
      for (const raw of r.results ?? []) {
        const c = parseCinema(raw);
        if (c) out.push(c);
      }
      // Only follow its own next page (never somewhere else).
      url = typeof r.next === "string" && r.next.startsWith(b) ? r.next : null;
    }
    return out.length ? out : null;
  });
  if (!list) downUntil = Date.now() + DOWN_MS;
  return list ?? [];
}
/** Whatever the last good list was, without asking Cinematicket. */
const cachedOnly = () => cached<Cinema[]>("ct:cinemas", 365 * DAY_MS, async () => null).catch(() => null);

/** Istanbul's cinemas, read from the open map's extract at build time (scripts/transit-osm.ts): no Overpass needed. */
const ISTANBUL = () => import("@/data/transit/istanbul-cinemas.json").then((m) => m.default as unknown as Cinema[]);

/** The open map's cinemas round a point (Turkey, and Iran while Cinematicket is out of reach) — Istanbul's shipped list, elsewhere Overpass (cached a week per 0.1° cell; OVERPASS_URL "off" disables it). */
async function osmCinemas(here: LatLng): Promise<Cinema[]> {
  if (cityAt(here) === "istanbul") return ISTANBUL();
  const lat = Math.round(here.lat * 10) / 10, lng = Math.round(here.lng * 10) / 10;
  const list = await cached<Cinema[]>(`osmcin:${lat}:${lng}`, 7 * DAY_MS, async () => {
    const r = await overpass(osmCinemaQuery(lat, lng, 25_000));
    return r ? r.elements.map(parseOsmCinema).filter((c): c is Cinema => !!c) : null;
  });
  return list ?? [];
}

/**
 * The cinemas within `radiusM` of a point, nearest first (at most `max`): Cinematicket's in Iran, the open map's in Turkey,
 * none elsewhere. In Iran the open map's stand in while Cinematicket can't be reached (it drops the Arvan server's
 * address: CINEMATICKET_URL through the egress Worker fixes that, relay/egress/worker.mjs) — the cinemas still show,
 * without their sessions.
 */
export async function cinemasNear(here: LatLng, radiusM = 20_000, max = 40): Promise<Cinema[]> {
  const iran = sourceAt("cinematicket", here);
  let pool = iran ? await allCinemas() : sourceAt("sinema", here) ? await osmCinemas(here) : [];
  if (iran && !pool.length) pool = await osmCinemas(here).catch(() => []);
  return pool
    .map((c) => ({ c, d: distanceM(here, c) }))
    .filter((x) => x.d <= radiusM)
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map((x) => x.c);
}

/** What's on at a cinema today and tomorrow (cached ten minutes). */
export async function cinemaShows(id: number): Promise<CinemaShows> {
  const b = base();
  const cinema = (await allCinemas()).find((c) => c.id === id) ?? null;
  if (!b) return { cinema, films: [], fetchedAt: new Date().toISOString() };
  const w = sessionWindow();
  const raw = await cached<unknown[]>(`ct:s:${id}:${w.day}`, SESSIONS_MS, async () => {
    const r = await getJson<{ results?: unknown[] }>(`${b}/movie/sessions/?cinema=${id}&start_at__gte=${encodeURIComponent(w.from)}&start_at__lte=${encodeURIComponent(w.to)}&page_size=400`);
    return r?.results ?? null;
  });
  return { cinema, films: filmsFrom(raw ?? []), fetchedAt: new Date().toISOString() };
}

/** A film's trailer (its MP4 and Aparat's page; the signed file link is cached an hour). */
export async function filmTrailer(id: number): Promise<Trailer> {
  const b = base();
  if (!b) return { url: null, page: null };
  const t = await cached<Trailer>(`ct:t:${id}`, 60 * 60_000, async () => {
    const r = await getJson<unknown>(`${b}/cinematicket/home/movies/${id}/`);
    return r ? trailerOf(r) : null;
  });
  return t ?? { url: null, page: null };
}
