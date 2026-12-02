// The 3D city together: where everyone's vehicle is, and party games between friends.
//
// Presence: each driver POSTs /api/drive a few times a second with their position,
// heading, altitude and vehicle (DriveState). The answer is everyone else worth drawing.
// Who sees whom follows the map's privacy rules:
//  - party members and friends: exact, always;
//  - strangers: only drivers on a *virtual* position (play from home / test mode), and
//    only once they've driven 300 m away from where their drive began — which is
//    usually home;
//  - players following their real GPS never broadcast here at all (they still appear,
//    privacy-fuzzed, in the world list).
//
// Parties: a host and up to 7 friends. The host starts a round (lib/party); the server
// referees it from the same position stream — checkpoints passed, coins grabbed, who's
// IT — and pays out when it ends. State lives in one JSON column guarded by an
// optimistic version, so two players' updates landing together can't erase each other.
// Everything advances lazily on requests (no background jobs, serverless-friendly).
import type { DriveParty, DrivePartyMember, DriveState, Prisma, User } from "@prisma/client";
import { prisma } from "../lib/db";
import { bbox, distanceM, type LatLng } from "../lib/geo";
import { t } from "../lib/i18n";
import {
  CHECKPOINT_M, checkPoints, COIN_M, COUNTDOWN_MS, gridSpot, isPartyCode, newPartyCode, PARTY_GAMES, PARTY_IDLE_MS, PARTY_MAX, PARTY_REWARDS_PER_DAY,
  partyPrize, standings, TAG_COOLDOWN_MS, TAG_M, type PartyArena, type PartyGame, type PartyState, type PartyView,
} from "../lib/party";
import { isMode, MODES } from "../lib/arena/modes";
import { levelForXp } from "../lib/progression";
import { ROOKIE_LEVEL } from "../lib/arena/modes";
import { F_DEAD } from "../lib/arena/protocol";
import { BARE_IDX, WEAPON_BY_IDX } from "../lib/arena/weapons";
import { S } from "../lib/settings";
import { drivenVehicle, isPaint, VEHICLES, type VehicleKey } from "../lib/vehicles";
import { notify, onlineSince } from "./hub";
import { ONLINE_LIST_M } from "./presence";
import { HttpError } from "./http";
import { grant } from "./rewards";
import { areFriends, friendIds } from "./rooms";
import { canSimulate } from "./session";
import { partyTag } from "@/lib/asks";
import { arenaMe, footFlags, isDead } from "./arena";

/** A driver who hasn't reported for this long has parked (closed the 3D city). */
const FRESH_MS = 8_000;
/** Strangers see you once you're this far from where your drive started. */
const PRIVATE_START_M = 300;
const VIEW_M = 1500;
/** A gap this long between reports starts a new drive (and a new private start point). */
const NEW_DRIVE_MS = 10 * 60_000;
/** Round state is kept this long after the start for late warps. */
const WARP_WINDOW_MS = 20_000;

export type DriveReport = {
  lat?: number;
  lng?: number;
  alt: number;
  yaw: number;
  speed: number;
  vehicle: string;
  color?: string;
  sim?: boolean;
  /** Viewers following real GPS: where to look (nothing is stored). */
  here?: LatLng;
  /** On foot (Street Arena): lib/arena/protocol F_* flags, aim pitch, gun index. */
  flags?: number;
  pitch?: number;
  weapon?: number;
};

export type OtherDriver = {
  id: string;
  name: string;
  avatar: string;
  level: number;
  vehicle: VehicleKey;
  color: string;
  lat: number;
  lng: number;
  alt: number;
  yaw: number;
  speed: number;
  /** Server time of this sample, for interpolation. */
  at: number;
  friend: boolean;
  party: boolean;
  /** On foot: F_* flags (F_FOOT set; F_DEAD when down), aim pitch, gun, health, passive. */
  flags: number;
  pitch: number;
  weapon: number;
  hp: number;
  passive: boolean;
};

export const isVirtual = (u: User, sim?: boolean) => u.remotePlay || (!!sim && canSimulate(u.role));

// Friends change rarely; presence asks a few times a second.
const friendCache = new Map<string, { at: number; ids: Set<string> }>();
async function friendsOf(userId: string) {
  const hit = friendCache.get(userId);
  if (hit && Date.now() - hit.at < 60_000) return hit.ids;
  const ids = new Set(await friendIds(userId));
  if (friendCache.size > 5000) friendCache.clear();
  friendCache.set(userId, { at: Date.now(), ids });
  return ids;
}

/** Local metres between a point and the segment a→b (the last ~250 ms of driving). */
function segDist(p: LatLng, a: LatLng, b: LatLng) {
  const kx = 111_320 * Math.cos((p.lat * Math.PI) / 180), ky = 110_540;
  const ax = (a.lng - p.lng) * kx, ay = (a.lat - p.lat) * ky, bx = (b.lng - p.lng) * kx, by = (b.lat - p.lat) * ky;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const k = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + dx * k, ay + dy * k);
}

// ---------------------------------------------------------------- presence
export async function report(u: User, d: DriveReport) {
  const now = Date.now();
  const level = levelForXp(u.xp);
  const prev = await prisma.driveState.findUnique({ where: { userId: u.id } });
  let vehicle = drivenVehicle(d.vehicle, level);
  let here: LatLng;
  let rejected = false;
  let party: PartyWithMembers | null = null;
  const partyId = prev?.partyId ?? (prev ? null : (await prisma.drivePartyMember.findFirst({ where: { userId: u.id }, orderBy: { joinedAt: "desc" } }))?.partyId ?? null);
  if (partyId) party = await loadParty(partyId);
  if (party && !party.members.some((m) => m.userId === u.id)) party = null;
  // Rounds of a ground-only game are driven on wheels.
  if (party?.status === "LIVE" && PARTY_GAMES[party.game as PartyGame]?.groundOnly && VEHICLES[vehicle].flies) vehicle = "car";

  if (d.lat != null && d.lng != null) {
    if (!isVirtual(u, d.sim)) throw new HttpError(403, t("Switch to Play from home to drive the 3D city"));
    here = { lat: d.lat, lng: d.lng };
    const fresh = prev && now - prev.updatedAt.getTime() < NEW_DRIVE_MS;
    // No teleporting past the fastest vehicle (+ slack for a hiccup in the stream).
    if (fresh) {
      const dt = Math.max(0.2, (now - prev.updatedAt.getTime()) / 1000);
      const maxMps = (S.driveSpeedKmh * Math.max(VEHICLES[vehicle].speed, VEHICLES[prev.vehicle as VehicleKey]?.speed ?? 1)) / 3.6;
      if (distanceM(prev, here) > maxMps * dt * 1.6 + 25) {
        rejected = true;
        here = { lat: prev.lat, lng: prev.lng };
      }
    }
    const data = {
      name: u.username, avatar: u.avatar, level, lat: here.lat, lng: here.lng,
      alt: Math.max(0, Math.min(VEHICLES[vehicle].ceiling ?? 0, d.alt)), yaw: d.yaw, speed: d.speed, vehicle, color: isPaint(d.color) ? d.color : "#d7263d", virtual: true,
      ...(fresh ? {} : { startLat: here.lat, startLng: here.lng }),
      partyId: party?.id ?? null,
      flags: footFlags(d.flags), pitch: Math.max(-1.5, Math.min(1.5, d.pitch ?? 0)), weapon: d.weapon === BARE_IDX ? BARE_IDX : Math.max(0, Math.min(WEAPON_BY_IDX.length - 1, Math.round(d.weapon ?? 0))),
    };
    await prisma.driveState.upsert({ where: { userId: u.id }, create: { userId: u.id, startLat: here.lat, startLng: here.lng, ...data }, update: data });
    if (party?.status === "LIVE" && !rejected && fresh) party = await playStep(party, u.id, prev, here, vehicle);
  } else {
    if (!d.here) throw new HttpError(400, t("lat/lng required"));
    here = d.here;
  }
  if (party) party = await tickParty(party);

  const others = await othersAround(u.id, here, party);
  return { serverTime: Date.now(), vehicle, rejected, others, party: party ? partyView(party, u.id, others, here) : null, me: prev ? arenaMe(prev) : null };
}

async function othersAround(userId: string, here: LatLng, party: PartyWithMembers | null): Promise<OtherDriver[]> {
  const box = bbox(here, VIEW_M);
  const since = new Date(Date.now() - FRESH_MS);
  const members = new Set(party?.members.map((m) => m.userId) ?? []);
  const rows = await prisma.driveState.findMany({
    where: {
      userId: { not: userId },
      updatedAt: { gt: since },
      OR: [{ lat: { gte: box.minLat, lte: box.maxLat }, lng: { gte: box.minLng, lte: box.maxLng } }, ...(party ? [{ partyId: party.id }] : [])],
    },
    orderBy: { updatedAt: "desc" },
    take: 60,
  });
  const friends = await friendsOf(userId);
  return rows
    .filter((r) => members.has(r.userId) || friends.has(r.userId) || (r.virtual && distanceM({ lat: r.startLat, lng: r.startLng }, r) > PRIVATE_START_M))
    .map((r) => ({
      id: r.userId, name: r.name, avatar: r.avatar, level: r.level, vehicle: drivenVehicle(r.vehicle, 99), color: r.color,
      lat: r.lat, lng: r.lng, alt: r.alt, yaw: r.yaw, speed: r.speed, at: r.updatedAt.getTime(), friend: friends.has(r.userId), party: members.has(r.userId),
      flags: r.flags | (isDead(r) ? F_DEAD : 0), pitch: r.pitch, weapon: r.weapon, hp: isDead(r) ? 0 : r.hp, passive: r.passive || r.level < ROOKIE_LEVEL,
    }));
}

/** Leaving the 3D city: stop showing this player's vehicle right away. */
export async function park(userId: string) {
  await prisma.driveState.updateMany({ where: { userId }, data: { updatedAt: new Date(0) } });
}

// ---------------------------------------------------------------- parties
type PartyWithMembers = DriveParty & { members: DrivePartyMember[] };

const loadParty = (id: string) => prisma.driveParty.findUnique({ where: { id }, include: { members: { orderBy: { joinedAt: "asc" } } } });
const stateOf = (p: DriveParty) => (p.state as PartyState | null) ?? null;

export async function myParty(userId: string) {
  const m = await prisma.drivePartyMember.findFirst({ where: { userId }, orderBy: { joinedAt: "desc" } });
  return m ? loadParty(m.partyId) : null;
}

/**
 * Games together (going to the host, a round in the 3D city) are played from home; a party
 * itself is not: friends on their real GPS open or join one to find where to meet (Vasatyab).
 */
function assertCanParty(u: User, sim?: boolean) {
  if (!isVirtual(u, sim)) throw new HttpError(403, t("Party games are for Play from home — switch it on to join your friends"));
}

export async function createParty(u: User, _sim?: boolean) {
  await leaveParty(u.id);
  for (let i = 0; i < 5; i++) {
    const party = await prisma.driveParty
      .create({ data: { code: newPartyCode(), hostId: u.id, members: { create: { userId: u.id, name: u.username, avatar: u.avatar } } }, include: { members: true } })
      .catch(() => null); // code taken: try another
    if (party) {
      await prisma.driveState.updateMany({ where: { userId: u.id }, data: { partyId: party.id } });
      return party;
    }
  }
  throw new HttpError(503, t("Couldn't open a party — try again"));
}

export async function joinParty(u: User, code: string, _sim?: boolean) {
  const c = code.trim().toUpperCase();
  if (!isPartyCode(c)) throw new HttpError(400, t("Party codes are 6 letters and numbers"));
  const party = await prisma.driveParty.findUnique({ where: { code: c }, include: { members: true } });
  if (!party) throw new HttpError(404, t("No party with that code"));
  if (party.members.some((m) => m.userId === u.id)) return party;
  if (party.members.length >= PARTY_MAX) throw new HttpError(409, t("That party is full"));
  await leaveParty(u.id);
  await prisma.drivePartyMember.create({ data: { partyId: party.id, userId: u.id, name: u.username, avatar: u.avatar } });
  await prisma.driveState.updateMany({ where: { userId: u.id }, data: { partyId: party.id } });
  await notify(party.hostId, () => ({ kind: "social", title: t("{avatar} {name} joined your party", { avatar: u.avatar, name: u.username }) }));
  return (await loadParty(party.id))!;
}

export async function leaveParty(userId: string) {
  const mine = await prisma.drivePartyMember.findMany({ where: { userId } });
  for (const m of mine) {
    await prisma.drivePartyMember.deleteMany({ where: { id: m.id } });
    const p = await loadParty(m.partyId);
    if (!p) continue;
    if (!p.members.length) await prisma.driveParty.deleteMany({ where: { id: p.id } });
    else if (p.hostId === userId) await prisma.driveParty.update({ where: { id: p.id }, data: { hostId: p.members[0].userId } });
  }
  await prisma.driveState.updateMany({ where: { userId }, data: { partyId: null } });
}

/** Invites per party (each player is pinged once). */
const INVITES_MAX = 40;

/** Friends anywhere, or players online near me (the Online now list), may be invited. */
export async function inviteToParty(u: User, partyId: string, userId: string) {
  const p = await loadParty(partyId);
  if (!p || !p.members.some((m) => m.userId === u.id)) throw new HttpError(403, t("You're not in this party"));
  if (userId === u.id || p.members.some((m) => m.userId === userId)) return;
  if (!(await areFriends(u.id, userId))) {
    const them = await prisma.user.findUnique({ where: { id: userId }, select: { banned: true, lastSeenAt: true, lastLat: true, lastLng: true } });
    const near =
      !!them && !them.banned && !!them.lastSeenAt && them.lastSeenAt > onlineSince() && u.lastLat != null && u.lastLng != null && them.lastLat != null && them.lastLng != null &&
      distanceM({ lat: u.lastLat, lng: u.lastLng }, { lat: them.lastLat, lng: them.lastLng }) <= ONLINE_LIST_M;
    if (!near) throw new HttpError(403, t("You can invite friends, and players online near you"));
  }
  // Already invited: no second ping.
  if (p.invited.includes(userId)) return;
  if (p.invited.length >= INVITES_MAX) throw new HttpError(429, t("That's plenty of invites — give them a minute to answer"));
  await prisma.driveParty.update({ where: { id: p.id }, data: { invited: { push: userId } } });
  // Tagged: the game shows it as a card with Join (lib/asks.ts) — one tap, on the map or in the 3D city.
  await notify(userId, () => ({
    kind: "social",
    tag: partyTag(p.code),
    title: t("🎉 {name} invited you to play together in the 3D city", { name: u.username }),
    body: t("Tap Join on the invite — or enter code {code} in Play together.", { code: p.code }),
  }));
}

/** Parties friends invited me to that are still around. */
export async function invitesFor(userId: string) {
  const rows = await prisma.driveParty.findMany({
    where: { invited: { has: userId }, updatedAt: { gt: new Date(Date.now() - 3600_000) } },
    include: { members: true },
    orderBy: { updatedAt: "desc" },
    take: 5,
  });
  return rows.filter((p) => !p.members.some((m) => m.userId === userId)).map((p) => ({ id: p.id, code: p.code, host: p.members.find((m) => m.userId === p.hostId)?.name ?? "", players: p.members.length, game: p.game }));
}

export async function startRound(u: User, partyId: string, game: PartyGame, start: LatLng & { yaw: number }, points?: LatLng[]) {
  const p = await loadParty(partyId);
  if (!p || !p.members.some((m) => m.userId === u.id)) throw new HttpError(403, t("You're not in this party"));
  if (p.hostId !== u.id) throw new HttpError(403, t("Only the host can start a round"));
  if (p.status === "LIVE") throw new HttpError(409, t("A round is already running"));
  const def = PARTY_GAMES[game];
  if (p.members.length < def.min) throw new HttpError(400, t("{game} needs at least {n} players", { game: t(def.name), n: def.min }));
  const me = await prisma.driveState.findUnique({ where: { userId: u.id } });
  if (!me || Date.now() - me.updatedAt.getTime() > FRESH_MS || distanceM(me, start) > 150) throw new HttpError(400, t("Start the round from where your car is"));
  const bad = checkPoints(game, start, points);
  if (bad) throw new HttpError(400, t(bad));

  const prevRound = stateOf(p)?.round ?? 0;
  const ids = p.members.map((m) => m.userId);
  const state: PartyState = {
    game,
    round: prevRound + 1,
    start,
    ids,
    progress: {},
    finished: {},
    ...(game === "race" ? { cps: points } : {}),
    ...(game === "coins" ? { coins: points, taken: {} } : {}),
    // No tag in the first moments: everyone gets to pull away from the grid.
    ...(game === "tag" ? { it: ids[Math.floor(Math.random() * ids.length)], itSince: Date.now() + COUNTDOWN_MS, itMs: {}, lastTagAt: Date.now() + COUNTDOWN_MS } : {}),
  };
  const startsAt = new Date(Date.now() + COUNTDOWN_MS);
  const ok = await prisma.driveParty.updateMany({
    where: { id: p.id, version: p.version, status: { not: "LIVE" } },
    data: { game, status: "LIVE", state: state as unknown as Prisma.InputJsonValue, version: { increment: 1 }, startsAt, endsAt: new Date(startsAt.getTime() + def.seconds * 1000) },
  });
  if (!ok.count) throw new HttpError(409, t("A round is already running"));
  await prisma.drivePartyMember.updateMany({ where: { partyId: p.id }, data: { score: 0, place: null, reward: null } });
  // Everyone lines up on the start grid: their game position moves there too, so the
  // play-from-home speed check doesn't refuse the next report.
  const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, remotePlay: true, role: true } });
  for (const x of users) {
    const spot = gridSpot(start, ids.indexOf(x.id));
    await prisma.driveState.updateMany({ where: { userId: x.id }, data: { lat: spot.lat, lng: spot.lng, alt: 0, yaw: spot.yaw, speed: 0 } });
    if (x.remotePlay || canSimulate(x.role)) await prisma.user.update({ where: { id: x.id }, data: { lastLat: spot.lat, lastLng: spot.lng, locAt: new Date() } });
  }
  for (const id of ids)
    if (id !== u.id) await notify(id, () => ({ kind: "event", link: "play", title: t("{emoji} {game} is starting!", { emoji: def.emoji, game: t(def.name) }) }));
  return (await loadParty(p.id))!;
}

/** Apply one player's move to the running round. Retries on a concurrent write. */
async function playStep(p: PartyWithMembers, userId: string, from: DriveState, to: LatLng, vehicle: VehicleKey): Promise<PartyWithMembers> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const s = stateOf(p);
    const now = Date.now();
    if (!s || p.status !== "LIVE" || !p.startsAt || now < p.startsAt.getTime() || !s.ids.includes(userId)) return p;
    if (PARTY_GAMES[s.game].groundOnly && VEHICLES[vehicle].flies) return p;
    const next: PartyState = JSON.parse(JSON.stringify(s));
    let changed = false;
    if (s.game === "race" && s.cps && next.finished[userId] == null) {
      const i = next.progress[userId] ?? 0;
      if (i < s.cps.length && segDist(s.cps[i], from, to) <= CHECKPOINT_M) {
        next.progress[userId] = i + 1;
        if (i + 1 === s.cps.length) next.finished[userId] = now - p.startsAt.getTime();
        changed = true;
      }
    } else if (s.game === "coins" && s.coins) {
      s.coins.forEach((c, i) => {
        if (next.taken![i] || segDist(c, from, to) > COIN_M) return;
        next.taken![i] = userId;
        next.progress[userId] = (next.progress[userId] ?? 0) + 1;
        changed = true;
      });
    } else if (s.game === "tag" && s.it && now - (s.lastTagAt ?? 0) > TAG_COOLDOWN_MS) {
      const fresh = await prisma.driveState.findMany({ where: { userId: { in: s.ids.filter((id) => id !== userId) }, updatedAt: { gt: new Date(now - 3000) } } });
      const touching = fresh.filter((o) => !VEHICLES[o.vehicle as VehicleKey]?.flies && segDist(o, from, to) <= TAG_M);
      const newIt = s.it === userId ? touching[0]?.userId : touching.some((o) => o.userId === s.it) ? userId : undefined;
      if (newIt) {
        next.itMs![s.it] = (next.itMs![s.it] ?? 0) + Math.max(0, now - Math.max(s.itSince ?? now, p.startsAt.getTime()));
        next.it = newIt;
        next.itSince = now;
        next.lastTagAt = now;
        changed = true;
      }
    }
    if (!changed) return p;
    const ok = await prisma.driveParty.updateMany({ where: { id: p.id, version: p.version }, data: { state: next as unknown as Prisma.InputJsonValue, version: { increment: 1 } } });
    const fresh = await loadParty(p.id);
    if (!fresh) return p;
    if (ok.count) return fresh;
    p = fresh; // someone else wrote first: replay this move on their state
  }
  return p;
}

/** End a finished round (pay out once), drop players who left. Safe from any request. */
async function tickParty(p: PartyWithMembers): Promise<PartyWithMembers> {
  const now = Date.now();
  const s = stateOf(p);
  if (p.status === "LIVE" && s && p.startsAt && p.endsAt) {
    const done =
      now >= p.endsAt.getTime() ||
      (s.game === "race" && s.ids.every((id) => s.finished[id] != null || !p.members.some((m) => m.userId === id))) ||
      (s.game === "coins" && !!s.coins && Object.keys(s.taken ?? {}).length >= s.coins.length);
    if (done) await endRound(p, s);
    return (await loadParty(p.id)) ?? p;
  }
  if (p.status !== "LIVE" && now - p.updatedAt.getTime() > 30_000) {
    const states = await prisma.driveState.findMany({ where: { userId: { in: p.members.map((m) => m.userId) } }, select: { userId: true, updatedAt: true } });
    const seen = new Map(states.map((x) => [x.userId, x.updatedAt.getTime()]));
    for (const m of p.members) if (now - (seen.get(m.userId) ?? m.joinedAt.getTime()) > PARTY_IDLE_MS) await leaveParty(m.userId);
    return (await loadParty(p.id)) ?? p;
  }
  return p;
}

async function endRound(p: PartyWithMembers, s: PartyState) {
  // Only the request that flips LIVE → ENDED pays out.
  const ok = await prisma.driveParty.updateMany({ where: { id: p.id, version: p.version, status: "LIVE" }, data: { status: "ENDED", version: { increment: 1 }, endsAt: new Date() } });
  if (!ok.count) return;
  const players = s.ids.filter((id) => p.members.some((m) => m.userId === id));
  const table = standings(s, players, p.startsAt!.getTime());
  const dayStart = new Date();
  dayStart.setUTCHours(0, 0, 0, 0);
  for (const row of table) {
    const paid = await prisma.drivePartyMember.count({ where: { userId: row.userId, rewardedAt: { gte: dayStart } } });
    // Medals only since the redesign: coin prizes come back with the 3D city's game layer (settings.ts cityGames).
    const prize = S.cityGames && paid < PARTY_REWARDS_PER_DAY ? partyPrize(s.game, row.place, table.length, row.score) : null;
    if (prize) await grant(row.userId, { coins: prize.coins, xp: prize.xp });
    const medal = row.place === 1 ? "🥇" : row.place === 2 ? "🥈" : row.place === 3 ? "🥉" : `#${row.place}`;
    await prisma.drivePartyMember.updateMany({
      where: { partyId: p.id, userId: row.userId },
      data: { score: row.score, place: row.place, reward: prize ? `${medal} +${prize.coins}🪙 +${prize.xp} XP` : medal, ...(prize ? { rewardedAt: new Date() } : {}) },
    });
  }
}

/** The party's arena match, while it can still be going (relayed ones are cleared when they close). */
const arenaOf = (p: DriveParty): PartyArena | null =>
  p.arena && (p.arenaKind === "relay" || p.arenaKind === "ws") && p.arenaMode && p.arenaAt && Date.now() - p.arenaAt.getTime() < 2 * 3600_000 ? { id: p.arena, kind: p.arenaKind, mode: p.arenaMode } : null;

function partyView(p: PartyWithMembers, userId: string, others: Pick<OtherDriver, "id" | "vehicle" | "lat" | "lng">[], here?: LatLng | null): PartyView {
  const s = stateOf(p);
  const seen = new Map(others.map((o) => [o.id, o]));
  const startsAt = p.startsAt?.getTime() ?? null;
  const idx = s?.ids.indexOf(userId) ?? -1;
  const warp = s && startsAt && idx >= 0 && p.status === "LIVE" && Date.now() < startsAt + WARP_WINDOW_MS ? { ...gridSpot(s.start, idx), round: s.round } : null;
  return {
    id: p.id,
    code: p.code,
    hostId: p.hostId,
    game: (p.game as PartyGame) ?? "race",
    status: p.status as PartyView["status"],
    startsAt,
    endsAt: p.endsAt?.getTime() ?? null,
    members: p.members.map((m) => ({
      userId: m.userId, name: m.name, avatar: m.avatar, vehicle: seen.get(m.userId)?.vehicle ?? null, score: m.score, place: m.place, reward: m.reward,
      online: m.userId === userId || seen.has(m.userId),
      dist: m.userId === userId ? 0 : here && seen.has(m.userId) ? Math.round(distanceM(here, seen.get(m.userId)!) / 10) * 10 : null,
    })),
    state: s,
    warp,
    arena: arenaOf(p),
  };
}

export async function partyViewFor(userId: string) {
  const p = await myParty(userId);
  if (!p) return null;
  const ticked = await tickParty(p);
  const states = await prisma.driveState.findMany({ where: { userId: { in: ticked.members.map((m) => m.userId) }, updatedAt: { gt: new Date(Date.now() - FRESH_MS) } } });
  const mine = states.find((r) => r.userId === userId);
  return partyView(ticked, userId, states.filter((r) => r.userId !== userId).map((r) => ({ id: r.userId, vehicle: drivenVehicle(r.vehicle, 99), lat: r.lat, lng: r.lng })), mine ?? null);
}

/** The party's Street Arena match on the realtime server (relayed ones are set by server/arenaRelay.ts), or none. */
export async function setPartyArena(u: User, partyId: string | undefined, id: string | null, mode?: string) {
  const p = partyId ? await loadParty(partyId) : await myParty(u.id);
  if (!p || !p.members.some((m) => m.userId === u.id)) throw new HttpError(403, t("You're not in this party"));
  if (id === null) {
    // Only the match's own host clears it (a member leaving doesn't end it for everyone).
    if (p.hostId === u.id) await prisma.driveParty.update({ where: { id: p.id }, data: { arena: null, arenaKind: null, arenaMode: null, arenaAt: null } });
    return;
  }
  if (p.hostId !== u.id) throw new HttpError(403, t("Only the host can start a round"));
  if (!isMode(mode)) throw new HttpError(400, "mode");
  await prisma.driveParty.update({ where: { id: p.id }, data: { arena: id, arenaKind: "ws", arenaMode: mode, arenaAt: new Date() } });
  // Members already in the 3D city are pulled in; the others hear about it.
  const def = MODES[mode];
  for (const m of p.members)
    if (m.userId !== u.id) await notify(m.userId, () => ({ kind: "event", link: "play", title: t("{emoji} {name} started {mode} for the party — open the 3D city to join", { emoji: def.emoji, name: u.username, mode: t(def.name) }) }));
}

/** Go to the party's host: my car moves right behind theirs (so we see each other and can play). */
export async function gatherAtHost(u: User, sim?: boolean) {
  assertCanParty(u, sim);
  const p = await myParty(u.id);
  if (!p) throw new HttpError(400, t("You're not in a party"));
  if (p.hostId === u.id) return null;
  const hostName = p.members.find((m) => m.userId === p.hostId)?.name ?? "";
  const [host, me] = await Promise.all([prisma.driveState.findUnique({ where: { userId: p.hostId } }), prisma.driveState.findUnique({ where: { userId: u.id } })]);
  if (!host || Date.now() - host.updatedAt.getTime() > FRESH_MS) throw new HttpError(409, t("{name} isn't in the 3D city right now", { name: hostName }));
  if (!me) throw new HttpError(400, t("Open the 3D city first"));
  const idx = Math.max(1, p.members.findIndex((m) => m.userId === u.id));
  const spot = gridSpot({ lat: host.lat, lng: host.lng, yaw: host.yaw }, idx);
  // My game position moves too, so the next report isn't refused as a teleport.
  await prisma.driveState.update({ where: { userId: u.id }, data: { lat: spot.lat, lng: spot.lng, alt: 0, yaw: spot.yaw, speed: 0 } });
  await prisma.user.update({ where: { id: u.id }, data: { lastLat: spot.lat, lastLng: spot.lng, locAt: new Date() } });
  return spot;
}
