// Search → Ads (lib/adsNear.ts, components/list/AdsList.tsx): people's own ads round a point — products of
// kind "ad" that passed moderation, in an open shop within 50 km — newest first. Divar's and Sheypoor's come
// from /api/local and /api/stores, which the phone already asks.
import { prisma } from "@/lib/db";
import { bbox } from "@/lib/geo";
import { t } from "@/lib/i18n";
import type { PeopleAd } from "@/lib/adsNear";
import { requireUser } from "@/server/auth";
import { HttpError, route } from "@/server/http";
import { listedCurrency } from "@/server/shops";

const NEAR_M = 50_000;

export const GET = route(async (req) => {
  await requireUser();
  const sp = new URL(req.url).searchParams;
  const lat = Number(sp.get("lat")), lng = Number(sp.get("lng"));
  if (!sp.has("lat") || !Number.isFinite(lat) || !Number.isFinite(lng)) throw new HttpError(400, t("lat/lng or q required"));
  const box = bbox({ lat, lng }, NEAR_M);
  const rows = await prisma.product.findMany({
    where: {
      kind: "ad",
      active: true,
      review: "ok",
      ...listedCurrency(),
      shop: { open: true, expiresAt: { gt: new Date() }, lat: { gte: box.minLat, lte: box.maxLat }, lng: { gte: box.minLng, lte: box.maxLng } },
    },
    select: { id: true, title: true, price: true, createdAt: true, photos: { select: { id: true }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], take: 1 }, shop: { select: { id: true, name: true, lat: true, lng: true } } },
    orderBy: { createdAt: "desc" },
    take: 120,
  });
  const ads: PeopleAd[] = rows.map((p) => ({ id: p.id, title: p.title, price: p.price, photo: p.photos[0] ? `/shop-img/${p.photos[0].id}` : null, shopId: p.shop.id, shopName: p.shop.name, lat: p.shop.lat, lng: p.shop.lng, at: p.createdAt.getTime() }));
  return { ads };
});
