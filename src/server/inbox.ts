// What the inbox shows, in one place: the list (/api/notifications), its unread count and the badge
// (/api/sync) must agree, or the badge shows a number the list doesn't have.
// Not the old game's "it's ready" alerts (daily drop, empire dividend) still in some inboxes. `tag` is
// nullable and most rows have none: `NOT: { tag: "ready" }` alone is SQL `NOT (tag = 'ready')`, which is
// NULL — not true — for those, and dropped every untagged notification from the list (2026-12-03).
import type { Prisma } from "@prisma/client";

export const inboxShown = (userId: string): Prisma.NotificationWhereInput => ({ userId, hiddenAt: null, OR: [{ tag: null }, { tag: { not: "ready" } }] });
export const inboxUnread = (userId: string): Prisma.NotificationWhereInput => ({ ...inboxShown(userId), readAt: null });
