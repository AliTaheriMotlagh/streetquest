# StreetQuest — backlog (the one place for open work)

Everything unfinished from every session, in one list. Update it at the end of each session: tick what shipped
(then delete it next time), add what's new. Last gathered: 2026-12-23 (AAA look of the 3D city).

## Wrong site at streetquest.remixt.app (since 2026-12-23 ~05:53 UTC) — fix in code, not deployed
Remixt's container is also called `app` on the shared `edge` network, so our Caddy sent players to Remixt (every game
URL 404). Caddy now uses `streetquest-app` / `streetquest-rt`; the deploy reloads Caddy and checks the page is the game's.
- [ ] Deploy (push to main), then check https://streetquest.remixt.app/play and `/api/me`.
- [ ] GitHub Pages was asked for: it can't run the game (128 API routes, Postgres, sockets) — user to decide on a landing page.

## AAA look of the 3D city (2026-12-23) — code, unit tests, fa/tr, README; deployed 2026-12-23
User asked: «3D game like AAA games / GTA 6, the best and most realistic quality on web, mobile and desktop».
- Done: computed sky (sun through air and dust) that also lights, fogs and reflects; a light field (sky openness, far
  building shade, street lamps); eye adaptation; new trees (4 kinds, real branches, seasons by date and latitude);
  real-size brick / travertine / render walls; clean lane paint at junctions; grass; Tehran colours; name tags no
  longer fill the screen when someone stands beside you. Owner of it all: `graphics/realCity.ts`.
- Removed as replaced: `lib/streetProps.ts` (`treeVariant`), `crownTree` and `tests/crownTree.test.ts`.
To do:
- [ ] Not seen on a real phone (only a 360×740 window on the Mac): look, heat and frame rate on an iPhone and a mid Android.
- [ ] Nice to have: buildings far beyond the loaded streets, sun shadows that soften with distance from the wall,
      temporal upscaling, real grass blades, a season picker in Settings.

## My tickets — reminders before what you booked (2026-12-05) — code, unit + e2e (API + UI) tests, fa/tr, README; not committed
User asked: «a reminder for the time of the tickets bought for outings, and notify the user based on the ticket time».
- Tickets are bought on the sites (LeaveLink «Book it»), so the app keeps the time: model `Ticket`, `lib/tickets.ts`
  (rules, .ics), `server/tickets.ts`, `/api/tickets`, `/api/cron/tickets` (docker/cron.mjs every 5 min) + a backstop on
  the player's own sync poll (≤ every 4 min, `after()`), `Tickets.tsx` (TicketHost in Game, above the 3D city too).
- «⏰ Booked? Remind me» on outings + bookable experiences (Travel → things to do), every flight/train/bus row; a cinema
  session time is now a button (prefilled film, hall, cinema position, Cinematicket link); Me → My tickets.
- Reminder = notify() (inbox, toast, push when away; push opens `/play?panel=tickets`), «be at the airport by …»,
  place, booking code; each sent once (conditional `sent` push). «Add to calendar» .ics with VALARMs for iPhones
  without the Home Screen app. Old tickets dropped by the daily cleanup.
- Checked: unit 8 tests, e2e `tickets.spec.ts` 2/2 on :3100 (a real reminder lands in the inbox once), 360×740 fa
  light + dark shots (tab bar now steps aside for this sheet; booking codes in Latin digits — the FD font draws all
  digits Persian).
- UI e2e `e2e/ui/game.spec.ts` run on :3100: 14/14 (new test: Me → My tickets → add → listed). It found a real bug:
  list and form were two Sheets, swapping them ran one's phone-Back cleanup into the other and closed My tickets on
  save — now one Sheet whose title/Back change (like Me). Dev-only: on HTTP/1.1 the save can queue behind the tile
  proxy's ~5 s tiles (6 connections a host) — the test waits 60 s; the backlog's «UI specs click the old Game tab» is
  stale (the spec was already moved to the new shell). Earlier failures in that run were from editing files mid-run.
- Also fixed: Me had two rows keyed "meet" (React key clash); toasts during an outing/mall game moved under its header
  and made pass-through (`html.in-outing`, `useOutingToasts`) — the List view's bottom toasts sat on the stick.
To do:
- [ ] **Prod DB**: `Ticket` table — CI's `prisma db push` on deploy adds it (additive). Check `/api/tickets` on prod after.
- [ ] Not seen: a push reminder on a real phone with the app closed; the .ics on iPhone Safari (should offer «Add to
      Calendar»); the Travel trip row's «Remind me» button layout with real trips loaded (needs live sources).
- [ ] Stays (check-in date from the trip plan) and Travel's own trip plan legs could add tickets automatically once
      the player marks them booked; Takhfifan/Netbarg vouchers have an expiry date that could remind too.

## iPhone outing fixes, desktop Outings menu, product search (2026-12-04, later) — code, unit tests, fa/tr; deployed
Fixed (user tested on a real iPhone and on desktop):
- **Sea white / no water on iPhone**: phones land in the low tier (Safari reports few cores, no memory) → lite water
  material; the far-ripple shader patch touched `clearcoatNormal`, which only the full material has → shader failed,
  no water. Now `#ifdef USE_CLEARCOAT` (outing/atmos.ts). All 21 outings smoke-tested in lite mode with console errors
  caught (`LITE=1` run) — 0 errors. Lesson: smoke tests must listen to console errors, not only page errors.
- **Cable car "keeps taking photos"**: the flash, score pop and countdown were siblings keyed by bare numbers (1 = 1)
  → React mixed them up every 100 ms refresh and replayed the white flash. Keys prefixed (SeaScreen, MallScreen).
  Checked on WebKit as an iPhone: one tap = one photo, one pop.
- **Street sound at sea / in the mall / in a store**: the city's loops (hum, siren, engine) keep their last level
  when the city stops ticking → `street.hush()` + engine to 0 every frame something else is drawn; the car radio
  pauses there too.
- **Desktop Outings tab: Play unclickable**: `.pm-body` had no `min-width: 0` in the desktop row layout, the city
  tabs widened the column past the 480 px panel, Play buttons were clipped under the scrim. Place name/kind stacked.
- Product search: "Discounted only" switches off words like "on sale" too; a gathering with a failed site (Torob
  refuses the Arvan IP) is now kept 20 s, so filter taps don't re-ask every site (keepGathered); opt-in
  "Keep these filters next time" (sort, sites, rating, distance, discount; readPrefs).
Open (asked by the user, not built yet):
- [ ] **Hotel / stay "look inside" in 3D** — plan: lobby (hotel/hostel) or living room (villa/suite/apartment) + the
  room furnished from the listing (beds by capacity, amenities, Kish sea out of the window, ecolodge = orosi window,
  toshak, samovar); the listing's real photos (Stay.photos, up to 8) framed on the walls, marked with the source,
  full-screen on tap. Jabama's CDN sends CORS only for www.jabama.com and Respina none → needs a narrow image proxy
  (whitelisted hosts, image/* only, size cap, cache); Jabama serves any size (`/image/1032x648/…`); Alibaba's CDN 502s
  → skip. Entry: StayView/HotelFinder "Look inside" → Drive `stay` prop (like `outing`) or an event when 3D is open.
- [ ] **Player 360° photos** of a store or stay (equirectangular, client downscale to 4096×2048), keyed like reviews
  ("torob:123", Snappfood code, OSM id, "shop:<id>", "jabama:<id>"), bytes in Postgres like ShopScan, report/hide like
  reviews; viewed as a sphere inside the 3D room.
- [ ] **Decision for the user — video → walkable 3D** (Gaussian splatting / NVIDIA Cosmos-like): needs a GPU box
  (≈10–30 min a room). Options: (a) reuse the product3d runner (scripts/product3d) on a rented GPU, pay per job;
  (b) cheap now: a video becomes a street-view-like walk-through (frames as steps), no GPU; (c) skip.
- [ ] Outings that feel different from each other: distinct vehicle/rider models (Sketchfab CC-BY via assets:find),
  per-outing goals and set pieces, not only rings/flags. (Toasts over the stick: fixed 2026-12-05.)

## 3D mall, every city's outings in 3D, trip budget, swipe-away notifications (2026-12-04) — code, unit tests, fa/tr, README
- **Outings tab** (3D view → 🎡): 21 of the planner's real outings play as 3D games in 6 kinds — parasail/paraglide, dive,
  ride (jet ski, boats, banana, glass boat, dolphins, mangroves), cable car (photo game), slope (sled, snow tube), dunes
  (buggy, jeep) — in 10 looks (Kish, Qeshm, Anzali, Caspian, Alborz, snow, indoor, Yazd at dusk, Kaluts, Chabahar).
  Every one opened, started and driven in headless Chrome at 390×844 with no page errors (dev hook `__drive.outing(id)`).
  Tests `outingGames`, `seaFun`, `outings3d`.
- **3D mall** (`lib/mall.ts` pure + `tests/mall.test.ts`; `drive/mall3d.ts`, `drive/mall/{art,props}.ts`, `MallScreen.tsx`):
  from the Outings tab, a mall's door in the city (`isMallStore`) or `/play?drive=1&outing=mall`. Real stores near you
  in the fronts (walk in → its room + menu, back out into the mall), directory with auto-walk (escalators included),
  tap to walk, Haft-sin hunt (7 items, 5 min, 3 hints, stars). 75 draw calls, 60 fps at 1280×720 / ~59 at 360×740 in
  headless Chrome; a 13-step flow script passed twice (hunt, hint, directory, escalator, walk-in, leave).
- **Trip budget** (`lib/travel/plan.ts` `dailyCost`, `budgetOf`; Travel.tsx `BudgetBox`): how you'll spend on the days
  (thrifty / comfortable / treat yourself, toman a person a day × city price level — Admin → Game settings → Travel
  planner), a budget for everyone with a bar (amber > 90 %, red over), what's left, and what a night may still cost.
- Persian separators: every fa translation with «·» now uses «•» (test `dot`), and the outing HUD uses `dot()`.
To do:
- [ ] Mall on a real phone (fps on the low tier; the stick + drag under a thumb). The lite tier drops env map, dust, half the spray.
- [ ] Mall: stores without a position (Snappfood-only) can't be in it; a «food court» front could list nearby delivery menus.
- [ ] Budget: real per-city food prices (Snappfood menus round each city's centre could set `CITY_COST`), not a fixed table.

## Respina24, one way out of a panel, switches, play from home in 3D, iPad room (2026-12-03, night) — code, unit tests, fa/tr, README, .env.example
- **Respina24** source: flights/trains/buses as a third price, hotels joined with Jabama's (photo first), outings in its
  six cities (`tests/respina.test.ts`, `npm run sources:check` has four Respina rows). Hotel photos: Alibaba's CDN sends
  1–2 MB files in 10–15 s (some days 502) — kept last, Respina's photo first, kind icon underneath, 20 s stall drop.
  Left: 14 of Kish's Jabama hotels have only Alibaba photos (Respina lists only hotels with free rooms) → an own image
  resize/cache proxy would fix it for good (needs `sharp` on the one server; not on Cloudflare).
- Panels: Back **or** ✕, never both (Sheet); every on/off is one switch style (`role="switch"`); 3D settings open
  with «Where you drive» (real GPS / anywhere from home) and the GPS banner is a button to it.
- iPad/desktop: an open side panel reserves its width (`--sheet-room`, simple.css) so the page and tab bar sit beside it.
- **Reviews** on every store card + public shop page (rating in structured data), owner answers, helpful, reports,
  admin tab. Not yet: photos in reviews; reviews on Divar ads / landmarks; review counts on map pins and search rows.
- Front page: six feature cards (trips, reviews, meet people added), «live prices and places from» source names, the
  footer rebuilt (columns, maker link to alitaherimotlagh.remixt.app, home-bar padding), sticky header more opaque.
- Light theme: toasts were dark-on-dark (fixed: panel colours); the explore bar was a dark box with grey text (rebuilt
  in theme colours + «Go to a city…» search); map cluster counts / area count badges made readable. The 3D shop
  screen's `.shop-cover` rule covered the Market shop page (dim overlay, taps blocked) — scoped to `.shop-top`.
  Contrast audit script (Playwright, every panel, light/dark) found nothing else below 3:1.
- Not done: international (world) tickets and stays — needs a world source (Skyscanner/Booking have no open API; Kiwi
  Tequila needs a key) → decision for the user.

## Meet people, 3D sea + chat, «things to do» pages (2026-12-03, evening) — code, unit + e2e tests, fa/tr, README; committed on main
- **Meet new people** (decision row «Dating» below): card (18+, photo blurred until tapped, interests, here-for), browse
  near/anywhere, like/pass, two likes = match → friends + notification + «Say hello»/video call, matches, unmatch,
  block/report (shared `VchatBlock`), hide. Models `MeetProfile`, `MeetLike` (CI's `prisma db push` adds them).
  Unit `meet.test.ts`, e2e `meet.spec.ts` (two users match, block hides, under-18 refused).
- **3D mini chat** (`DriveChat.tsx`): 💬 in Drive's right column → friends (online first) → that DM, the 2D `Chat` inside.
- **3D Kish sea** (`sea3d.ts`, `SeaScreen.tsx`, pure `seaFun.ts` + `seaFun.test.ts`): Menu → 🪁 Parasail off Kish / 🤿 Dive
  the reef, own scenes like a store's room. Seen in headless Chrome at 1280×720 and 360×740.
- **SEO**: `/things-to-do` + `/things-to-do/<city>` (JSON-LD, FAQ, live prices, sitemap, footer); `/play?travel=<city>`.
- Cinema: a failed Cinematicket call isn't retried for 10 min (prod's OSM fallback took 32 s per request).
To do:
- [ ] Sea scenes on a real phone (iPad sim / user's phone): fps on the low tier, the hold-buttons under a thumb.
- [ ] Meet: a reward or nudge to make a card (empty Discover on a fresh server); moderation view for `[meet-report]` logs.
- [ ] Parasail/dive have no prize — add one only if the game layer (`cityGames`) is on.

## Sources pass, notifications, Kish fun (2026-12-03, day) — code, unit + e2e tests, fa/tr, README, .env.example; **not committed**
Probed every source on prod through the app (new `npm run sources:check [url]`). Found and fixed:
- **Notifications: badge with an empty list.** `/api/notifications` filtered `NOT: { tag: "ready" }`, which is SQL NULL for
  untagged rows → 1,936 of 1,990 notifications (local DB) never listed, while `/api/sync` counted them. One filter now
  (`server/inbox.ts`) for list, count, badge and readAll; the inbox marks read by the server's count; unread chat shows
  on Me → «Friends & chat» (it was in the Me badge with no row showing it). e2e `sync.spec.ts` (badge = list).
- **Netbarg empty everywhere**: neighbourhood pages list mostly ended deals and live deal pages had no pin → now its own
  map feed `/deals/dealMap.json?city_slug=` (needs `x-requested-with`), one request per city, 3 h cache: 0 → 74 deals in
  8 km of Sadeghieh. Unit + e2e (stub) tests.
- **Cinemas empty on prod**: cinematicket.org drops the Arvan box (no TCP; fine from the Mac/abroad). Fallback to OSM
  cinemas in Iran (no sessions) + `relay/egress/worker.mjs` (Cloudflare Worker, keyed, host allowlist) + `npm run
  egress:deploy`. Local check: 40 cinemas.
- **Kish fun**: 39 outings (25 new: flyboard, sea scooter, swim with dolphins, wind tunnel, bungee, night shows…) at
  Azar-1405 prices; live prices + «Book it» from kish-takhfif.com's open Store API (36/39 matched); kishtafrihat.ir link
  only (robots.txt disallows /wp-json/); 11 new guide places (Mikamal, Marina clubs, bungee, karting, bowling, Grand pier…).
- Local `sources:check` against :3100 — every source answered (Torob 4 from the Mac's line; Bilbooard 403 known).
To do:
- [ ] **USER: deploy the egress Worker** (`npx wrangler login`, `npm run egress:deploy`), then set `CINEMATICKET_URL` in
      `.env.server` → `gh secret set SERVER_ENV < .env.server` → push. Auto mode refused the Cloudflare deploy for Claude.
- [x] Committed + pushed (322f229), deployed; prod sources checked (cinemas via the OSM fallback until the egress Worker).
- [ ] Netbarg deals' Persian slugs are percent-encoded in our URLs — the detail card's fetch worked on a live page; watch.
- [ ] kish-takhfif restaurant vouchers (Shandiz, Boon, Kokolounge…) are in the Kish «Book online» list, not on the map —
      they need positions (OSM names differ) to become map pins.

## Wishlist from 2026-12-03 (user: "all data in the world, like Google, 3D Kish fun, mini chat in 3D, dating")
Not started — each needs its own session; the order is a suggestion:
- [ ] **More stores worldwide**: only through official APIs — Google Places needs `GOOGLE_PLACES_KEY` (paid, per request;
      scraping Google gets the server banned and breaks its terms), Foursquare Places API (free tier), OSM everywhere
      (already). Iran: Balad/Neshan (have keys?), Snappfood/Divar/Takhfifan/Irangaah done. Decide the paid source first.
- [ ] **Kish fun on the 2D map**: the 39 outings' places as a «Fun» layer on Kish (guide places exist; show them when the
      player is on the island — backlog idea since 2026-11-28).
- [x] 3D Kish (parasail + dive), mini chat in 3D, Meet new people, «things to do» pages — done (section above).
- [ ] **SEO tools, next**: IndexNow ping on deploy; a page per outing (/things-to-do/kish/<activity>) if search data shows
      demand; jet ski in 3D.


## Native map, clusters, video chat, own TURN, Ads tile (2026-12-03, late night) — code, unit + e2e API tests, fa/tr, README; **not committed**
- Map moves like a phone's map app: fractional zoom, longer glide, tiles load while panning (`lib/mapGesture.ts`), double-tap-and-slide
  one-finger zoom, double tap in, two-finger tap out (`game/mapGestures.ts`). Seen working with synthetic pointer events in Playwright.
- Cluster bubbles show the count (CSS specificity bug left them blank), coloured by what most are, 3 sizes (`clusterSize`);
  a source's pile on one point (Irangaah's district-centre doctors, 99+) is dropped from the map and from «Near you» (`lib/mapPiles.ts`).
  Light pins on the plain map seen at 360×740 fa.
- **Video chat with new people** (`VideoChat.tsx`, `/api/vchat`, `server/vchat.ts`, `lib/vchat.ts`; models `VchatQueue`, `VchatBlock`,
  `Call.random`): Next/skip, text over a data channel, friend request, report/block, near-me option, blur until tapped, 18+ confirm.
  Tested end to end in two Chromes with fake cameras (match → connect → message → Next → both re-search); e2e `e2e/api/vchat.spec.ts`.
- Own TURN: `turn` coturn container in docker/compose.yml (use-auth-secret, private peers denied), `lib/turnCreds.ts`, deploy derives
  `TURN_SECRET` from AUTH_SECRET, installer sets `TURN_EXTERNAL_IP` + ufw. Checked with a real coturn: good creds allocate, bad fail, private peer 403.
- Search → «Ads» tile is now a real list (`AdsList.tsx`, `/api/ads/near`, `lib/adsNear.ts`): people's ads + Divar + Sheypoor, search + chips. e2e `adsNear.spec.ts`.
- Manifest: 4 Persian screenshots (`public/screenshots/`) + a Video chat shortcut.
To do / unverified:
- [ ] **Arvan security group: open 3478 UDP+TCP and UDP 49160–49260** (the user's panel) — without it the TURN relay is unreachable.
- [ ] Prod DB: `VchatQueue`, `VchatBlock`, `Call.random` must be added at deploy (db push, additive).
- [ ] Video chat never tried on real phones / mobile data (needs the TURN ports above); call-lte e2e can run once TURN is up.
- [ ] Reports only go to the server log (`[vchat-report]`) — an Admin screen for them is not built.
- [ ] Re-measure the 2D map's worst zoom frame on a phone (was 100–160 ms).

## Check-everything pass (2026-12-03, night) — commit dc67bc4, deployed to prod (run 47050166315 green; checked live:
## Escape/Back on results, the new place card); unit + e2e tests, fa/tr, README; see the Redesign list below
Screen sweep at 360×740 fa (light + dark) of Search, results, place card, Map, ＋ Post, Me and every Me row, Wallet,
Settings, the Search tiles, Travel + Kish guide, and the 3D city. Fixed what it found:
- Escape = Back everywhere (`backStack.ts`; dialogs that handle Escape call preventDefault); a results page is on the
  Back stack (the phone's Back used to leave the app from «pizza» results); tapping Search again returns home.
- Friends & chat: opens the list; Ranks tab, levels and "player" wording only with the game layer.
- Place card tidy (Redesign step 3 below). Store in 3D without the game layer: walking out unpaid twice → the keeper
  takes the things back (`doorCall(…, game)`), no alarm. README «Shopping inside» written.
- Game words in Persian on user screens (Jobs said «درخواست بازی», leave dialog «بازی سر جاش…», help hints, seller
  panels, notifications note, the error box «بقیهٔ بازی…») → app / people. Settings overflowed sideways (grid
  min-width). Metro sheet sat under the bottom bar. Market thumbnails: toman prices shortened (2.5M) — they overflowed.
  3D HUD card: no level / money without the game layer.
- Local DB only: an old «Launch week: double chest loot!» announcement still shows on the landing (prod has none;
  delete it in Admin → Announcements locally if it bothers).
- [ ] **«Ads» tile opens the Market (player shops), not ads.** Wanted: one list of ads near you — people's own ads
      (Product.kind "ad") + Divar posts around — like the other Search sections.
- e2e run 2026-12-03 night: game.spec 13/13 (2 new), shops.spec 6/6, call.spec 5/6 in the run + the 6th green alone
      (flaky under load). [ ] Not run: the rest of the suite (carlab, sound, the other API specs).
- [ ] ~250 Persian strings still say بازی/بازیکن — mostly admin, the 3D game layer, help for old panels; the ones on
      the new shell's screens were changed. Go through `rg ': ".*(بازی|بازیکن)' src/lib/i18n/fa` when touching a screen.
- [ ] Headless Chrome never answers a 2nd getCurrentPosition while a watch runs → the map shows «GPS lost» after 30 s
      in Playwright only (phones keep sending fixes). Not an app bug; ignore in screenshots.

## NEXT SESSION — start here (written 2026-11-26, fourth session)
Shipped this session (code, unit tests 1026+, fa/tr, README, .env.example):
- **Store products in 3D from their photos** — `lib/product3d/*` (≈60 kinds, rules: 98 % of cached items confident),
  `drive/product3d.ts` (templates at real size + the real photo, cut-outs, live GLB swap-in), interior3d uses it for
  every listed thing; shelf labels with ٪ badge + struck old price. Queue/API `server/product3d.ts` (Product3D table:
  20,558 products locally after a sweep), `/api/product3d` (game), `/api/product3d/work` (runner, Bearer token),
  Admin → 🥤 Product models. Runner `scripts/product3d/` (TripoSR on CPU + rembg + Qwen3.5-4B via llama.cpp, pins +
  SHA-256), workflow `.github/workflows/product3d.yml` (every 6 h, 4 shards, chains itself). README → Deploy →
  "Product models" has the setup.
- **Walk-in entry** (`lib/walkIn.ts`): walking at a store's door takes you in; re-arms 7 m away.
- Cherry-picked `fix/cf-schema-sync` (CI deploys run `prisma db push` again — additive only).
Verified on GitHub (run 45835833553): classify 275/275 (~80 s per 25), 4/4 models made and live, ~30 s each on the
runner, US runner reaches cdn.snappfood.ir directly, prod serves the .glb from R2 (32 KB). Left then: 11,268 to make,
4,378 to classify — the full chained run was started 2026-11-26 (4 shards, ~25 runner-hours).
Check next:
- [ ] Look at ~20 live models in Admin → Product models; move AUTO_LIVE (0.72) if bad ones go live. The LLM's kinds are
      loose sometimes («ice-cream cake» → sohan) — correct in the admin or tighten HINT in classifyPrompt.ts.
- [ ] Deploys now retry the build 3× (a Google Fonts hiccup in next/font failed one on 2026-11-26).
- [ ] Optional: GITHUB_DISPATCH_TOKEN + GITHUB_REPO on the server for the admin's "Start runner" button.
- [ ] Inside a store at 360×740 fa + iPad: product templates with photos, labels, walking in; a live model swapping in.
- [ ] Ideas not built: carrying a product (pick up / put back with physics), shoplifting → wanted star, checkout at the
      counter by walking to the keeper; the same ProductKit for market stalls / kiosks / other 3D places.
Older open items from the third session (still open): cones/chairs after the polyline fix (a headless count this
session found nothing — the probe walked the wrong structure, inconclusive), knocking a kit piece, far
camera over roofs, scan floor, setback respawn, NPC store-kind lines — never seen in a browser.

## Store gameplay (2026-11-29) — code, unit tests (shopPlay.test.ts, interior.test.ts), fa/tr; not committed
- Inside a store: bigger shelf labels; a price card over the thing you aim at; tap/E holds it up spinning; «Take» → a
  basket on your arm (its shelf spot empties); pay at the counter (the keeper rings it up, coins for player shops);
  walking out unpaid → keeper calls you back once, then the alarm + a wanted star (`shoplift` crime). Touch stick,
  eased walking, Shift/stick-full runs. Other shoppers browse; aisle signs by menu section; security gates, baskets,
  wall clock, card reader, ceiling fan, sale poster. Products are spread over every fixture, eye level first.
- [ ] Headless run (360×740 fa) showed the stick, crosshair, signs, keeper. NOT yet confirmed: the price card, held
      item, basket, «Pay at the counter», the door warning and the alarm (the script's run ended with 0 stars — check
      whether the door walk reached the door). Screenshots of steps 3–8 not reviewed. README section written 2026-12-03
      night; without the game layer the door now gives the things back (no alarm/star).

## Travel fixes, everything from the Arvan box, city fun (2026-11-28, later session) — code, tests, fa/tr, README
- Found on prod: every upstream answered from the box (Alibaba, MrBilit, Jabama, Jabama Events, Jajiga, adsb), but
  (1) Alibaba searches "failed" when our own pace limit (30/min; one search = 2–4 requests, the day strip asks ±3
  days) ran out → alibaba 120/min, mrbilit 90, jabama 60; (2) the same flight was two rows (Alibaba IATA codes
  AT/MH/VR vs MrBilit ICAO ATS/MEH/V1; «بیزینس» vs C) → `flightId`/`cabinCode`; (3) Alibaba results waited a fixed
  2.5 s though ready in 0.1–0.7 s → polls from 300 ms until complete; (4) airline logos were all broken
  (static.mrbilit.com no longer resolves) and Alibaba-only flights showed «MH» as the airline → Alibaba's
  airlineName/airlineLogo, MrBilit codes mapped onto cdn.alibaba.ir.
- Hourly warm-up (`/api/cron/warm`, docker/cron.mjs; `lib/travel/warm.ts`): 32 busy routes × 3 days + popular
  cities' stays/experiences, one search per 15 s. Phone no longer asks Alibaba's bus search itself (all via server).
- Map tiles through the box: `/api/tile/<src>/z/x/y.png` + disk cache (`tiles` volume, 30 days); Esri stays direct
  (the box can't reach it). SW keeps /api/tile/ tiles for offline.
- City guides with fun for Tehran, Mashhad, Isfahan, Shiraz, Tabriz, Yazd, Qeshm (OSM positions) + 25 new outings.
- [ ] After deploy: check `docker compose logs cron app | grep warm` shows the first run (~3 min after start, ~30 min
      long), `/api/tile/osm/15/21075/12940.png` answers `x-tile-cache: hit` on the second ask, Tehran→Mashhad flights
      merged (few one-site rows), logos showing. Guides at 360×740 fa never seen in a browser.
- [ ] Prices of the 25 new outings are rough 1405 estimates.
- [ ] Images in store cards (cdn.snappfood.ir, Jabama, Divar) still load from those Iranian CDNs directly — fast for
      players in Iran; proxy them too only if players abroad report them missing.

## Kish long tail + buses, redesign wording (2026-12-03, late) — code, unit tests (guideOsm, travelGuide, transit), fa/tr, README; not committed at first
- Guide long tail from OSM (`lib/travel/guideOsm.ts`, `npm run guide:osm -- kish` → `src/data/guide/kish.json`, 355 rows):
  hotels with stars, food with cuisine, banks, pharmacies…; card shows hours, «📞 Call», «🌐 Website»; «About Kish» facts;
  «All» chip renamed «Highlights». Kish buses 1 & 2 (`kish-bus.json`, 57 stops; `isBusStopMember`), 3 cinemas; no metro
  (`metroCityAt` hides the Metro sheet there). "Just the game" map preset removed; "the game" wording → StreetQuest/app.
- e2e UI specs rewritten for the new shell, run 2026-12-03: game.spec 11/11 green; call.spec 6/6 after two fixes
  (Me → «Friends & chat» opens the Social hub, so the specs also tap «Crew & chat»; `open()` warms /api/calls, which a
  fresh `next dev` compiles inside the 15 s ring wait otherwise). «mobile data drops requests» failed once in the full
  run and passed 2/2 alone — flaky under load. call-lte skipped (needs TURN). Not run: carlab, sound, the API suite.
- [x] UX: Me → «Friends & chat» opens the friends list directly (2026-12-03 night; 🏠 on top → the feed).
- [x] «About Kish», Highlights chip, guide map and a place card seen at 360×740 fa (2026-12-03 night). Not seen: a
      card with hours / 📞 Call / 🌐 Website (the beach tapped has none).

## Kish trip (2026-11-28) — shipped in code, unit tests (travelGuide.test.ts), fa/tr, README
- Trip planner: «🗺️ Kish guide» on a Kish stop (`lib/travel/guide.ts`, 57 OSM places: beaches, sights, fun, malls,
  parks, ferries/airport, hospitals; directions, add-to-trip, «Stores & food around it» → explore mode there, where
  Snappfood/Torob/Divar load); «Before you go» checklist under *To book* (`lib/travel/prep.ts`, ticks in `Plan.prep`);
  8 more Kish outings; Kish explore jump; Kish city pack def.
- [~] GuideView + guide map seen at 360×740 fa (2026-12-03 night). Still not seen: PrepList, «Stores & food around it»
      landing in explore mode on Kish with the store layers.
- [~] Build the pack: `npm run city:pack -- kish` — built locally 2026-12-03 (458 places, 82 bus stops); **prod not yet**.
- Checked on prod 2026-11-28 at Kish (26.5376,54.0186): Snappfood 58 vendors (first load ~26 s), Divar, Takhfifan deals,
  Tehran→Kish flights (Alibaba + MrBilit), 118 Jabama stays — all OK. Site opens from abroad (check-host.net: 37/39
  nodes 200 incl. US, UK, DE, TR; ch/is probes failed) and from 5 Iranian nodes.
- [ ] **Torob refuses the Arvan server's IP** (490 in 0.07 s; 200 from a home line in Iran; no CORS, so phones can't
      read it either) → walk-in stores and Torob prices are empty on prod. Options: a partnership/API key with Torob, or
      the relay on a non-datacenter Iranian line. Never spoof a browser. The layer no longer hangs on it (waitTorob).
- Checked across Iran 2026-11-28 (Mashhad, Tabriz, Zahedan, Ahvaz, Rasht, Kish): Snappfood 19–226 vendors, Takhfifan
  2–120 deals everywhere. Divar was empty in Mashhad and Zahedan (Divar's own city centres 21–30 km off) → fixed with
  `divarCityIn` (finds the city by its neighbourhoods) — verified on prod: Mashhad 5 areas / 125 ads, Zahedan 25 ads.
- [ ] **Bilbooard answers 403 everywhere** (server and the Mac; re-checked 2026-12-03, still 403) — its API changed or closed; re-probe the endpoint.
- [ ] Outing prices for the new Kish activities are rough 1405 estimates — adjust when real quotes are known.
- [ ] Ideas: guides for Qeshm, Shiraz, Isfahan, Mashhad (one `guide(...)` each); show guide places as a map layer
      when a player is on the island; Kish buses/cinemas via `transit:build` if OSM has the routes.

## Decisions (answered 2026-11-17 — follow these, don't re-ask)

| Question | Decision | Why |
|---|---|---|
| NPC chat replies | **Hybrid.** Rules engine always (instant, offline, free); free-text chat goes to a server route `/api/npc/talk` calling Claude (`claude-opus-5-5`, effort `low`, `max_tokens` ~200, persona + game state as a cached system prompt, `fallbacks: "default"`). Off unless `ANTHROPIC_API_KEY` is set + admin toggle; per-user daily cap; any error → rules reply. | Iran can't reach the API directly, Vercel can. ~300 in / ~60 out tokens ≈ $0.002–0.003 per reply on Opus 5.5. Switching the model to `claude-haiku-5-5` (~40× cheaper) is the user's call — it's one setting. |
| Fuel price | **Tiered, from settings:** 1,500 (first 60 L quota) / 3,000 (next 50 L) / 10,000 toman (beyond quota, since 17 Shahrivar 1405). Trip cost uses 10,000 by default (a trip is extra driving); "I still have quota" toggle blends the cheaper tiers. | Real 1405 prices; admin can edit when they change. |
| Which iPad is "2019" | **Don't depend on the model** — measure at runtime (benchmark tier). Test against the worst case: iPad 7th gen (A10, 3 GB). | Same code then works on every slow device. |
| Page zoom in the game | Block page pinch-zoom on /play only (map and 3D keep their own zoom); list/travel pages stay zoomable. | Fixes the stuck zoom without hurting accessibility on reading pages. |
| Store toman payments | **No gateway at first:** "contact seller", cash on pickup, or the seller's own payment link (their Zarinpal/IDPay page). Escrow gateway later, once there is an enamad. | Zarinpal needs enamad + a company; no money flows through us = no liability. |
| Ad networks | Self-serve house ads first; **Yektanet** (native) for Iran, **Tapsell** as second; **AdSense** only outside Iran (Turkey). One `AdSlot` with fallback chain; lazy-loaded, never in the 3D view. | AdSense doesn't pay Iranian publishers. |
| Self-serve ads paid in | **Coins** at launch; toman later with the gateway. | Works now, no payment law issues. |
| Shop vs Business | **Link, don't merge:** Business (verified real store) can own one player Shop; one seller center for both. | Keeps claims/plans intact, no migration. |
| Moderation | **Post-moderation + automatic pre-checks** (banned words, price sanity, phone format, duplicate text) + report button; a new seller's first 3 listings are pre-moderated. | Fast for good sellers, safe against spam. |
| Stores per user | **One**; more for verified businesses / paid plans. | Simple; ties into the plans. |

## Redesign decisions (answered 2026-12-02 — the app becomes simple; follow these, don't re-ask)

| Question | Decision |
|---|---|
| What the app is | **Local search + 3D city, equal.** Bottom bar: Find · Map · ＋ Post · 3D · Me. |
| Game parts | **Remove coins, gems, the Game/Play tab**, daily rewards, quests, empire, lottery, ready tray. Hide in UI first; drop DB columns later. |
| 3D city | **"View in 3D"**: drive / walk the street / walk into stores — no game rules (no coins, quests, wanted stars, police, Street Arena). |
| Extras kept | Travel + metro, friends/chat/events (+ Vasatyab), jobs (deliveries & rides), wallet (toman, cash out). |
| Posting | **One ＋ Post button, 3 kinds:** Ad (like Divar) · Product with price in a store (like Torob) · My store / menu (like Snappfood). Free. |
| Buying | Ads: call / chat. Store products: Order → cash on pickup or the seller's own pay link. No money through us. |
| Promotion | **Free for now**, paid (toman) later with enamad + gateway. Replaces "self-serve ads paid in coins". |
| Look | **Light & clean, auto dark**: one brand colour, big readable Persian text. |
| Name | Keep **StreetQuest**. |
| Process | Clickable mockup first → user approves → build in phases. |
| Dating (answered 2026-12-03) | **«Meet new people», not «dating»:** profile card (photo, 18+ age, city, interests, looking for friends / chat / more), browse nearby or in the city, ❤️ like → both like = match → private chat + video call; photos blurred until tapped, block/report, hide me. No gender filters. |

Mockup (8 screens, Persian, clickable): https://claude.ai/artifact/XqH3hQoc5i3goQ3cg5rCR1 — user OK'd it 2026-12-02 ("do it all better, SEO and marketing").
Build (2026-12-03, merged to main and deployed to prod 2026-12-03; npm test clean, 360×740 fa screenshots of landing, Search, Me, ＋ Post, Map, dark Search):
- [x] 1. Game out of the app: wallet/coin chips, Game tab, ready tray, quests/daily reward alerts (server/alerts.ts deleted, old "ready" notices hidden), Profile + Nearby panels deleted. 3D game layer behind `S.cityGames` (off): no crime/police/stars, guns, punches, story missions, Street Arena, party coin prizes, Coin Rush.
- [x] 2. New shell: Search · Map · ＋ · 3D · Me, Search home (lib/findHome.ts), Me (MePanel.tsx), light theme + auto dark (lib/theme.ts, app/simple.css), plain street map by default.
- [x] 3. Place card: equal action tiles two by two (call · **one** directions — our route first, then map apps · 3D · Save), «Order/Buy on site» a tile, plain «Open on site» a link under the card, directory SEO blurbs dropped (`aboutText`); seen at 360×740 fa 2026-12-03 night.
- [x] 4. ＋ Post (PostSheet.tsx): ad / product / my store, free; pickup orders paid at the shop (ShopOrder.currency "toman"); shops free; jobs paid in toman at the handover (lib/jobPay.ts).
- [~] 5. Landing + feature pages + SEO + link previews rewritten (og:fa renders public/og/fa.png). **Not done:** speed pass (measure first screen on a mid phone), manifest screenshots done 2026-12-03 late night.
Unverified / to do next:
- Prod DB: `ShopOrder.currency`, `Delivery.currency`, `Ride.currency` added on the Arvan box 2026-12-03 (db push, additive, default "coins").
- e2e API specs fixed and green: jobs, shops, drive, site, ads, seller, sync. UI `game.spec.ts` 14/14 on 2026-12-05. **Not run:** the full e2e suite, `e2e/ui/{call,call-lte,sound,carlab}.spec.ts` — local Docker Postgres had an I/O error (disk nearly full); restart Docker Desktop and free space, then run them.
- Prod has no announcements (checked 2026-12-03); the seed's "Launch week" one is replaced by a "Post a free ad" one.
- [x] Light pins for the plain map: seen at 360×740 fa 2026-12-03 late night.
- 3D view opened headless 2026-12-03 night: a reported crime adds no star (cityGames off); the HUD card no longer shows
  level / money. Not seen: on foot with no fire buttons (Real GPS mode has no get-out button headless) — check on the iPad sim.
- [x] Coin screens: Wallet shows jobs only (map money lines + Money levels hidden: money is never on the map), balance
  readable in light; old coin-priced products hidden from others (browse, deals, product search, shop page;
  `listedCurrency` in server/shops.ts); Settings: no guns slider / police voice, no sideways overflow.

## Now — run top-down (tools + best practice per step)

0000. **One server on Arvan — LIVE at https://streetquest.remixt.app** (2026-11-28, verified: 200, /api/health ok, LE cert by DNS-01): box `root@37.152.178.0` (Ubuntu 26.04,
     2 vCPU, 2 GB, 28 GB; 22/80/443 open). Key `~/.ssh/arvan-streetquest.pem` (`SERVER_SSH_KEY_FILE` in .env).
     GitHub secrets `SERVER_SSH`, `SERVER_SSH_KEY`, `SERVER_ENV` (= .env.server: fresh secrets + VAPID/Neshan/
     PRODUCT3D_TOKEN, CADDY_TLS=cloudflare) → every push to main deploys; CI points the DNS (scripts/server-dns.sh,
     detaches the Worker custom domain) and Caddy gets the certificate by DNS-01 with `CF_DNS_API_TOKEN` (falls back
     to CLOUDFLARE_API_TOKEN). CF_DNS_API_TOKEN is a DNS-only token for remixt.app (also in .env). The user deleted the
     streetquest Worker on Cloudflare. Why: from abroad Iran drops HTTP(S) to the box (Let's Encrypt and GitHub time out; SSH works).
     "Deploy to Cloudflare" is manual only now. Consequences to handle:
     - [ ] Players outside Iran can't reach the site (unverified from a real foreign browser; GitHub/LE time out).
     - [~] TURN relay for video calls: own coturn in compose (2026-12-03 late night); needs the Arvan ports opened + a deploy.
     - [ ] product3d runner (GitHub, abroad) → server (Iran): every run 2026-11-26…28 failed (classify: HTTP 500 = Neon
           402; reconstruct: setup.sh "venv already exists"). Fixed 2026-11-28: setup.sh keeps uv's Python in the cache;
           each job opens an SSH tunnel (scripts/product3d/tunnel.sh, secrets SERVER_SSH + SERVER_SSH_KEY) to the
           server's :443 — tested from the Mac (health 200, real cert). Decision (user, 2026-11-28): compute stays on
           GitHub (server has 2 GB), everything stored/served on Arvan. Check the first GitHub run end to end.
     - [ ] NPC Claude chat (`/api/npc/talk`) was decided but never built (no Anthropic code in src). From the Iran box
           api.anthropic.com is unreachable → it needs a hop abroad (Cloudflare Worker / AI Gateway).
     - [ ] Empty DB: copy Neon's data once its quota resets (README → "One server").
     - [ ] Local `server:deploy` from the Mac: Docker Hub 403s (Node/Caddy now from mirrors), Mac disk was 100 % full
           and Docker Desktop hit I/O errors (24 GB build cache) — free space + restart Docker Desktop.

000. **Prod down 2026-11-27 — USER**: Neon answers HTTP 402 "exceeded the quota" (`/api/health`), so every DB page
     fails; not the SEO commit. Upgrade Neon or wait for the monthly reset; check what burns compute (product3d runs every
     6 h). Same day the Iran box 37.32.28.215 timed out on every port (22/8443/8790/8791) from the Mac and from Cloudflare
     — check it in the Arvan panel. CI now redeploys the front door after each Cloudflare deploy once GitHub secrets
     `RELAY_SSH`, `FRONT_KEY` (+ `RELAY_SSH_PASSWORD`) are set (`gh secret set NAME`); never run from CI yet.

00. **Cloudflare + Iran deploy — USER** (code done 2026-11-26): `npx wrangler secret put RELAY_URL --name streetquest` =
    `http://37-32-28-215.sslip.io:8790/<RELAY_KEY>`, `RELAY_FOR=all`, `FRONT_KEY` (same as .env, made by the first
    `npm run front:deploy`); push to main (CI deploys); `npm run front:deploy`; then `/api/health?ext=1` + a fresh `?menu=`
    on prod, and open the :8443 address on a phone on Irancell/MCI without VPN. Front door never seen on a real Iranian
    line; box is 1 CPU / 1 GB — watch `systemctl status streetquest-front`. After deploy: Search Console + Bing + Yandex,
    `INDEXNOW_KEY`, resubmit `/sitemap.xml`; NEXT_PUBLIC_SITE_URL = real domain. Prisma (Shop phone/payLink, ShopScan, Product.review, ListingReport, HouseAd)
    is on the LOCAL db only until that deploy.
1. **iPad checks** (code done, never seen on a real iPad/sim): zoom stuck after rotation (`zoomGuard.ts`), page pinch-zoom
   blocked in the game, Settings fit/scroll by touch. Remixt Radio: iOS sim tap + 360 px Persian shot.
2. **Perf** (2026-11-26: benchmark tier, lite city on low, GFX budgets DONE in code + unit tests)
   - Done: `lib/perf/tier.ts` + `graphics/bench.ts` (M1 1.85 Mpx/ms Chrome+WebKit, SwiftShader 0.09; iPad-class score
     0.2 → low verified in headless: 173 calls / 261k tris, 10 walkers, 30 fps pace), `lib/perf/features.ts` (lite city
     follows the low tier, Settings lists the cuts), `GFX_BUDGETS` in frameStats (judged in benchResult, printed by test:lag),
     demotion unlearned after 5 min untouched.
   - [ ] Thresholds for A10–A15 are scaled from FP32 specs, not measured: run the page on the iPad sim/real iPad and read
         `localStorage.sq_gfx_bench`. Medium budget never re-measured after the lite-city change.
   - [ ] Real-device fps + heat (Instruments Energy Log), target iPad 7th gen steady 30 fps for 15 min.
3. **NPC chat** — never heard in a real 3D view / iPhone (store kinds now in replies, 2026-11-26).
5. **Travel upgrade**
   - [~] (2026-11-26, code + unit tests, not seen in a browser) Day strip with each day's cheapest ticket, cheapest day
         green, empty greyed, "Next day with tickets" (`lib/travel/calendar.ts`, Travel.tsx `useDayCells`: ±3 days
         searched ahead 2 at a time through the phone cache). Check at 360 px Persian.
6. **Hero & physics**
   - [~] (2026-11-26, code + unit tests, NOT yet seen in a browser) Bare hands by default in the open city
         (`lib/street/melee.ts`): fire punches right/left/right-hook (reach 1.7 m, 12/18/8 dmg, hook ×1.6), bones aimed for
         a boxer's guard + strike (avatar.ts `fists`/`aimBone`, rig-agnostic), first-person fists (viewmodel.ts), swing/
         thump sounds (+ `punchSwing`/`punchHit` slots), Q cycles fists → pistol → SMG, X/3 holsters, HUD ✊ button,
         touch triggers show a fist, punches are "hitPerson" crimes, bystanders back off (`npc.scuffle`), keepers/NPC talk
         react to `combat.gunOut` instead of aim. Matches always guns.
         CHECK: headless boot with guest + `/api/loc {sim:true}` timed out at 240 s on :3100 (cold) — retry warm; look at
         the guard/jab/hook close-ups (wrap `__drive.gfx.render`), first-person fists, a punch on a walker.
7. **Shop interiors** — never tried with a real Polycam/Scaniverse export; never seen on iPhone/iPad Safari; scan floor +
   keeper done 2026-11-26 (`lib/scanFloor.ts`); left: owner places products onto scan shelves (an editor on /shop-scan); CC0 props + baked AO + real product photos (proxy
   Snappfood CDN via /api/img); 360×740 Persian + iOS sim shots.
8. **Metro** — Karaj has no line of its own in OSM yet (Line 5's Karaj stations are in Tehran's network). Istanbul's
   exits need the Turkey extract (`npm run transit:build -- istanbul <turkey.osm.pbf>`, ~600 MB).

## Stores & ads plan (after step 0; decisions above)
1. Player-store flag + filter: product search done 2026-11-26 (source «Player shops»); left: 3D pole signs, a /p/ product
   page, API v1.
2. Source-parity flows: Snappfood menu+options+orders, Divar fields+chat+renew, Torob compare, Takhfifan vouchers,
   cinematicket/Jabama event sessions + QR tickets, travel tickets, bookings.
3. Ads: placements done (shop pages, product search, outings — `adPositions`). Left: the networks' real script URLs
   from the user's publisher panels (YEKTANET_SCRIPT / TAPSELL_SCRIPT / ADSENSE_SLOT).
4. Panels: Seller center done 2026-11-26; buyer orders, advertiser and the moderation queue already existed. «My
   tickets» exists since 2026-12-05 (times + reminders, typed in or prefilled); left: a ticket's QR / PDF from the
   site (needs source-parity tickets, item 2) — a photo of the ticket attached to it would be the cheap step.
5. Trust & safety: limits on new listings / ads done 2026-11-26 (reports had their own); audit log exists.

## Game / 3D city (open)
- [ ] Women NPC models (no CC BY hijab/chador model exists — needs a custom/commissioned one).
- [ ] Real rigged soldier for the arena (candidate MadTrollStudio "Low Poly Soldiers Rigged Free", police.py approach).
- [ ] Gangs, drive-by from the car (helicopter, respawns, fines done 2026-11-26; fines are 0 until the admin sets them).
- [ ] Helicopter rotor sound needs a recorded sample (sound slot); "cover" (bridges/tunnels) doesn't hide you from it yet.
- [ ] Hand-built short-range arenas for 5v5 bomb matches; sidearms in the bomb-mode buy strip; traffic-light model.
- [ ] Real Tehran building footprints (Overture / Microsoft ML; OSM ~1 % in Tehranpars).
- [ ] NPC control beyond wait/come/go home; slope animation. (Traffic plates exist — fleet3d plate atlas; confirm visually.)
- [ ] Visible tris ~425k — watch mid-range Android. (Far camera vs walls fixed 2026-11-26 — confirm in a real city.)
- [ ] Perf ideas: Drive re-renders on HUD sig changes, tile-add hitches; alley/service widths need OMT `service`.
- [ ] Iranian radio stations (IRIB streams not https).

## Map / UI (open)
- [~] 2D map zoom: fractional zoom + tiles while moving done 2026-12-03; worst frame not re-measured on a phone.
- [ ] Apple-Maps-style minimal map UI; more lists on the shared engine (`lib/listEngine.ts` — shop products use it); product search on iPad.
- [ ] Persian middle dots: fixed in translations and code joins 2026-11-26; admin screens still use «·» (left on purpose).
- [ ] Feature inventory page (keep/remove), incl. gems/coins — user said "don't touch" money; let them decide.
- [ ] Worldwide menus beyond OSM need a source (Google Places key unset).

## Data & sources (open)
- [ ] Live Torob per-store stock in prod (this Mac gets 490; never spoof UA).
- [ ] Turkey travel sources; Booking.ir / Flytoday real data (link-only now); Digikala link-only (bot wall).
- [ ] Activity prices in `lib/travel/activities.ts` are estimates → real figures; real activity booking (link-out now).
- [ ] Hotel/Bilbooard real photos never seen (alibaba cdn 404, bilbooard 403 from here).
- [ ] Relay needs HTTPS + a domain before browsers can use it. (Workers' fetch to https on :8791 timed out in the probe —
      keep the server→relay hop on plain HTTP by sslip.io name, or put the relay behind the front door's TLS.)

## Needs the user (can't be done from this Mac)
- [ ] Run e2e never run here: realReset, local, arena radius, 11-11 API specs, `e2e/api/gameFiles.spec.ts`
      (an e2e run clobbers the :3000 dev server). Write e2e for /api/sync `cfg` + admin dev access.
- [ ] `ANTHROPIC_API_KEY` on Vercel if NPC Claude replies should go live.
- [ ] Vercel: `BLOB_READ_WRITE_TOKEN`; relay redeploy (Takhfifan paths, Divar detail); answer RELAY_FOR for IETT.
- [ ] Yektanet / Tapsell publisher accounts (and AdSense for outside Iran) when ads start.
- [ ] Prod city pack rebuild `npm run city:pack:prod -- tehran` (needs OK).
- [ ] Live IETT needs a Turkish relay (`IETT_URL`); IETT GTFS download needs a VPN.
- [ ] Voices: `npm run assets:voices`, English clips on /dev/voices, `NEXT_PUBLIC_TTS_BASE` hosting; HF credits are 0.
- [ ] Recorded sounds from soundsnap need the user's subscription (assets/sounds/<slot>/).
- [ ] Real-device fps + heat check on the iPad (Instruments Energy Log) and `npm run test:lag` on the phone.
- [ ] README: hero moves, Sky Rings, dev access.

## Never seen working in a real 3D view (check on the iPad sim / user's browser)
Settings voice picker + loading-screen voice line, plates, follower orders, slope lean, sign look + wall packing,
shopkeeper run-in, people separation, crowd prewarm, kerb stepping, partner billboards/branded signs, 3D planes,
bridges, Ottoman mosques, billboard trailers, skydive, hero moves, Turkish police livery.

## Done record
2026-11-26 (3): metro RAPTOR/fares/exits/map lines, z-index tokens, kit props, place categories, prayer check, hotels streaming,
travel sources + extras, list engine, Seller center, limits, NPC kinds, ad positions, player search, camera, scan floor,
setbacks, helicopter, «•» in Persian, db client leak fix.
2026-11-26 (2): moderation tests/i18n, bare-hands protocol, punching players, knockable props, URL filters, house ads + AdSlot.
2026-11-26: travel day strip with prices (code). GPU benchmark tier + lite city on low + per-tier draw budgets (lib/perf/{tier,features}.ts, graphics/bench.ts).
AAA graphics steps 1–7 (film look, medium tier, SSR, night lights, atmosphere, city detail, car look) — see README
"Realistic graphics" … "Car finish". Older waves: see `git log`.
