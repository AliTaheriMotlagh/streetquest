// Meet new people (lib/meet.ts, server/meet.ts).
//   GET ?me=1              my card (null before I make one)
//   GET ?browse=1[&near=1] people to look at, best first (PAGE at a time; answered people never come back)
//   GET ?matches=1         people who liked me back
//   POST {action:"save", name, birthYear, city, bio, interests, looking, photo?: data URL | null}
//   POST {action:"like"|"pass", userId} → { match }    POST {action:"unmatch"|"block", userId, reason?}
//   POST {action:"visible", on}                         hide my card (or show it again)
import { z } from "zod";
import { fmtNum, t } from "@/lib/i18n";
import { BIO_MAX, checkProfile, INTEREST_KEYS, LOOKING_KEYS, MAX_INTERESTS, NAME_MAX } from "@/lib/meet";
import { REPORT_REASONS } from "@/lib/vchat";
import { requireUser } from "@/server/auth";
import { body, HttpError, route } from "@/server/http";
import { answer, block, browse, matches, meetLockedUntil, myProfile, saveProfile, setVisible, unmatch } from "@/server/meet";
import { decodePhoto, MAX_PHOTO_DATA_URL } from "@/server/photos";

export const GET = route(async (req) => {
  const u = await requireUser();
  const p = new URL(req.url).searchParams;
  if (p.get("matches") === "1") return { matches: await matches(u.id) };
  if (p.get("browse") === "1") {
    await locked(u.id);
    return browse(u.id, p.get("near") === "1");
  }
  return { profile: await myProfile(u.id) };
});

const id = z.string().min(5).max(40);
const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    name: z.string().max(NAME_MAX * 2),
    birthYear: z.number().int(),
    city: z.string().max(80).optional(),
    bio: z.string().max(BIO_MAX * 2).optional(),
    interests: z.array(z.enum(INTEREST_KEYS as [string, ...string[]])).max(MAX_INTERESTS * 2).optional(),
    looking: z.enum(LOOKING_KEYS as [string, ...string[]]).optional(),
    photo: z.string().max(MAX_PHOTO_DATA_URL).nullable().optional(),
  }),
  z.object({ action: z.enum(["like", "pass"]), userId: id }),
  z.object({ action: z.literal("unmatch"), userId: id }),
  z.object({ action: z.literal("block"), userId: id, reason: z.enum(REPORT_REASONS).optional() }),
  z.object({ action: z.literal("visible"), on: z.boolean() }),
]);

async function locked(userId: string) {
  const until = await meetLockedUntil(userId);
  if (until) throw new HttpError(403, t("Several people reported you — meeting new people is closed to you for {h} hours", { h: fmtNum(Math.max(1, Math.ceil((until.getTime() - Date.now()) / 3600_000))) }));
}

export const POST = route(async (req) => {
  const u = await requireUser();
  if (u.banned) throw new HttpError(403, t("This account is banned"));
  const d = await body(req, Schema);
  switch (d.action) {
    case "save": {
      const c = checkProfile(d);
      if ("error" in c) throw new HttpError(400, t(c.error));
      const photo = d.photo === undefined ? undefined : d.photo === null ? null : decodePhoto(d.photo);
      return { profile: await saveProfile(u, c.ok, photo) };
    }
    case "like":
    case "pass":
      await locked(u.id);
      return answer(u.id, d.userId, d.action);
    case "unmatch":
      await unmatch(u.id, d.userId);
      return { ok: true };
    case "block":
      await block(u.id, d.userId, d.reason ?? null);
      return { ok: true };
    case "visible":
      await setVisible(u.id, d.on);
      return { ok: true };
  }
});
