// The app in a real (phone-sized) Chrome since the 2026-12 redesign (lib/appView.ts): the landing page, the five tabs
// Search · Map · ＋ Post · 3D · Me, no coins or game panels anywhere, location blocked, GPS, the map's filter and styles.
import { expect, test as base, type Page } from "@playwright/test";
import { randomSpot } from "../helpers";

/** Every test fails on an uncaught error in the page, even if the UI looks fine. */
const test = base.extend<{ crashes: string[] }>({
  crashes: [
    async ({ page }, use) => {
      const crashes: string[] = [];
      page.on("pageerror", (e) => crashes.push(e.message));
      // Next's dev-tools badge sits on top of the bottom nav at phone width (dev only).
      await page.addInitScript(() => {
        const hide = () => document.head?.insertAdjacentHTML("beforeend", "<style>nextjs-portal{display:none!important}</style>");
        if (document.head) hide();
        else document.addEventListener("DOMContentLoaded", hide);
      });
      await use(crashes);
      expect(crashes, "uncaught errors in the page").toEqual([]);
    },
    { auto: true },
  ],
});

const octet = () => Math.floor(Math.random() * 250) + 1;

/** Skip the first-run tour and the "walking or from home?" prompt; one network per test. */
async function returningPlayer(page: Page) {
  await page.context().setExtraHTTPHeaders({ "x-forwarded-for": `10.${octet()}.${octet()}.${octet()}` });
  await page.addInitScript(() => {
    localStorage.setItem("sq_tour_v2", "1");
    localStorage.setItem("sq_mode_never", "1");
    localStorage.setItem("sq_push_asked", "1");
  });
}

async function withGps(page: Page) {
  const spot = randomSpot();
  await page.context().grantPermissions(["geolocation"]);
  await page.context().setGeolocation({ latitude: spot.lat, longitude: spot.lng, accuracy: 10 });
  return spot;
}

test.describe("first visit", () => {
  test("landing → Open the app lands on Search, with the five tabs and no game money", async ({ page }) => {
    await returningPlayer(page);
    await withGps(page);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Everything near you");
    await page.getByRole("link", { name: "Open the app", exact: true }).first().click();
    await expect(page).toHaveURL(/\/play/);
    const nav = page.locator("nav.nav");
    await expect(nav).toBeVisible({ timeout: 60_000 });
    for (const tab of ["Search", "Map", "Post", "3D", "Me"]) await expect(nav.getByRole("button", { name: new RegExp(`^${tab}`) })).toBeVisible();
    await expect(nav.getByRole("button", { name: /^Search/ })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("What are you looking for?")).toBeVisible();
    await expect(page.locator("#gate-title")).toHaveCount(0);
    await expect(page.locator(".coin-chip, .gem-chip, .ready-tray, .player-card")).toHaveCount(0);
  });

  test("location blocked → clear help and a way in anyway", async ({ page }) => {
    await returningPlayer(page);
    await page.context().clearPermissions();
    await page.goto("/play?view=map");
    await expect(page.locator("#gate-title")).toBeVisible({ timeout: 60_000 });
    await expect(page.getByRole("button", { name: /Just explore the map/ })).toBeVisible();
    // Dev servers allow test mode for everyone; production shows "from home" instead.
    await page.getByRole("button", { name: /Test mode — no GPS/ }).click();
    await expect(page.locator("#gate-title")).toHaveCount(0);
    await expect(page.locator(".leaflet-container")).toBeVisible();
    await page.getByRole("button", { name: "More", exact: true }).click();
    await expect(page.getByRole("menuitem", { name: /Test mode on/ })).toBeVisible();
  });
});

test.describe("in the app", () => {
  test.beforeEach(async ({ page }) => {
    await returningPlayer(page);
    await withGps(page);
    await page.goto("/play");
    await expect(page.locator("nav.nav")).toBeVisible({ timeout: 60_000 });
  });

  test("the tabs: Search ↔ Map; ＋ Post and Me open and close as sheets — nothing about coins", async ({ page }) => {
    const nav = page.locator("nav.nav");
    await nav.getByRole("button", { name: /^Map/ }).click();
    await expect(nav.getByRole("button", { name: /^Map/ })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("What are you looking for?")).toBeHidden();
    await nav.getByRole("button", { name: /^Search/ }).click();
    await expect(page.getByText("What are you looking for?")).toBeVisible();
    const sheet = page.locator(".sheet[role=dialog]");
    await nav.getByRole("button", { name: /^Post/ }).click();
    await expect(sheet.locator("h2").first()).toHaveText("What do you want to post?");
    for (const kind of [/^An ad/, /^A product with its price/, /^My store or menu/]) await expect(sheet.getByRole("button", { name: kind })).toBeVisible();
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
    await nav.getByRole("button", { name: /^Me/ }).click();
    await expect(sheet.locator("h2").first()).toHaveText("Me");
    for (const row of [/^Saved places/, /^Wallet/, /^My orders/, /^Settings/]) await expect(sheet.getByRole("button", { name: row })).toBeVisible();
    await expect(sheet).not.toContainText(/🪙|\bcoins?\b|\bgems?\b/i);
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(sheet).toHaveCount(0);
  });

  test("a results page is a step: Escape, the phone's Back or the Search tab return to the Search home", async ({ page }) => {
    const home = page.getByText("What are you looking for?");
    const open = async () => {
      await page.locator("#fh-q").fill("pizza");
      await page.locator("#fh-q").press("Enter");
      await expect(page.locator(".lv-title")).toHaveText("«pizza»");
      await expect(home).toBeHidden();
    };
    await open();
    await page.keyboard.press("Escape");
    await expect(home).toBeVisible();
    await open();
    await page.goBack();
    await expect(home).toBeVisible();
    await expect(page).toHaveURL(/\/play/);
    await open();
    await page.locator("nav.nav").getByRole("button", { name: /^Search/ }).click();
    await expect(home).toBeVisible();
  });

  test("Me → Friends & chat opens the friends list; Escape closes a sheet", async ({ page }) => {
    await page.locator("nav.nav").getByRole("button", { name: /^Me/ }).click();
    const sheet = page.locator(".sheet[role=dialog]");
    await sheet.getByRole("button", { name: /^Friends & chat/ }).click();
    await expect(sheet.locator("h2").first()).toHaveText("Friends & chat");
    await expect(sheet.getByPlaceholder("Add by username")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Ranks", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  });

  test("Me → My tickets: add one by hand, it's listed with its reminder, the tab bar steps aside", async ({ page }) => {
    await page.locator("nav.nav").getByRole("button", { name: /^Me/ }).click();
    await page.locator(".sheet[role=dialog]").getByRole("button", { name: /^My tickets/ }).click();
    const sheet = page.locator(".sheet[role=dialog]").last();
    await expect(sheet.locator("h2").first()).toHaveText("My tickets");
    await expect(page.locator("nav.nav")).toBeHidden();
    await sheet.getByRole("button", { name: /Add a ticket/ }).click();
    await sheet.getByPlaceholder("e.g. Parasailing in Kish").fill("Parasailing");
    await sheet.getByRole("button", { name: "Save and remind me" }).click();
    // The dev server speaks HTTP/1.1 (6 connections a host) and the map's tile proxy holds them ~5 s each: the save
    // can queue behind a screenful of tiles. (Prod is HTTP/2.)
    await expect(sheet.locator(".tk-item")).toHaveCount(1, { timeout: 60_000 });
    await expect(sheet.locator(".tk-item")).toContainText("Parasailing");
    await expect(sheet.locator(".tk-next")).toContainText("Reminder in");
    await expect(sheet.getByRole("link", { name: /Add to calendar/ })).toHaveAttribute("href", /\/api\/tickets\?ics=/);
  });

  test("the Me sheet fits the phone: no sideways scroll, every row inside the screen", async ({ page }) => {
    await page.locator("nav.nav").getByRole("button", { name: /^Me/ }).click();
    const sheet = page.locator(".sheet[role=dialog]");
    await expect(sheet.locator("h2").first()).toHaveText("Me");
    const vw = page.viewportSize()!.width;
    const box = (await sheet.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(vw + 1);
    const over = await sheet.evaluate((el) => [...el.querySelectorAll<HTMLElement>("*")].filter((x) => x.scrollWidth > x.clientWidth + 2 && getComputedStyle(x).overflowX === "auto").length);
    expect(over).toBe(0);
  });

  test("the marker follows the GPS as the player walks", async ({ page }) => {
    const reports: { lat: number; lng: number }[] = [];
    page.on("request", (r) => {
      if (r.url().endsWith("/api/loc") && r.method() === "POST") reports.push(JSON.parse(r.postData() ?? "{}"));
    });
    const here = randomSpot();
    // Jump somewhere new (the filter re-anchors after a few consistent fixes), then walk.
    for (let i = 0; i < 6; i++) {
      await page.context().setGeolocation({ latitude: here.lat + i * 0.0002, longitude: here.lng, accuracy: 8 });
      await page.waitForTimeout(1200);
    }
    await expect.poll(() => reports.some((r) => Math.abs(r.lat - (here.lat + 0.001)) < 0.0005 && Math.abs(r.lng - here.lng) < 0.001), { timeout: 30_000 }).toBe(true);
  });
});

test.describe("map on a phone", () => {
  test.beforeEach(async ({ page }) => {
    await returningPlayer(page);
    await withGps(page);
  });

  test("no game layers: no money, jobs or strangers on the map, no game preset in its filter", async ({ page }) => {
    await page.goto("/play?view=map");
    await expect(page.locator(".leaflet-container")).toBeVisible({ timeout: 60_000 });
    await page.waitForTimeout(3000);
    await expect(page.locator(".leaflet-marker-icon .mk.money, .mk.base, .mk.tower, .mk.boss, .mk.chest")).toHaveCount(0);
    await page.locator(".map-filter-fab").click();
    const panel = page.getByRole("dialog", { name: "Filter the map" });
    await expect(panel).toBeVisible();
    await expect(panel).not.toContainText(/Just the game|The game|Money|Store jobs|Players/);
  });

  test("map filter: hide all and show all, and the choice sticks after a reload", async ({ page }) => {
    await page.goto("/play?view=map");
    const fab = page.locator(".map-filter-fab");
    await expect(fab).toBeVisible({ timeout: 60_000 });
    await fab.click();
    const panel = page.getByRole("dialog", { name: "Filter the map" });
    await expect(fab).toHaveAttribute("aria-expanded", "true");
    const counts = panel.locator(".fg-n");
    await expect.poll(() => counts.count()).toBeGreaterThanOrEqual(2);
    await panel.getByRole("button", { name: /Hide all/ }).click();
    // Every layer group off ("0/n"); the store types and kinds of place keep their own switches.
    await expect.poll(async () => (await panel.locator(".fg-switch[aria-checked=false]").count()) > 0).toBe(true);
    const offAfterHide = await panel.locator(".fg-switch[aria-checked=false]").count();
    await panel.getByRole("button", { name: /Show all/ }).click();
    await expect(panel.locator(".fg-switch[aria-checked=false]")).toHaveCount(0);
    await panel.getByRole("button", { name: /Hide all/ }).click();
    await panel.getByRole("button", { name: "Close" }).click();
    await expect(panel).toHaveCount(0);
    await page.reload();
    await expect(fab).toBeVisible({ timeout: 60_000 });
    await fab.click();
    await expect(panel.locator(".fg-switch[aria-checked=false]")).toHaveCount(offAfterHide);
  });

  test("map style: the picker lists every look, and the choice switches tiles and sticks", async ({ page }) => {
    await page.goto("/play?view=map");
    await expect(page.locator(".leaflet-container")).toBeVisible({ timeout: 60_000 });
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: /Map style/ }).click();
    const looks = page.locator(".more-menu.styles [role=menuitemradio]");
    expect(await looks.count()).toBeGreaterThanOrEqual(15);
    // The plain street map is the default since the redesign.
    await expect(looks.filter({ hasText: "Street" }).first()).toHaveAttribute("aria-checked", "true");
    await looks.filter({ hasText: "Satellite + names" }).click();
    await expect(page.locator(".map.photo .leaflet-tile[src*='World_Imagery']").first()).toBeAttached();
    await expect(page.locator(".map .labels .leaflet-tile[src*='World_Boundaries_and_Places']").first()).toBeAttached();
    await looks.filter({ hasText: "Blueprint" }).click();
    await expect(page.locator(".map.blueprint")).toBeVisible();
    await page.reload();
    await expect(page.locator(".map.blueprint")).toBeVisible({ timeout: 60_000 });
  });

  test("the home-screen shortcut /play?drive=1 opens the 3D city", async ({ page }) => {
    await page.goto("/play?drive=1");
    await expect(page.locator(".drive canvas[data-engine]")).toBeVisible({ timeout: 60_000 });
    await expect(page).toHaveURL(/\/play$/);
  });

  test("map style: a provider that won't load (blocked in the country) says so instead of a black map", async ({ page }) => {
    await page.route(/server\.arcgisonline\.com/, (r) => r.fulfill({ status: 403, body: "blocked from your country" }));
    await page.addInitScript(() => localStorage.setItem("sq_map_look", "satellite"));
    await page.goto("/play?view=map");
    await expect(page.getByText(/Satellite map can't load on this connection/)).toBeVisible({ timeout: 60_000 });
  });

  test("offline page renders", async ({ page }) => {
    await page.goto("/offline");
    await expect(page.locator("body")).toContainText(/offline/i);
  });
});
