// A city guide's long tail from OpenStreetMap (lib/travel/guideOsm.ts): every named hotel, restaurant, café, bank,
// mosque, pharmacy, police station, fuel station, bike hire and supermarket in the city's box (lib/cityPack.ts CITIES),
// written to src/data/guide/<city>.json and shipped with the app (lib/travel/guide.ts merges it).
//
//   npm run guide:osm -- kish                     reads .cache/osm/<extract>-latest.osm.pbf (npm run city:pack fetches it)
//   npm run guide:osm -- kish --pbf file.osm.pbf  this extract instead
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CITIES } from "../src/lib/cityPack";
import { HAND_PICKED } from "../src/lib/travel/guide";
import { newRows, osmGuideKind, osmGuideRow, sortRows } from "../src/lib/travel/guideOsm";
import { readOsm } from "./osm-pbf";

const args = process.argv.slice(2);
const city = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--pbf");
const def = CITIES.find((c) => c.slug === city);
if (!city || !def || !HAND_PICKED[city]) {
  console.error(`usage: guide-osm <${CITIES.filter((c) => HAND_PICKED[c.slug]).map((c) => c.slug).join("|")}> [--pbf file.osm.pbf]`);
  process.exit(1);
}
const pbf = args.includes("--pbf") ? args[args.indexOf("--pbf") + 1] : `.cache/osm/${(def.extract ?? "asia/iran").replace(/\//g, "_")}-latest.osm.pbf`;
if (!existsSync(pbf)) {
  console.error(`no extract at ${pbf} — run \`npm run city:pack -- ${city}\` once (it downloads it), or pass --pbf`);
  process.exit(1);
}
const inside = (lat: number, lon: number) => lat >= def.south && lat <= def.north && lon >= def.west && lon <= def.east;
const t0 = Date.now();
const els = readOsm(pbf, { inside, node: (t) => !!t.name && !!osmGuideKind(t), way: (t) => !!t.name && !!osmGuideKind(t) });
const rows = els
  .map((e) => {
    const g = e.geometry ?? [];
    const lat = e.lat ?? g.reduce((a, p) => a + p.lat, 0) / (g.length || 1);
    const lng = e.lon ?? g.reduce((a, p) => a + p.lon, 0) / (g.length || 1);
    return inside(lat, lng) ? osmGuideRow({ type: e.type, id: e.id, lat, lng, tags: e.tags }) : null;
  })
  .filter((r) => !!r);
const fresh = sortRows(newRows(rows, HAND_PICKED[city].places));
const dir = join(process.cwd(), "src/data/guide");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${city}.json`), `${JSON.stringify({ city, built: new Date().toISOString().slice(0, 10), rows: fresh }, null, 0).replace(/\},\{/g, "},\n{")}\n`);
const by: Record<string, number> = {};
for (const r of fresh) by[r.kind] = (by[r.kind] ?? 0) + 1;
console.log(`${city}: ${rows.length} named places read in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${fresh.length} new: ${Object.entries(by).map(([k, n]) => `${n} ${k}`).join(", ")}`);
