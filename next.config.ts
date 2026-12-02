import type { NextConfig } from "next";

// A new id per build: the service worker embeds it, so every deploy offers an update.
const BUILD_ID = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.RENDER_GIT_COMMIT || Date.now().toString(36)).slice(0, 12);

const config: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  reactStrictMode: true,
  // A second dev/test server can build into its own folder without touching .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // This folder is the project root (a package-lock.json higher up made Next guess wrong).
  outputFileTracingRoot: import.meta.dirname,
  // Bus timetables imported from GTFS (scripts/transit-gtfs.ts) are read from disk by /api/transit.
  outputFileTracingIncludes: { "/api/transit": ["./src/data/transit/*-times.json"] },
  poweredByHeader: false,
  // The Docker image (Dockerfile, one server) runs Next's own small standalone server. CI type-checks with
  // `npm test`, so the image build skips it (also keeps the build's memory down).
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const, typescript: { ignoreBuildErrors: true } } : {}),
  // Allow opening the dev server from a phone via LAN IP or an https tunnel.
  allowedDevOrigins: ["*.trycloudflare.com", "192.168.*.*", "10.*.*.*"],
  // OpenNext patches the generated Prisma client for the Workers runtime, so both copies
  // must stay outside the bundle (see opennext.js.org/cloudflare/howtos/db).
  serverExternalPackages: ["@prisma/client", ".prisma/client", "bcryptjs"],
  // The store-scan optimiser (components/game/scan.ts) runs gltf-transform in the browser; its package also carries a
  // Node file reader (NodeIO, never used there) that imports node:fs / node:path — stubbed out of the browser bundle.
  webpack(cfg, { isServer, webpack }) {
    if (!isServer) {
      cfg.plugins.push(new webpack.NormalModuleReplacementPlugin(/^node:(fs|path|fs\/promises)$/, (r: { request: string }) => void (r.request = r.request.replace(/^node:/, ""))));
      cfg.resolve.fallback = { ...cfg.resolve.fallback, fs: false, path: false, "fs/promises": false };
    }
    return cfg;
  },
  // The old game's feature pages (lib/features.ts FEATURE_MOVED): their visitors and their links go to the closest page now.
  async redirects() {
    return [
      { source: "/features/street-arena", destination: "/features/3d-city", permanent: true },
      { source: "/features/earn-money", destination: "/features/post-free-ad", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // GPS for the game, camera + mic for crew video calls; nothing else.
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=(self), payment=(), usb=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      // The service worker must always be re-checked so updates are noticed.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
      // The street cars' 3D models carry their hash in the name: cache them for good.
      { source: "/models/cars/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // The trailer and its poster rarely change: let phones cache them for a week.
      { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" }] },
      // API responses are per-player and live: never cache them.
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
    ];
  },
};

export default config;

// Makes Cloudflare bindings (R2, service bindings) available during `next dev`.
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";
initOpenNextCloudflareForDev();
