// A meet card's photo (server/meet.ts cardPhoto): signed-in people only, never a hidden card's or a blocker's.
// The URL carries the photo's time (?v=), so a new photo is a new URL and this one may be kept privately.
import { currentUser } from "@/server/auth";
import { cardPhoto } from "@/server/meet";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const u = await currentUser();
  const img = u && /^[a-z0-9]{10,40}$/.test(id) ? await cardPhoto(u.id, id).catch(() => null) : null;
  if (!img) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(new Uint8Array(img.bytes), {
    headers: { "content-type": img.type, "cache-control": "private, max-age=86400", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'" },
  });
}
