// Search → Ads (/api/ads/near, lib/adsNear.ts): people's own ads round a point — approved, in an open shop
// within 50 km, toman — and nothing else (an item for sale, a waiting ad, a paused shop's ad).
import { expect, test } from "@playwright/test";
import { adminPlayer, expectOk, Player, randomSpot } from "../helpers";

type Ads = { ads: { id: string; title: string; price: number; shopId: string; shopName: string }[] };

test("approved ads near a point, nothing pending, nothing from a paused shop", async ({ baseURL }) => {
  const admin = await adminPlayer(baseURL!);
  const [seller, viewer] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  const at = randomSpot();
  await seller.goTo(at);
  expectOk(await seller.post("/api/shops", { action: "create", name: "Reza's things" }));
  const word = `Ad${Date.now().toString(36)}`;
  const add = (title: string, kind: string) => seller.post<{ product: { id: string; review: string } }>("/api/shops/products", { action: "create", title, kind, price: 2_500_000, currency: "toman", stock: 1 });
  const ad = expectOk(await add(`${word} bicycle`, "ad")).data.product;
  const item = expectOk(await add(`${word} lamp`, "item")).data.product;
  const near = async () => expectOk(await viewer.get<Ads>(`/api/ads/near?lat=${at.lat}&lng=${at.lng}`)).data.ads.filter((a) => a.title.startsWith(word));

  // A new seller's first listings wait for a moderator: not shown yet.
  if (ad.review === "pending") {
    expect(await near()).toEqual([]);
    expectOk(await admin.post("/api/admin/listings", { action: "decide", productId: ad.id, approve: true }));
  }
  if (item.review === "pending") expectOk(await admin.post("/api/admin/listings", { action: "decide", productId: item.id, approve: true }));
  const shown = await near();
  expect(shown.map((a) => a.id)).toEqual([ad.id]);
  expect(shown[0]).toMatchObject({ price: 2_500_000, shopName: "Reza's things" });

  // Far away (≈ 100 km north): not near.
  expect(expectOk(await viewer.get<Ads>(`/api/ads/near?lat=${at.lat + 0.9}&lng=${at.lng}`)).data.ads.some((a) => a.id === ad.id)).toBe(false);
  // A paused shop's ads go.
  expectOk(await seller.post("/api/shops", { action: "update", open: false }));
  expect(await near()).toEqual([]);
  expect((await viewer.get("/api/ads/near")).status).toBe(400);
  await Promise.all([admin.dispose(), seller.dispose(), viewer.dispose()]);
});
