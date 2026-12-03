// Admin → Reviews: reported and hidden store reviews first (GET ?q= filters by place or words); hide, show or delete one (POST).
import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { body, route } from "@/server/http";
import { adminReviewAction, adminReviews } from "@/server/reviews";

export const GET = route(async (req) => {
  await requireAdmin();
  return { reviews: await adminReviews((new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 80)) };
});

const Action = z.object({ action: z.enum(["hide", "unhide", "delete"]), id: z.string().max(40) });

export const POST = route(async (req) => {
  await requireAdmin();
  const d = await body(req, Action);
  return adminReviewAction(d.id, d.action);
});
