// Store reviews (/api/reviews, server/reviews.ts, lib/reviews.ts): write / edit / delete one per place, the summary,
// helpful marks, three reports hide a review, the shop owner answers (and can't review their own shop), admin actions.
import { expect, test } from "@playwright/test";
import { adminPlayer, expectOk, fund, Player, randomSpot } from "../helpers";

type Sum = { count: number; avg: number; dist: number[] };
type R = { id: string; stars: number; body: string; reply: string; helpful: number; votedByMe: boolean; mine: boolean };
type State = { key: string; summary: Sum; reviews: R[]; mine: { stars: number; body: string; hidden: boolean } | null; canReply: boolean };

const place = () => ({ placeKey: `torob:${Math.floor(Math.random() * 1e9)}`, lat: 35.7 + Math.random() / 100, lng: 51.4 + Math.random() / 100 });
const q = (p: { placeKey: string; lat: number; lng: number }) => `placeKey=${encodeURIComponent(p.placeKey)}&lat=${p.lat}&lng=${p.lng}`;

test("write, edit, read, sort and delete a review; rules refuse links, phones and bad stars", async ({ baseURL }) => {
  const [a, b] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  const p = place();
  const empty = expectOk(await a.get<State>(`/api/reviews?${q(p)}`)).data;
  expect(empty.summary.count).toBe(0);
  expect(empty.mine).toBeNull();

  expect((await a.post("/api/reviews", { ...p, stars: 0 })).status).toBe(400);
  expect((await a.post("/api/reviews", { ...p, stars: 4, body: "زنگ بزنید ۰۹۱۲۳۴۵۶۷۸۹" })).status).toBe(400);
  expect((await a.post("/api/reviews", { ...p, stars: 4, body: "see www.example.ir" })).status).toBe(400);

  const one = expectOk(await a.post<State>("/api/reviews", { ...p, placeName: "Test shop", stars: 2, body: "  کند بود  " })).data;
  expect(one.summary).toMatchObject({ count: 1, avg: 2 });
  expect(one.mine).toMatchObject({ stars: 2, body: "کند بود" });
  // Writing again edits it: still one.
  const edited = expectOk(await a.post<State>("/api/reviews", { ...p, stars: 4, body: "بهتر شد" })).data;
  expect(edited.summary).toMatchObject({ count: 1, avg: 4 });
  expectOk(await b.post("/api/reviews", { ...p, stars: 5 }));

  const seen = expectOk(await b.get<State>(`/api/reviews?${q(p)}&sort=low`)).data;
  expect(seen.summary).toMatchObject({ count: 2, avg: 4.5, dist: [0, 0, 0, 1, 1] });
  expect(seen.reviews.map((r) => r.stars)).toEqual([4, 5]);
  expect(seen.reviews.find((r) => r.stars === 5)?.mine).toBe(true);

  expect((await a.post("/api/reviews", {})).status).toBe(400);
  const del = await a.ctx.delete(`/api/reviews?${q(p)}`);
  expect(del.status()).toBe(200);
  expect(((await del.json()) as State).summary.count).toBe(1);
  await Promise.all([a.dispose(), b.dispose()]);
});

test("helpful marks count once; three reports hide a review", async ({ baseURL }) => {
  const writer = await Player.create(baseURL!);
  const others = await Promise.all([0, 1, 2].map(() => Player.create(baseURL!)));
  const p = place();
  expectOk(await writer.post("/api/reviews", { ...p, stars: 1, body: "Cold food, rude staff" }));
  const id = expectOk(await others[0].get<State>(`/api/reviews?${q(p)}`)).data.reviews[0].id;

  expect((await writer.post("/api/reviews", { vote: id })).status).toBe(400); // not your own
  expect(expectOk(await others[0].post<{ helpful: number; votedByMe: boolean }>("/api/reviews", { vote: id })).data).toMatchObject({ helpful: 1, votedByMe: true });
  expect(expectOk(await others[0].post<{ helpful: number }>("/api/reviews", { vote: id })).data.helpful).toBe(0); // taken back
  expectOk(await others[1].post("/api/reviews", { vote: id }));

  for (const o of others) expectOk(await o.post("/api/reviews", { report: id, reason: "fake" }));
  expect(expectOk(await others[0].get<State>(`/api/reviews?${q(p)}`)).data.summary.count).toBe(0);
  expect(expectOk(await writer.get<State>(`/api/reviews?${q(p)}`)).data.mine?.hidden).toBe(true);

  const admin = await adminPlayer(baseURL!);
  const listed = expectOk(await admin.get<{ reviews: { id: string; hidden: boolean; reports: number }[] }>("/api/admin/reviews")).data.reviews.find((r) => r.id === id);
  expect(listed).toMatchObject({ hidden: true, reports: 3 });
  expectOk(await admin.post("/api/admin/reviews", { action: "unhide", id }));
  expect(expectOk(await others[0].get<State>(`/api/reviews?${q(p)}`)).data.summary.count).toBe(1);
  expectOk(await admin.post("/api/admin/reviews", { action: "delete", id }));
  expect((await writer.get<State>(`/api/reviews?${q(p)}`)).data.mine).toBeNull();
  expect((await writer.get("/api/admin/reviews")).status).toBe(403);
  await Promise.all([writer, admin, ...others].map((x) => x.dispose()));
});

test("a shop's owner answers reviews, can't review their own shop, and the public page shows them", async ({ baseURL }) => {
  const admin = await adminPlayer(baseURL!);
  const [owner, buyer] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  await owner.goTo(randomSpot());
  await fund(admin, (await owner.me()).id, 5000);
  expectOk(await owner.post("/api/shops", { action: "create", name: "Review Corner" }));
  const shopId = expectOk(await owner.get<{ shop: { id: string } }>("/api/shops/mine")).data.shop.id;
  const p = { placeKey: `shop:${shopId}`, lat: 35.7, lng: 51.4 };

  expect((await owner.post("/api/reviews", { ...p, stars: 5 })).status).toBe(403);
  expectOk(await buyer.post("/api/reviews", { ...p, placeName: "Review Corner", stars: 4, body: "Nice cups, fair prices" }));
  const st = expectOk(await owner.get<State>(`/api/reviews?${q(p)}`)).data;
  expect(st.canReply).toBe(true);
  const id = st.reviews[0].id;
  expect((await buyer.post("/api/reviews", { reply: id, text: "thanks" })).status).toBe(403);
  expect(expectOk(await owner.post<{ reply: string }>("/api/reviews", { reply: id, text: "Thank you — come again!" })).data.reply).toBe("Thank you — come again!");
  expect(expectOk(await buyer.get<State>(`/api/reviews?${q(p)}`)).data.reviews[0].reply).toBe("Thank you — come again!");

  // The public shop page lists it and puts the rating in its structured data.
  const html = await (await buyer.ctx.get(`/s/${shopId}`)).text();
  expect(html).toContain("Nice cups, fair prices");
  expect(html).toContain('"aggregateRating"');
  await Promise.all([admin, owner, buyer].map((x) => x.dispose()));
});
