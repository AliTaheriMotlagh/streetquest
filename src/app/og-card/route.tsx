// The link-preview card (og:image). Crawlers send no language cookie, so each page points
// here with its own ?lang=. Persian is a picture rendered from the Vazirmatn font by
// `npm run og:fa` (scripts/og-card.ts → public/og/fa.png): the built-in renderer can't shape
// Persian text. English is drawn here, in the same light design: the brand, one line, the categories.
import { ImageResponse } from "next/og";
import { msg } from "@/lib/i18n";
import { SITE } from "@/lib/site";

export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("lang") === "fa") return Response.redirect(new URL("/og/fa.png", req.url), 302);
  const cats = [msg("Food"), msg("Shops"), msg("Prices"), msg("Free ads"), msg("Your street in 3D")];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", padding: 80, background: "#f6f7f9", color: "#14161a" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16, fontSize: 40, fontWeight: 800, color: "#2450e6" }}>{`📍 ${SITE.name}`}</div>
        <div style={{ fontSize: 96, fontWeight: 900, lineHeight: 1.04, marginTop: 28, letterSpacing: -3 }}>{msg("Everything near you,")}</div>
        <div style={{ fontSize: 96, fontWeight: 900, lineHeight: 1.04, letterSpacing: -3, color: "#2450e6" }}>{msg("in one search.")}</div>
        <div style={{ display: "flex", gap: 14, marginTop: 44 }}>
          {cats.map((c) => (
            <div key={c} style={{ display: "flex", padding: "12px 22px", borderRadius: 999, background: "#ffffff", border: "2px solid #e1e4ea", fontSize: 28, fontWeight: 700, color: "#3b414c" }}>{c}</div>
          ))}
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
