// Random video chat (lib/vchat.ts, server/vchat.ts). GET: a waiting phone's poll (matched / waiting /
// idle, with how many are around). POST: join the queue, leave it, or block / report the person on screen.
// Once matched, the chat itself is an ordinary call: /api/calls carries its signals and its end (Next = "skip").
import { z } from "zod";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { vchatBan, vchatBlock, vchatJoin, vchatLeave, vchatPoll } from "@/server/vchat";
import { REPORT_REASONS } from "@/lib/vchat";
import { fmtNum, t } from "@/lib/i18n";

export const GET = route(async () => {
  const u = await requireUser();
  return vchatPoll(u.id);
});

const Schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("join"), near: z.boolean().default(false), lang: z.string().regex(/^[a-z]{2}$/).optional() }),
  z.object({ action: z.literal("leave") }),
  z.object({ action: z.literal("block"), callId: z.string(), reason: z.enum(REPORT_REASONS).optional() }),
]);

export const POST = route(async (req) => {
  const u = await requireUser();
  const d = await body(req, Schema);
  if (d.action === "leave") {
    await vchatLeave(u.id);
    return { ok: true };
  }
  if (d.action === "block") {
    if (!(await vchatBlock(u.id, d.callId, d.reason ?? null))) throw new HttpError(404, t("Call not found"));
    return { ok: true };
  }
  if (u.banned) throw new HttpError(403, t("Your account can't use video chat"));
  const until = await vchatBan(u.id);
  if (until) throw new HttpError(403, t("Several people reported you — video chat is closed to you for {h} hours", { h: fmtNum(Math.max(1, Math.ceil((until.getTime() - Date.now()) / 3600_000))) }));
  return vchatJoin(u, d.near, d.lang ?? null);
});
