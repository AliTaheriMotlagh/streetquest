// Meet new people (/api/meet, server/meet.ts): 18+ cards, browsing, like / pass, a match that opens a private chat,
// unmatch and block. Browsing sees every card in the e2e database, so each test looks for its own people by id.
import { expect, test } from "@playwright/test";
import { Player } from "../helpers";

type Card = { id: string; name: string; age: number; shared: string[]; likedMe: boolean; km: number | null; photo: string | null };
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const card = (p: Player, name: string, extra: Record<string, unknown> = {}) => p.post<{ profile: { name: string; photo: string | null } }>("/api/meet", { action: "save", name, birthYear: 1995, city: "Kish", interests: ["sea", "food"], looking: "chat", ...extra });
/** Leave no visible cards behind: browsing shows everyone's, and old ones would crowd later runs' first page. */
const hide = (...ps: Player[]) => Promise.all(ps.map((p) => p.post("/api/meet", { action: "visible", on: false })));
const seen = async (p: Player, id: string) => (await p.get<{ people: Card[] }>("/api/meet?browse=1")).data.people?.find((c) => c.id === id) ?? null;

test("cards are 18+, and browsing needs your own", async ({ baseURL }) => {
  const p = await Player.create(baseURL!);
  expect((await p.get<{ profile: null }>("/api/meet?me=1")).data.profile).toBeNull();
  expect((await p.get("/api/meet?browse=1")).status).toBe(400);
  const young = await card(p, "Kid", { birthYear: new Date().getFullYear() - 16 });
  expect(young.status).toBe(400);
  const ok = await card(p, "Sara", { photo: PNG });
  expect(ok.status).toBe(200);
  expect(ok.data.profile.name).toBe("Sara");
  expect(ok.data.profile.photo).toMatch(/^\/api\/meet\/photo\//);
  expect((await p.get("/api/meet?me=1")).status).toBe(200);
  await hide(p);
  await p.dispose();
});

test("two likes make a match: they can message each other; a pass or unmatch ends it", async ({ baseURL }) => {
  const [a, b] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  const [aId, bId] = [(await a.me()).id, (await b.me()).id];
  await card(a, "Ali");
  await card(b, "Bita", { interests: ["sea", "music"], photo: PNG });
  const bita = await seen(a, bId);
  expect(bita).toMatchObject({ name: "Bita", age: new Date().getFullYear() - 1995, shared: ["sea"] });
  // Her photo is served to signed-in people only.
  expect((await a.get(bita!.photo!)).status).toBe(200);

  expect((await a.post<{ match: boolean }>("/api/meet", { action: "like", userId: bId })).data.match).toBe(false);
  expect(await seen(a, bId), "answered people don't come back").toBeNull();
  expect((await seen(b, aId))?.likedMe).toBe(true);
  const room = `dm:${[aId, bId].sort().join(":")}`;
  expect((await a.post("/api/chat", { room, body: "salam" })).status, "no chat before a match").not.toBe(200);
  expect((await b.post<{ match: boolean }>("/api/meet", { action: "like", userId: aId })).data.match).toBe(true);
  expect((await a.get<{ matches: { id: string }[] }>("/api/meet?matches=1")).data.matches.map((m) => m.id)).toContain(bId);
  expect((await a.post("/api/chat", { room, body: "salam" })).status).toBe(200);
  const inbox = await b.get<{ items: { title: string }[] }>("/api/notifications");
  expect(inbox.data.items.some((i) => /match/i.test(i.title))).toBe(true);

  expect((await a.post("/api/meet", { action: "unmatch", userId: bId })).status).toBe(200);
  expect((await b.get<{ matches: { id: string }[] }>("/api/meet?matches=1")).data.matches.map((m) => m.id)).not.toContain(aId);
  expect((await a.post("/api/chat", { room, body: "still?" })).status).not.toBe(200);
  await hide(a, b);
  await Promise.all([a.dispose(), b.dispose()]);
});

test("block or hide: never shown again, photo gone too", async ({ baseURL }) => {
  const [a, b, c] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!), Player.create(baseURL!)]);
  const [aId, bId, cId] = [(await a.me()).id, (await b.me()).id, (await c.me()).id];
  await Promise.all([card(a, "Arash"), card(b, "Bahar", { photo: PNG }), card(c, "Cyrus")]);
  expect(await seen(b, aId)).toBeTruthy();
  expect((await a.post("/api/meet", { action: "block", userId: bId, reason: "spam" })).status).toBe(200);
  expect(await seen(a, bId)).toBeNull();
  expect(await seen(b, aId), "a block hides both ways").toBeNull();
  expect((await a.get(`/api/meet/photo/${bId}`)).status).toBe(404);
  expect((await b.post("/api/meet", { action: "like", userId: aId })).status).toBe(404);
  // Hidden: off everyone's list until shown again.
  expect(await seen(c, bId)).toBeTruthy();
  expect((await b.post("/api/meet", { action: "visible", on: false })).status).toBe(200);
  expect(await seen(c, bId)).toBeNull();
  expect((await c.get(`/api/meet/photo/${bId}`)).status).toBe(404);
  await hide(a, c);
  await Promise.all([a.dispose(), b.dispose(), c.dispose()]);
});
