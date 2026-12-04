// Ticket reminders (server/tickets.ts): every 5 minutes from docker/cron.mjs. Protected by CRON_SECRET.
import { route, HttpError } from "@/server/http";
import { sendDueReminders } from "@/server/tickets";
import { t } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export const GET = route(async (req) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, t("Unauthorized"));
  return { sent: await sendDueReminders() };
});
