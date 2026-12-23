# StreetQuest — working notes for Claude 

A real-world GPS game (Next.js 15 + Prisma/Postgres + Leaflet 2D map + three.js 3D city + a WebSocket
realtime server for Street Arena). Persian (fa) and English. README.md describes every feature; read
only the section you need.

## Where things are (read these instead of exploring)
| Area | Files |
|---|---|
| 2D map, layers, map styles | `src/components/game/{Game,GameMap,mapStyles}.ts(x)`, `src/app/world.css` |
| Store cards (Snappfood menus/reviews/hours, Torob walk-in stores, Divar) | `src/components/game/StoreInfo.tsx`, `src/lib/localData.ts` (pure), `src/server/localData.ts` (fetch + ExtCache), `src/app/api/local/route.ts`; prod reads Snappfood via the Iran relay `relay/{relay.mjs,install.sh}` (v2 is generic: any host via `RELAY_URL` + `RELAY_FOR`, `src/lib/relayUrl.ts`; deploy `npm run relay:deploy`) |
| 3D city geometry (worker) / look | `src/components/drive/tileMesh.ts` / `world3d.ts`; data: `vectorTile.ts`, `src/lib/city.ts` |
| 3D renderer, quality tiers, post-processing, weather/time of day | `src/components/drive/graphics/*` (`engine.ts` renderer + adaptive, `quality.ts` pure tiers, `post.ts` HDR pipeline, `shaders.ts` patches + ACES inverse, `surfaces.ts` procedural textures, `weather.ts` rain), `src/lib/daylight.ts` (pure sun/sky), `src/lib/filmLook.ts` (pure: motion blur/rays/grain per frame), `src/lib/lut.ts` (.cube) |
| Realistic sky, city light, trees, seasons | `src/components/drive/graphics/{realCity (owner),realSky,skyDome,cityLight,trees,leaves}.ts`; pure `src/lib/{skyModel,skyLight,eye,season,treeShape}.ts`; tests `tests/{skyLight,trees}.test.ts`. Idle 3D draws at 20 fps on purpose (`pace`) — hold a key when measuring |
| Driving mode, items in 3D | `src/components/drive/Drive.tsx` (beacons, loot, `settle()`), `markers.ts`, `pins.ts` |
| Street Arena | `src/lib/arena/{weapons,modes,medals,protocol}.ts`, `src/components/arena/*`, `realtime/*`; without the realtime server matches are relayed: `src/lib/arena/relay.ts` (pure), `src/components/arena/{relay,rt}.ts`, `src/server/arenaRelay.ts`, `/api/arena` |
| Iran street kit (post box, cabinets, galvanised dumpster, saqakhaneh, median railings, footbridges, arrow signs, motorway gantries) | placement `src/components/drive/streetKit.ts` (worker, called from tileMesh), look `streetKit3d.ts`; test `tests/streetKit.test.ts` |
| Street life: crashes, car damage, people reacting, wanted level, police | `src/components/drive/{street,police,streetFx,carDamage,people,peopleModels}.ts`, `StreetHud.tsx`; pure rules `src/lib/street/{damage,wanted}.ts`; people models `scripts/people.ts` → `src/lib/peopleModels.ts` |
| 3D sound (distance, direction, output modes) / screen shape (FOV, sharpening, full screen) | `src/lib/audio/spatial.ts` (pure rules), `src/components/game/{spatial,sfx,samples}.ts`, `src/components/arena/gunsound.ts` (sounds take a world position `at`) / `src/lib/view.ts`, `src/components/drive/fullscreen.ts` |
| Cloudflare prod / Iran access | `CLOUDFLARE.md`, `wrangler.jsonc`, `worker.ts`; Iran front door `front/{front.mjs,install.sh}` (`npm run front:deploy`, `FRONT_KEY`); player IP/country `src/lib/clientIp.ts`; Workers can't fetch bare IPs → `reachable()` in `src/lib/relayUrl.ts`; sites that drop the Arvan box (cinematicket) go through the egress Worker `relay/egress/worker.mjs` (`npm run egress:deploy`); `npm run sources:check` probes every source |
| One server (Docker: app + rt + cron + Postgres + Caddy, e.g. Arvan) | `Dockerfile`, `docker/{compose.yml,Caddyfile,start.sh,cron.mjs,install.sh}`, `scripts/server-deploy.sh` (`npm run server:deploy`), `.github/workflows/deploy-server.yml` |
| Small-phone HUD sizes | `src/app/compact.css` (loaded last) |
| Inside a store in 3D (room per trade, real menu on shelves, keeper, buy) / owner's 3D scan | layout `src/lib/interior.ts` (pure), room `src/components/drive/interior3d.ts`, HUD `src/components/drive/ShopScreen.tsx` (Drive `openRoom`/`closeRoom`); scan: `src/components/game/{ScanCard.tsx,scan.ts}` (browser optimiser), `src/lib/glbCheck.ts`, `/api/shops/scan`, `/shop-scan/[id]`, model `ShopScan` |
| Meet new people (cards, like → match, block) / 3D mini chat / Kish sea in 3D (parasail, dive) / «things to do» SEO pages | `src/lib/meet.ts` (pure), `src/server/meet.ts`, `/api/meet`, `MeetPeople.tsx` / `src/components/drive/DriveChat.tsx` / `src/lib/seaFun.ts` (pure), `src/components/drive/{sea3d.ts,SeaScreen.tsx}` (Drive `openSea`) / `src/lib/thingsToDo.ts`, `src/app/things-to-do/*`; tests `tests/{meet,seaFun,thingsToDo}.test.ts`, `e2e/api/meet.spec.ts` |
| Store products in 3D (photo → model pipeline, kinds, admin) | pure `src/lib/product3d/{kinds,pipeline,classifyPrompt}.ts`, look `src/components/drive/product3d.ts` (used by interior3d), queue/API `src/server/product3d.ts`, `/api/product3d{,/work}`, `/api/admin/product3d`, `AdminProduct3D.tsx`; runner `scripts/product3d/{worker.ts,reconstruct.py,setup.sh,ai-server.sh}`, `.github/workflows/product3d.yml`; walk-in entry `src/lib/walkIn.ts`; tests `tests/{product3d,walkIn}.test.ts` |
| Store reviews (stars, words, owner answers, helpful, reports) | pure `src/lib/reviews.ts`, `src/server/reviews.ts`, `/api/reviews`, `/api/admin/reviews`, UI `src/components/game/PlaceReviews.tsx` (in StoreInfo's cards), `AdminReviews.tsx`, public `/s/[id]`; tests `tests/reviews.test.ts`, `e2e/api/reviews.spec.ts` |
| My tickets (reminders before outings / films / flights / trains / buses booked elsewhere, .ics) | pure `src/lib/tickets.ts`, `src/server/tickets.ts` (cron `/api/cron/tickets` + sync backstop), `/api/tickets`, `src/components/game/Tickets.tsx` (`openTicket(draft)`, `TicketHost` in Game); tests `tests/tickets.test.ts`, `e2e/api/tickets.spec.ts` |
| Play together (party + games tab in the 3D city) | `src/components/drive/PlayTogether.tsx`, `src/server/drive.ts` (parties, gather, invites), `/api/party` |
| Who's online / presence | `src/server/presence.ts`, `src/app/api/online/route.ts`, `src/components/game/Online.tsx` |
| Settings & economy defaults | `src/lib/settings.ts` (Admin → Game settings edits them live) |
| Translations | `src/lib/i18n/fa/*.ts` — every `t()`/`msg()` key needs a Persian entry |

## Open work
All unfinished tasks, plans, pending decisions and never-verified items: `BACKLOG.md` (read "Now" first; update it at
the end of every session).

## Commands
- `npm test` — unit tests (`tests/*.test.ts`, Node test runner via tsx) + typecheck + i18n check. Run before finishing.
- `npm run test:e2e:api -- e2e/api/<file>.spec.ts --workers=1` — one API spec (starts its own server on :3200; slow cold).
- `npm run i18n:check` — 0 missing / 0 unused is required.
- Dev server usually already runs on :3000 (`lsof -iTCP:3000`); restart it after `prisma generate`.

## Fast, low-token tools (installed)
- `rg` (ripgrep) for text search — always quote globs in zsh: `rg -n "x" -g '*.ts'`.
- `fd` to find files by name; `sg` (ast-grep) for structural search/rewrite, e.g. `sg -p 'useLocal<$T>($$$)' src`.
- `scc` for a size overview; `jq` for JSON; `gh` for GitHub.
- Read big files in ranges (`sed -n a,bp`), never whole: Drive.tsx (~2k lines), tileMesh.ts (~1.2k), combat.ts (~1.2k).

## Done means
Code + Persian translations + README/.env.example for anything user-visible or configurable + a test
(unit for pure logic, e2e for routes) + `graphify update .` (local only — graphify-out/ is gitignored, never commit it) + clean `npm test`.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).

## Token budget (follow always)
- Graph first: `graphify query/path/explain` before any grep or file read; never open graph.json/graph.html (denied in `.claude/settings.json`, as are node_modules, .next*, lockfile, models).
- Read ranges, not whole files; search with `rg`/`fd`/`sg`.
- Pipe noisy output: `npm test 2>&1 | tail -40`, `| rg -i "fail|error"`; run one spec, full `npm test` only once at the end.
- Wide multi-file searches → Explore subagent (keeps dumps out of this context).
- Don't re-read a file just edited; don't repeat what the diff already shows in replies — keep answers short.
- Unrelated new task → suggest `/clear`; long task → `/compact`.
