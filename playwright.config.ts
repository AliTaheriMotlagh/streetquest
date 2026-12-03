// End-to-end tests: `npm run test:e2e` (starts its own dev server on a separate
// database, so it never touches your dev data). See "End-to-end tests" in README.md.
import { defineConfig, devices } from "@playwright/test";

const PORT = Number(process.env.E2E_PORT ?? 3200);
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/streetquest_e2e";
export const ADMIN_KEY = "e2e-admin-key";
/** Local stand-in for Snappfood and Torob, served by e2e/api/local.spec.ts. */
export const STUB_PORT = Number(process.env.E2E_STUB_PORT ?? 3299);

export default defineConfig({
  testDir: "./e2e",
  // The dev server compiles each route on first hit; give the first calls room.
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: process.env.CI ? 1 : 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    // Server behaviour: money, races, anti-cheat, auth. Fast, no browser.
    { name: "api", testMatch: /api\/.*\.spec\.ts/ },
    // Real browser flows on a phone-sized screen. Uses the installed Google Chrome
    // (PW_CHANNEL=chromium to use Playwright's own build instead).
    {
      name: "mobile",
      testMatch: /ui\/.*\.spec\.ts/,
      use: { ...devices["Pixel 7"], channel: process.env.PW_CHANNEL ?? "chrome" },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        // Schema first (the health check below needs the tables), then the app.
        command: `node e2e/prepare-db.mjs && npx next dev -p ${PORT}`,
        url: `http://localhost:${PORT}/api/health`,
        timeout: 180_000,
        reuseExistingServer: !process.env.CI,
        env: {
          DATABASE_URL: E2E_DB,
          DATABASE_URL_UNPOOLED: E2E_DB,
          NEXT_DIST_DIR: ".next-e2e",
          AUTH_SECRET: "e2e-secret-not-for-production",
          ADMIN_KEY,
          NEXT_PUBLIC_SITE_URL: `http://localhost:${PORT}`,
          // Real timers: tests rely on construction taking minutes, not milliseconds.
          GAME_SPEED: "1",
          // IndexNow key file (/indexnow.txt); no pings go out since the site URL is not https.
          INDEXNOW_KEY: "e2e0indexnow0key",
          // Relayed Street Arena matches pay out right away (e2e/api/arena.spec.ts).
          ARENA_PAID_MIN_S: "0",
          // No OpenStreetMap downloads for the random test spots: tests upload their own tiles.
          OVERPASS_URL: "off",
          // Traffic tests stay offline (players' GPS only).
          // Routing is a public server (OSRM): off in tests, so they never depend on it.
          OSRM_CAR_URL: "off",
          OSRM_FOOT_URL: "off",
          // Snappfood / Torob / Divar answer from a stub the test starts (e2e/api/local.spec.ts).
          SNAPPFOOD_URL: `http://localhost:${STUB_PORT}/sf`,
          TOROB_URL: `http://localhost:${STUB_PORT}/tr`,
          DIVAR_URL: `http://localhost:${STUB_PORT}/dv`,
          TAKHFIFAN_URL: `http://localhost:${STUB_PORT}/tk`,
          BALAD_URL: `http://localhost:${STUB_PORT}/bl`,
          // Yemeksepeti (Turkey) from the same stub (e2e/api/local.spec.ts).
          YEMEKSEPETI_URL: `http://localhost:${STUB_PORT}/ys`,
          YEMEKSEPETI_REVIEWS_URL: `http://localhost:${STUB_PORT}/ysr`,
          BALAD_POI_URL: `http://localhost:${STUB_PORT}/blp`,
          GOOGLE_PLACES_URL: `http://localhost:${STUB_PORT}/gp`,
          GOOGLE_PLACES_KEY: "test-google-key",
          // Iran's store sites answer from e2e/api/stores.spec.ts's stub (Netbarg / Sheypoor are unit-tested).
          BILBOOARD_URL: `http://localhost:${STUB_PORT}/bb`,
          IRANGAAH_URL: `http://localhost:${STUB_PORT}/ig`,
          OKALA_URL: `http://localhost:${STUB_PORT}/ok`,
          // IETT's live buses (Istanbul) from e2e/api/transit.spec.ts's stub.
          IETT_URL: `http://localhost:${STUB_PORT}/iett`,
          NETBARG_URL: `http://localhost:${STUB_PORT}/nb`,
          SHEYPOOR_URL: "off",
          BASALAM_URL: `http://localhost:${STUB_PORT}/ba`,
          // Cinemas and sessions answer from e2e/api/cinema.spec.ts's stub.
          CINEMATICKET_URL: `http://localhost:${STUB_PORT}/ct`,
          // No speech service: /api/tts says so (e2e/api/cinema.spec.ts).
          AZURE_SPEECH_KEY: "",
          AZURE_SPEECH_REGION: "",
          OPENAI_API_KEY: "",
          // The stub needs no spacing between Torob calls.
          TOROB_GAP_MS: "0",
          // No real push notifications or payments from tests.
          VAPID_PUBLIC_KEY: "",
          VAPID_PRIVATE_KEY: "",
          STRIPE_SECRET_KEY: "",
          // A TURN relay only when the run provides one (e2e/ui/call-lte.spec.ts).
          TURN_URLS: process.env.TURN_URLS ?? "",
          TURN_USERNAME: process.env.TURN_USERNAME ?? "",
          TURN_CREDENTIAL: process.env.TURN_CREDENTIAL ?? "",
        },
      },
});
