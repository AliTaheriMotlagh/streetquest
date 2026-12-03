// Is every outside source answering through the app? One request per source, as a guest, against a running site
// (prod by default): what came back and how long it took. Exits 1 when a source the app counts on is empty.
//
//   npm run sources:check                       # https://streetquest.remixt.app
//   npm run sources:check -- http://localhost:3000
//
// "known" rows are sources that are empty for a reason written down in BACKLOG.md (Torob refuses datacenter
// addresses, Bilbooard answers 403 everywhere): reported, never a failure.
const BASE = (process.argv[2] ?? process.env.SITE ?? "https://streetquest.remixt.app").replace(/\/$/, "");
const TEHRAN = { lat: 35.7219, lng: 51.3347 };
const KISH = { lat: 26.5376, lng: 54.0186 };
const day = (d: number) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);

type J = Record<string, unknown>;
const len = (v: unknown) => (Array.isArray(v) ? v.length : 0);
const bySite = (stores: unknown, site: string) => (Array.isArray(stores) ? stores.filter((s) => (s as J).site === site).length : 0);

type Check = { name: string; url: string; count: (j: J) => number; known?: string };
const at = (p: { lat: number; lng: number }) => `lat=${p.lat}&lng=${p.lng}`;
/** Trips Respina24 sells (an offer of its own on the merged row). */
const respinaOffers = (trips: unknown) => (Array.isArray(trips) ? (trips as { offers?: { source?: string }[] }[]).filter((t) => t.offers?.some((o) => o.source === "respina")).length : 0);

const CHECKS: Check[] = [
  { name: "Snappfood (food near)", url: `/api/local?near=1&${at(TEHRAN)}`, count: (j) => len(j.vendors) },
  { name: "Divar (ads near)", url: `/api/local?divar=1&${at(TEHRAN)}`, count: (j) => len(j.areas) },
  { name: "Takhfifan (deals)", url: `/api/local?deals=1&${at(TEHRAN)}`, count: (j) => len(j.deals) },
  { name: "Torob (walk-in stores)", url: `/api/local?torobNear=1&${at(TEHRAN)}`, count: (j) => len(j.shops), known: "Torob answers 490 to datacenter addresses" },
  { name: "Product search (menus + Basalam)", url: `/api/local?products=${encodeURIComponent("پیتزا")}&${at(TEHRAN)}`, count: (j) => len(j.hits) },
  { name: "Irangaah (directory)", url: `/api/stores?near=1&${at(TEHRAN)}&sites=irangaah`, count: (j) => bySite(j.stores, "irangaah") },
  { name: "Okala (supermarkets)", url: `/api/stores?near=1&${at(TEHRAN)}&sites=okala`, count: (j) => bySite(j.stores, "okala") },
  { name: "Netbarg (deals map)", url: `/api/stores?near=1&${at(TEHRAN)}&sites=netbarg`, count: (j) => bySite(j.stores, "netbarg") },
  { name: "Bilbooard (directory)", url: `/api/stores?near=1&${at(TEHRAN)}&sites=bilbooard`, count: (j) => bySite(j.stores, "bilbooard"), known: "Bilbooard answers 403 everywhere" },
  { name: "Sheypoor (ads)", url: `/api/stores?near=1&${at(TEHRAN)}&sites=okala&ads=1`, count: (j) => len(j.ads) },
  { name: "Basalam (products)", url: `/api/stores?basalam=${encodeURIComponent("عسل")}`, count: (j) => len(j.products) },
  { name: "Cinemas (Cinematicket / OSM)", url: `/api/cinema?near=1&${at(TEHRAN)}`, count: (j) => len(j.cinemas) },
  { name: "Flights/trains/buses (Alibaba + MrBilit)", url: `/api/travel?trips=1&from=tehran&to=mashhad&date=${day(3)}`, count: (j) => len(j.trips) },
  { name: "Stays Kish (Jabama hotels + villas)", url: `/api/travel?stays=kish`, count: (j) => len(j.stays) },
  { name: "Stays Tehran (Jajiga offers)", url: `/api/travel?offers=stay&city=tehran`, count: (j) => len(j.offers) },
  { name: "Experiences Tehran (Jabama Events)", url: `/api/travel?experiences=tehran`, count: (j) => len(j.experiences) },
  { name: "Kish fun (kish-takhfif)", url: `/api/travel?experiences=kish`, count: (j) => len(j.experiences) },
  { name: "Respina24 flights", url: `/api/travel?trips=1&from=tehran&to=kish&date=${day(2)}&modes=flight`, count: (j) => respinaOffers(j.trips) },
  { name: "Respina24 trains + buses", url: `/api/travel?trips=1&from=tehran&to=mashhad&date=${day(2)}&modes=train,bus`, count: (j) => respinaOffers(j.trips) },
  { name: "Respina24 hotels (Kish)", url: `/api/travel?stays=kish`, count: (j) => (Array.isArray(j.stays) ? (j.stays as { source?: string }[]).filter((s) => s.source === "respina").length : 0) },
  { name: "Respina24 outings (Shiraz)", url: `/api/travel?experiences=shiraz`, count: (j) => (Array.isArray(j.experiences) ? (j.experiences as { site?: string }[]).filter((e) => e.site === "respina").length : 0) },
  { name: "Kish food (Snappfood)", url: `/api/local?near=1&${at(KISH)}`, count: (j) => len(j.vendors) },
];

async function main() {
  const guest = await fetch(`${BASE}/api/auth/guest`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  const cookie = (guest.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  if (!guest.ok || !cookie) throw new Error(`guest sign-in failed: ${guest.status}`);
  let bad = 0;
  const rows = await Promise.all(
    CHECKS.map(async (c) => {
      const t0 = Date.now();
      try {
        const r = await fetch(BASE + c.url, { headers: { cookie }, signal: AbortSignal.timeout(90_000) });
        const n = r.ok ? c.count((await r.json()) as J) : 0;
        return { c, n, ms: Date.now() - t0, status: r.status };
      } catch (e) {
        return { c, n: 0, ms: Date.now() - t0, status: String((e as Error).name) };
      }
    }),
  );
  for (const { c, n, ms, status } of rows) {
    const mark = n > 0 ? "ok  " : c.known ? "known" : "FAIL";
    if (!n && !c.known) bad++;
    console.log(`${mark.padEnd(5)} ${c.name.padEnd(42)} ${String(n).padStart(4)}  ${String(ms).padStart(6)} ms  ${status}${!n && c.known ? `  (${c.known})` : ""}`);
  }
  console.log(bad ? `\n${bad} source(s) empty.` : "\nEvery source answered.");
  process.exit(bad ? 1 : 0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
