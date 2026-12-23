# StreetQuest — everything near you, in one search

A local search app with a 3D city, in any phone's browser (Persian, English, Turkish). Find food, stores,
prices, ads and trips around you with phone numbers, hours and directions; post a free ad, list products or
put your store on the map; and see your real street in 3D before you go.

## The app (2026-12 redesign)

The app used to be a GPS game with a search tool inside; friends found it confusing. Since December 2026 it is
a simple search app. Decisions: BACKLOG.md "Redesign decisions"; mockup linked there.

- **Bottom bar: Search · Map · ＋ Post · 3D · Me** (`lib/appView.ts`, `Game.tsx`). The old Game tab, coins,
  gems, quests and the HUD wallet are gone from the app. Old links (`?view=game`, `?panel=play|store|nearby`) open
  Search or Me.
- **Search** (`components/list/ListView.tsx`, `lib/findHome.ts`): one question ("What are you looking for?"),
  one box, eight category tiles (food, shops, prices, ads, deals, health, travel, then the metro where there is
  one, else hotels) and the places nearest to you. A tile or a search opens that section as a full page (back ·
  title). **Ads** is one list of every ad near you (`list/AdsList.tsx`, `lib/adsNear.ts`, `/api/ads/near`): people's
  own ads posted here first (approved, open shop within 50 km), then Divar's and Sheypoor's by neighbourhood, taking
  turns, the same title once; a search box and a chip per source; a person's ad opens their shop, a site's ad its
  neighbourhood card. The phone's Back, Escape, or tapping Search again returns to the home. Links: `/play?view=list&q=pizza`,
  `&cat=food`, `&tab=hotels`. On a keyboard, Escape closes whatever is on top, like Back (`game/backStack.ts`).
- **Map**: the same places on the plain street map (the fantasy look and the others stay in the style picker),
  with a "Search this area" bar on top. Money drops, timed jobs and strangers are no longer drawn; friends are.
  It moves like a phone's own map app (`lib/mapGesture.ts`, `game/mapGestures.ts`): a pinch stops at any zoom
  (no snap back to a whole level), a flick glides on, tiles keep loading while it moves (no blank squares), a
  trackpad zooms smoothly; **double-tap and slide** zooms with one finger (down = in), a double tap zooms in and a
  **two-finger tap** zooms out. Crowded places become one bubble with **how many in the middle**, in the colour of
  what most of them are, bigger the more it holds (tap: zoom in). A source's **pile of places on one point** (Irangaah
  files hundreds of doctors with no exact address on their district's middle) is left off the map — they're still in
  search (`lib/mapPiles.ts`). The plain map's pins are light discs (`.map-classic`), and a tile still loading is the
  map's paper colour, not black.
- **＋ Post** (`PostSheet.tsx`): three kinds, all free: an ad (Divar-like; a personal shop is made on the
  first one), a product with its price (Torob-like), or my store / menu (Snappfood-like). Every post is checked
  automatically; a new seller's first three are also seen by a person. `?post=1` opens it.
- **Buying**: ads by call or chat. Store products are **ordered for pickup and paid at the shop** (cash, card
  or the seller's own payment link): `ShopOrder.currency = "toman"`, no escrow, no fee, the pickup code as
  before. Old coin orders keep their old rules. Shops are free (`shopOpenCost` / `shopRenewCost` /
  `shopFeePct` 0, 365 days).
- **Video chat with new people** (`VideoChat.tsx`, `/api/vchat`, `server/vchat.ts`, rules `lib/vchat.ts`): Me or
  Friends & chat → Start, and you're face to face with someone else looking right now; **Next** for someone new
  (the other side moves on by itself), type messages (a WebRTC data channel, instant), ＋ sends a friend request,
  ⚑ reports or blocks. Options: only people near me (within ~50 km by last position; the other side only sees
  "Nearby", never a distance or a place), blur new faces until tapped (on by default). 18+ is confirmed before
  the first start. The same two aren't matched again for 15 minutes; a block or report is for good, and 3 reports
  from different people within a day keep someone out for a day (`[vchat-report]` in the server log). Same
  language is preferred. A match is an ordinary call row (`Call.random`, created live — it never rings and stays
  out of call history), so the 1:1 call's WebRTC session, relay and diagnostics carry it; a match that can't
  connect in 20 s moves on. Link: `/play?vchat=1`.
- **Meet new people** (`MeetPeople.tsx`, `/api/meet`, `server/meet.ts`, rules `lib/meet.ts`; decided 2026-12-03: a
  "meet new people" feature, not a dating app, no gender filters): Me → Meet new people. **My card** — first name,
  year of birth (18+ only; the card shows the age), city, a photo (blurred for others until tapped, the video chat's
  blur setting), up to 8 interests, a short "about me" and what I'm here for (🤝 new friends · 💬 someone to talk to ·
  ❤️ maybe more); "show my card" hides it at any time. **Discover** — people anywhere or **near me** (30 km, by a
  position rounded to ~1 km, shown as "3 km away", never closer than 1 km), shared interests, the same "here for",
  close, active and with a photo first; ❤️ like or pass. **Two likes are a match**: both get a notification, they
  become friends (so DMs, calls and the 3D chat just work) and the match screen offers "Say hello" and a video call.
  **Matches** lists them; unmatch ends the friendship. Block / report uses the video chat's `VchatBlock` (hidden
  both ways everywhere; three reports in a day lock someone out of both for 24 h, `[meet-report]` in the log).
  Models `MeetProfile`, `MeetLike`. Link: `/play?panel=meet`.
- **My tickets — reminders before what you booked** (`Tickets.tsx`, `/api/tickets`, `server/tickets.ts`, rules
  `lib/tickets.ts`; model `Ticket`): tickets are bought on the sites that sell them, so the app keeps the time.
  «⏰ Booked? Remind me» next to an outing's «Book it» (Travel → things to do), on every flight / train / bus row, and
  a tap on a film's session time in a cinema card open the form already filled in (what, when, where, the booking
  link, people); Me → My tickets lists them, adds one by hand (outing, cinema, event, flight, train, bus, check-in,
  other), edits and removes. Each kind has its reminders (flight: 1 day + 3 h before; cinema: 3 h + 30 min; others
  1 day + 1 h) and the player picks any of 1 day / 3 h / 1 h / 30 / 10 min. A reminder is a notification (inbox,
  toast, and a push to the phone when the app is closed — it opens My tickets): «✈️ Tomorrow at 08:30: Tehran → Kish»,
  «be at the airport by 06:30», the place and the booking code. Sent once each (claimed in one conditional update), by
  `/api/cron/tickets` every 5 minutes (`docker/cron.mjs`) and, as a backstop without a cron, on the player's own sync
  poll at most every 4 minutes; reminders whose time had already gone when the ticket was saved are skipped, and two
  due together (a cron outage) send one. «Add to calendar» downloads an .ics with the same alarms (for an iPhone
  without the Home Screen app, which gets no pushes). Days are picked in the player's calendar (Solar Hijri in
  Persian), times in Tehran (or Istanbul); booking codes stay in Latin digits. Tickets that ended two days ago are
  deleted by the daily cleanup. Link: `/play?panel=tickets`.
- **Me** (`MePanel.tsx`): my store and wallet, my ads & products, my orders, friends & chat (the friends list;
  🏠 on top opens the social feed; leaderboards and levels only with the game layer), where to meet
  (Vasatyab), events, jobs, notifications, verify my real store, saved places, settings (language, theme,
  sound, 3D, app).
- **Place card** (`StoreInfo.tsx`): a row of equal buttons on top — call (or find the number), **one** directions
  button (our own route with live traffic first, then Neshan, Balad, Google Maps… — `NavigateWith.tsx`), see it in
  3D, **Save**; ordering on Okala / buying a Netbarg deal is a button too, a plain "open on the site" is a link
  under the card. A directory's own page blurb («… اوقات شرعی و هوای شهر و پرسش‌های متداول») is not shown as the
  store's description (`aboutText`, `lib/stores/directory.ts`).
  Saved places stay on the device (`lib/saved.ts`, localStorage `sq_saved`, up to 100) and are listed in
  Me → Saved places with directions.
- **Jobs: deliveries & rides** pay in **toman at the handover** (`lib/jobPay.ts`; `Delivery.currency`,
  `Ride.currency`), suggested from the distance (rides 40,000 + 15,000/km, parcels 30,000 + 10,000/km, rounded
  to 5,000). Nothing is held or refunded; old coin requests keep escrow.
- **3D** is "see it in 3D": drive, walk, go into stores. 💬 in the right column is a **mini chat** with friends and
  matches (`drive/DriveChat.tsx`, the 2D app's `Chat` inside, so it's the same conversation; typing never drives
  the car). Menu → **🎡 Outings** plays every city's real outings as short 3D games, each its own scene drawn instead of
  the city (`lib/outings3d.ts` maps the planner's activities to a game + look; `drive/sea3d.ts` + `drive/outing/*.ts`,
  HUD `SeaScreen.tsx`, rules `lib/seaFun.ts`, `lib/outingGames.ts`): parasail through gold rings off Kish (or
  paraglide behind a jeep in Yazd), dive the reef for pearls with an air tank, race a jet ski / boat / banana /
  glass-bottom boat / dolphin trip through buoy gates (Kish, Qeshm's Hara mangroves, Anzali, Chabahar), Tochal's,
  Ramsar's and Kish's cable cars as a photo game, a mountain sled / snow tube that must brake for the bends, a buggy
  or jeep to every flag in the Kaluts and Yazd's sand sea. Your city first, any other city a tap away; the intro card
  says what the real one costs with «Book the real one»; best results stay on the device. Link straight to one:
  `/play?drive=1&outing=kish:para`. 1–3 stars; a stick on phones, arrows/WASD on a keyboard, drag to look.
  **🛍️ Walk round a mall** (top of the Outings tab, or walk into a mall's door in the city —
  `lib/mall.ts` `isMallStore`; `/play?drive=1&outing=mall`): a two-storey mall built round the real stores near you
  (nearest first, each lit and signed; the rest of the fronts show the usual trades by name only, never a made-up brand),
  under a glass barrel vault with sun shafts, a tiled fountain under a mirror-work dome, an eight-pointed-star medallion,
  palms, posters of Isfahan / Kish / Persepolis / Yazd, the season's banners (Yalda in December, Nowruz in March), a
  Persian carpet and a tiled iwan at the far end (in Kish: the Persian Gulf and the Greek ship), shoppers from the
  street's people models. First person: stick + drag (or WASD), tap a shop or the floor to walk there, ride the
  escalators, a directory that walks you to any shop. A real store's door offers **Walk in** — its own room with its
  real menu (ShopScreen) opens over the mall and leaving it puts you back in the mall. **Haft-sin hunt**: the seven
  things of the Nowruz table are hidden round both floors — 5 minutes, 3 hints, the table by the fountain fills up as
  you find them, 1–3 stars (`drive/mall3d.ts`, `drive/mall/{art,props}.ts`, HUD `MallScreen.tsx`). Its game layer (guns and fist fights, crime → police
  and wanted stars, story missions, Street Arena, coin prizes for party games, Coin Rush) is behind
  **Admin → Game settings → "Game layer"** (`cityGames`, off). Party races and tag stay. Store missions in the
  Business panel only show with the game layer on (or when a store still has an old campaign).
- **Theme**: light and clean by default, dark when the device is dark, or pinned in Me → Settings
  (`lib/theme.ts` sets `data-theme` before the first paint; `app/simple.css` holds the tokens and the new
  screens; overlays use `rgb(var(--ink) / a)` so they flip; the 3D city and its loading screen stay dark).
- **Landing & SEO** (`app/page.tsx`, `landing.css`): a search-engine hero with the real home screen drawn in a
  phone, category links into the app, three pillars, a block for shop owners, steps, FAQ (FAQPage JSON-LD,
  WebSite SearchAction, WebApplication, Organization). Feature pages: `stores-prices`, `post-free-ad`,
  `store-on-map`, `3d-city`, `travel`, `metro`; **Things to do** — `/things-to-do` (every city with outings, by
  mood) and `/things-to-do/<city>` for each (`lib/thingsToDo.ts`, built at deploy from `lib/travel/activities.ts`
  and the guide): each outing with its price a person and time, today's price where a site sells it (Kish Takhfif,
  Jabama…), the places on the map, FAQ, TouristDestination + ItemList JSON-LD with offers, links to nearby cities,
  and "Plan a trip" (`/play?travel=<city>` opens the trip planner there); all in the sitemap and the footer; `/features/street-arena` and `/features/earn-money` redirect
  (next.config.ts). The link preview is `app/og-card` (English) and `public/og/fa.png` (Persian, rendered with
  Vazirmatn by `npm run og:fa`).

## Older game features

Most of what follows is the game StreetQuest used to be. Its code and admin settings are still there, but the
app no longer shows it (see above). Three games stacked on one real-world map:

- **Strategy (Generals: Zero Hour style)** — pick a faction, plant a base where you stand, build power /
  supply / barracks / factory / airfield / turrets on real timers, train an army, capture oil derricks
  and siege rival bases. Battles are auto-resolved.
- **Life sim (The Sims style)** — your commander has Hunger, Energy, Social and Fun that drain in real time.
  Eat food you find, sleep at your base, hang out with nearby players or check in at real cafés, bars and parks.
  Time alone never drags a need below a floor, and a long break counts as a night's sleep, so coming back
  never means a miserable commander. Mood scales XP, combat HP and Street Empire income (all tunable in
  Admin → Game settings → Life sim).
- **FPS (Counter-Strike / CoD style)** — walk within 200 m of an enemy base while other players are online and
  you can *breach* it: a live first-person match (capture the zone or wipe the defenders + garrison bots,
  no respawns). World **bosses** roam the map with shared HP — raid them in first person or bombard them.

- **RPG** — your commander is a hero: pick a class (Vanguard, Marksman, Engineer, Quartermaster, Warlord),
  spend attribute points (STR/AGI/INT/CHA) each level, and loot gear (weapon/armor/gadget, 4 rarities, random
  affixes). The equipped weapon is your FPS gun (rifle, SMG, marksman rifle, LMG). Salvage gear for 🔩 scrap,
  forge it higher. A 13-chapter campaign plus 3 daily quests guide you through every system.
- **Deeper RTS** — unit counters (infantry / vehicle / air), Generals-style veterancy (Veteran → Elite →
  Heroic), a research tree paid in coins + scrap, General's Powers bought with Command Points (Supply Drop,
  Spy Drone, Paradrop, Artillery Barrage, Battle Cry…), and permanent **outposts** on the real map:
  capture them, garrison troops, collect tribute, fight the faction war.
- **Clash of Clans rules** — sieges score ★★★ by destruction %, loot scales with destruction, trophies and
  leagues (Bronze → Legend, league bonus loot), Army Camps cap housing space, Builder's Huts add
  concurrent builders, the Vault protects coins, Walls add HP, 💎 gems rush any timer, attacking breaks
  your shield, and you can take revenge from your battle reports.

- **Tower defense on the real map** — build towers where you stand inside your territory (🔫 MG Nest, 🎯 Sniper,
  💣 Cannon, 🚀 SAM, ⚡ Tesla). Their range rings are on everyone's map and they **shoot rival commanders** who walk in:
  you have street HP, get downed (lose some coins to the tower owner, 3 min recovery), and rookies below level 3
  are spared. Fight back by running in and planting C4 (hold to plant — closer means a bigger blast) or by marching a squad at it.
  **Raider waves** march on bases (HQ 2+) every hour or two — or provoke one for ×1.5 bounties. Towers, guard squads
  and base turrets (yours and your crew's) shoot them live on the map; commanders near the base call in ✈️ airstrikes;
  leakers steal coins.
- **Real-time strategy on the map** — deploy squads from your base. They march at unit speed (everyone sees them,
  enemy composition is fogged without Radar), guard a spot (shoot rival commanders, defend against raiders,
  reinforce nearby bases/outposts), or attack an enemy tower, squad, base or outpost. Redirect or recall them
  mid-march. Base buildings are drawn around every base so you can scout rivals.
- **Street Empire (idle tycoon)** — an AdVenture Capitalist-style idle game in 🎮 Play: 11 street businesses (hot dog cart →
  spaceport), tap to run a cycle or hire a manager to automate it, count milestones (speed ×2), cash upgrades, offline
  earnings (vault upgrades), fame stars (prestige, +2% each), empire ranks that pay coins and gems in the main game, and
  dividends every 4 h. 🔋 Power cells on the map double income for 30 min (stack to 4 h).
- **Every step counts** — a phone pedometer (accelerometer peaks gated by a walking rhythm, so shaking doesn't count)
  reports steps while the game is open; GPS distance on foot fills in when the sensor can't. Steps today boost empire
  income up to ×2 at 10,000; banked steps buy instant Step Rushes; step quests, milestones and a weekly world goal.
  The server caps every report by a believable cadence. (A web page can't count while it's closed — a native wrapper
  with HealthKit / Health Connect would be needed for that.)
- **Chests open on the spot** (with a celebration) and **C4** is planted by holding a button — the closer you dare to
  stand to the tower, the bigger the blast (decided by the server from your position).
- **Squad runs** — start a run solo, as a 🏎️ race (podium pays +50% / +25%) or a 🤝 co-op run (+20% per teammate);
  squadmates' live positions show on the map. Crew **pings** (⚔️ attack / 🆘 help / 🚩 rally / 💰 loot) coordinate it all.

- **Street combat** — shoot rival commanders, enemy towers and squads within 60 m (headshots, cooldown, hero
  damage bonus). Downing someone takes coins and trophies. Rookies (< level 3) can't fight or be shot.
- **Superweapons** (Generals: Zero Hour) — Dragon ☢️ Nuclear Missile, Coalition 🔆 Particle Cannon, Insurgency 🚀
  SCUD Storm. Built at HQ 4, charge for hours, hit anywhere within 5 km. Everyone near the target sees a public
  countdown and can run; SAM sites intercept missiles; the blast hits towers, squads, bases, garrisons and
  commanders; nukes and SCUDs leave radiation/toxins that keep hurting anyone who walks in.
- **King of the hill flags** — plant a flag on a real spot; it pays while you hold it. Rivals capture it by
  standing on it for 60 s while none of your crew is there.
- **Bounties** — put coins on a rival's head; whoever downs them (gun, tower, superweapon) collects.
- **Photo & text posts** pinned to places — only visible to players who walk there; likes pay XP, reports hide abuse.
- **3D art kit** — every emoji in the game (UI, server messages, translations, map markers) is drawn as a glossy,
  outlined, top-lit vector icon with idle animations (`src/components/art`); preview them all with
  `npx tsx scripts/art-preview.ts art.html`.
- **Polish** — synthesized sound effects (Web Audio; mute button) that real recordings replace slot by slot (see
  *Recorded sounds* below), 3D game-feel animations, in-app
  dialogs instead of browser pop-ups, iPhone (notch/landscape) and iPad (side panels) layouts, achievements
  for every system.

- **Story missions** — an 8-chapter campaign played on real streets: waypoints are placed around wherever you
  are, with *go* (reach a marker), *find* (hidden spot, hot/cold detector only) and *hold* (stay in a zone) steps.
- **GPS games** — 🧭 Treasure Hunt (hot/cold, the spot never leaves the server), 🏃 Street Sprint (distance on
  foot; driving doesn't count) and 🏁 Checkpoint Rally.
- **Goals** — a weekly 🌍 world operation everyone works on together, a weekly faction goal (with a live faction
  race) and permanent personal milestones with tiers. Everyone who contributed claims the shared rewards.
- **Store & sponsor spots** — gem packs via Stripe Checkout, coin offers / instant heal / energy drink / base
  shield paid in gems, and rewarded sponsor spots (timed server-side, daily cap, views and clicks per sponsor).
- **Ads in lists** (`components/AdSlot.tsx`, `lib/ads/slot.ts`, `server/houseAds.ts`, `/api/ads/{slot,go,house}`): one
  slot in the Market list, under a shop's products (for buyers), in product search results, under hotel results and
  under the outings to book — after the 3rd row, then every 12th (`adPositions`) — loaded only when it scrolls near,
  never in the 3D city. It shows a
  **player's own ad** first: Market → My shop → 📣 Advertise buys views with coins (Admin → Game settings "Coins per 100
  ad views"), the text is pre-checked like a shop listing (banned goods refused, a new advertiser's first ads wait in
  Admin → Listings; turned down = coins back), and views/clicks are counted. With none running, the slot tries the
  networks for the player's country: Yektanet then Tapsell in Iran (`YEKTANET_SCRIPT`, `TAPSELL_SCRIPT`), AdSense only
  where the player is known to be outside Iran (`ADSENSE_CLIENT` + `ADSENSE_SLOT`); a slot nobody fills disappears.
- **Filters in the address** (`lib/urlState.ts`, `components/useUrlParam.ts`): trip and hotel filters, and the Market
  search and category, and a shop's product search / sort / chips, are kept in the page URL — a filtered list can be
  shared, reloaded and gone back to.
- **One list engine** (`lib/listEngine.ts`): a kind of item declares its search text, sorts, filter chips, price and
  a lead order once (a `ListSpec`); `runList` searches every word in any order (Persian/Arabic letters and digits
  folded), filters, sorts stably, and `chipCounts` puts on each chip how many it would show. A shop's products use it
  (`lib/shopList.ts`): a search box from 6 products, newest / cheapest / most expensive / biggest discount / best
  selling, «On sale» and «In stock» chips, sold out always last.
- **Live game settings** — Admin → Game settings edits every tunable (reach radius, rewards, multipliers, timers,
  ranges, goals, gem packs, ads…) and Admin → Game data edits unit/building/tower/item/research stats. Changes go
  live within ~15 s, no redeploy.
- **Car lab** — Admin → Car lab (`/admin?tab=cars&car=xantia`) shows every vehicle exactly as players get it (the
  real 3D models once loaded): orbit, front/side/rear/top/wheel views, all cars side by side, paint, dirt, rain on the
  paint, night with headlights, clear coat, driver and cabin, wireframe, steering — and 📸 Screenshot. Its check
  (`drive/carCheck.ts`) flags parts exported inside out (drawn see-through — the game turns them round on load),
  the cabin poking out of the glass, floating or sunk wheels and too many triangles. Scripts drive it through
  `window.__carLab` (`pick`, `set`, `view`, `lineup`, `shot` → PNG, `check`, `real`; `e2e/ui/carlab.spec.ts`).
- **Admin → Browser errors** (`/api/log`, `lib/clientLog.ts`, `components/ClientLog.tsx`): what went wrong in players'
  browsers — crashes, files that didn't load, requests to our server that failed, blocked connections (the realtime
  server, map tiles, a travel site the phone asks itself) — grouped by error with how often, from which countries and
  on which browsers (never who; ≤8 reports a page, 30 per network per 10 min). Also in the server log:
  `vercel logs --environment production --query client-error`. A part of the screen that crashes (a panel, the map,
  the List view, the 3D city, a store) shows a small "didn't load — Try again" card in its place (`components/Guard.tsx`)
  instead of taking the whole game down.
- **Admin → Objects** — a searchable, filterable grid of every object in the game: cars, people, the soldier and
  police, guns, street props, loot, markers, store kinds and stores' own 3D buildings, each with its file, size,
  triangles, licence/credit and where it is used, and a lazy turntable (`drive/turntable.ts`: one shared WebGL
  renderer for all cards, models freed when scrolled out). The catalog is generated from the game's own registries
  (`lib/objectCatalog.ts` reads `fleet`/`carModels`/`peopleModels`/`propModels`/`arena/weapons`/`catalog`/`places`
  and the landmarks table — no second list). File sizes, triangles, bones and bounds of the shipped `.glb` files come
  from `npm run assets:catalog` (`scripts/object-catalog.ts` → `src/lib/objectCatalog.generated.json`; run it after
  `assets:cars`/`assets:people`/`assets:props`/`assets:arena`).
- **Admin → Model update** — replace a built-in model without a deploy. Upload a `.glb` for a slot (`car:<key>`,
  `person:<key>`, `arena:soldier`, `arena:police`, `arena:civilian`, `arena:weapons`, `props:street`); `lib/modelCheck.ts` checks it in
  the browser and again on the server (4 MB, triangle budget per kind, the parts/bones/clips the game looks up —
  a car's `paint`/`kit`/`head`/`tail`/`wheel` (+`_far`) and wheel positions in the scene extras, a rig with `spine` and
  the `Idle`/`Walk`/`Run`/`Death` clips for soldiers, `fp_<gun>` nodes for guns — and a believable scale). The new
  model is shown next to the live one; **Publish now** (or **Save as draft**, then Publish) makes it the slot's
  active `ModelOverride` version; **Roll back to this** activates any earlier version, **Use the built-in model**
  drops the override; every version keeps who uploaded and published it, and when. Players get it from the cached
  public manifest `GET /api/models` (30 s server cache, ~1 min at the CDN): the loaders (`drive/gltf.ts`,
  `arena/avatar.ts`) ask `drive/modelOverride.ts` for a built-in file's replacement first and fall back to the
  built-in file on any failure. Storage: Vercel Blob when `BLOB_READ_WRITE_TOKEN` is set, otherwise
  `public/uploads/models/` (development only — a production server needs the token). Props: the per-kind `top`
  heights in `propModels.ts` stay the built-in ones.
- **Admin → Graphics** — every parameter of the 3D city's quality tiers (`graphics/quality.ts` `Profile`: resolution,
  MSAA, bloom, AO, SSR, shadows, night lights, draw distance, surfaces, clouds, rain…) plus exposure and
  multipliers on the film look and haze (motion blur, shafts, flare, fringing, grain, split toning, haze, heat
  shimmer, saturation, contrast, vignette, sharpening, LUT strength), for all tiers or one tier, with per-field reset.
  Stored in the `gfx` setting (`lib/gfxConfig.ts`, validated in `sanitizeSettings`) so it reaches players with
  `/api/me` like every other setting; merged as built-in tier ← admin `all` ← admin per-tier ← the player's own pin.
  The player's own quality pick (Auto/Ultra/High/Medium/Low) still chooses the tier and "auto" still adapts: the
  adaptive controller strips effects from the admin's profile. Applied when the 3D city starts; to preview, save and
  open the city in another tab or on a phone.

Every layer feeds the others: hero bonuses change battle maths, build times, income and FPS stats;
mood scales XP; loot funds research; territory funds the army.

- **Real places** — restaurants, cafés, shops, pharmacies, gyms and parks (and their own kinds: tobacco & hookah 🚬,
  beauty & hair, home & hardware, cars & repairs, gifts/toys/flowers, pets & vets, clinics & opticians — `catOfTags`;
  re-run `npm run city:pack` / `city:pack:prod` to apply) come from OpenStreetMap, with their real
  names. Jobs happen *at* them: a 🍔 burger delivery starts at a real burger joint and ends at another real place, a ☕
  check-in is at a real café, and food spawns sit on real restaurants instead of random street corners.
- **Anywhere in the world** — the store card works wherever the store is (`lib/region.ts` tells the country from
  its coordinates, coarse borders, Iran's traced against Iraq and Afghanistan): Iran's own sources (Snappfood, Torob,
  Divar, Takhfifan, Balad) are asked only for places in Iran (`server/localData.ts` `inIran`); everywhere the open
  map's own tags (website, phone, hours, Instagram, address) carry the card, and the searches for a missing menu or
  number are in the local language («menü» / «telefon» in Istanbul, «Speisekarte» in Berlin, «منو» / «تلفن» in
  Tehran) with the local map (Balad in Iran, Google Maps elsewhere); "usually here" lists Turkish dishes in Turkey
  and a neutral list elsewhere.
- **Istanbul (and all of Turkey): Yemeksepeti** (`lib/yemeksepeti.ts`, `server/localData.ts`) takes Snappfood's place —
  its restaurants are the map's delivery layer, a map place is matched to its Yemeksepeti page by name and distance, and
  the card shows its rating, open/closed, phone, minimum order and delivery fee (in lira), its customers' reviews, and a
  menu of the dishes those customers actually ordered (each once, newest price, most-ordered first — Yemeksepeti's full
  menu sits behind a bot wall we don't try to pass, so a button opens it there). Getir Yemek publishes nothing we can read:
  food places in Turkey get a «Find on Getir» search instead. Paced like the other sites (`lib/pace.ts`); `YEMEKSEPETI_URL`
  / `YEMEKSEPETI_REVIEWS_URL` in `.env.example`.
- **Each site only where it knows anything** (`lib/region.ts` `SOURCE_COUNTRY`, `sourceAt`, `deliveryAt`): Iran's sites
  (Snappfood, Torob, Divar, Takhfifan, Balad, Cinematicket, Sheypoor, Basalam, Okala, Netbarg, Bilbooard, Irangaah)
  are asked only for points in Iran, Turkey's (Yemeksepeti, Getir) only in Turkey. The map's filter hides layers that
  can't have anything where you are (the delivery group reads «Menus from Yemeksepeti» in Turkey), and product search
  offers only the sites that answer there — in Istanbul that's Yemeksepeti's dishes, priced in lira.
- **One way to answer a friend request or a party invite** (`lib/asks.ts`, `game/Asks.tsx`): it arrives as a card over
  the map or the 3D city with Accept / Decline (Join / Not now). The cards follow what the server still has open
  (`syncAsks`), so answering in the Crew panel or Play together clears the card too, and a new friend shows on the
  map at once. Friends are on the map in every view (List · Map · Game); other players only in the game's.
- **Metro trips, step by step** (`TransitCard.tsx MetroTrip`, `lib/transit/plan.ts timeline/rideStops`): from where
  you are or any station to any station (⇅ swaps them): the total, leave/arrive clock times, a coloured bar of walk and
  rides, then a timeline — walk in, the line and which way, the next trains, every stop it passes (tap to unfold),
  where to change, where to get off, the walk out. Planned by **RAPTOR** (`planTrips`, round-based: round k = at most
  k rides): when a slower trip has fewer changes it's offered too ("Fastest" / "No changes" chips above the plan).
  The summary shows the **fare** (`lib/transit/fares.ts`): Iran pays once at the gate (changes free), Istanbul each
  boarding at the İstanbulkart transfer fare — amounts are estimates in Admin → Game settings → *Metro fares*.
- **Metro & buses** (`lib/transit/*`, `game/TransitCard.tsx`, `server/transit.ts`, `/api/transit`): a map layer in
  Tehran, Istanbul, Mashhad (3 lines), Isfahan (1), Shiraz (2) and Tabriz (1) with every metro, tram and funicular station (always on the map, in the line's colour), the bus
  stops round you and, in Istanbul, the buses live. A station's card lists its lines and the next trains each way; a
  bus stop's card lists every line each way it runs past the stop: where it's going and where it came from, its
  operator, how many stops to the end and roughly how long, the next stops with minutes to each (tap for all of them),
  and when it comes — live from IETT in Istanbul (the nearest bus of that line, minutes estimated from its distance),
  else from the published timetable (next departures, first and last bus), else the map's own interval, else plainly
  "No timetable" (never a made-up number). Timetables come from the city's GTFS feed: download it (Istanbul:
  data.ibb.gov.tr "İETT GTFS", or the Mobility Database mirror mdb-3128 — both refuse Iranian addresses, use a VPN) and
  `npm run transit:times -- istanbul <gtfs.zip>` → `src/data/transit/<city>-times.json` (`lib/transit/gtfs.ts`; read
  from disk by `/api/transit?board=`). OpenStreetMap lists many bus routes' stops in no order; the build chains them in
  travel order (`orderStops`). The **Metro** sheet (⋯ menu, or a station's
  "Metro map" / "Trip to here") shows each line as a strip of stations with its interchanges, plans a trip from where
  you are (walk, ride, change, walk — RAPTOR rounds, waits of half a headway, 4 min to change), and has
  a short guide (cards, women's carriages in Tehran, Marmaray…). Lines and stops come from OpenStreetMap's route
  relations: `npm run transit:build -- tehran <iran.osm.pbf>` (same for `mashhad`, `isfahan`, `shiraz`, `tabriz`, and
  `kish` — buses only; routes mapped without stop roles count members tagged as bus stops, `isBusStopMember`) /
  `-- istanbul <turkey.osm.pbf>` (Geofabrik extracts)
  writes `src/data/transit/*.json`; times are each line's `interval` / `opening_hours` in OSM, else the city's usual,
  and labelled as estimates. In the 3D city, Istanbul's nearest real buses drive where the real ones are
  (`drive/liveBuses.ts`, red IETT buses with their line number, ≤10, ≤4 on lite). `IETT_URL` in `.env.example`
  (IBB answers from Turkey only: a relay there). Without one, the player's own phone asks IETT (`game/iettClient.ts`:
  ASMX's plain GET first, then SOAP) — a phone in Istanbul is in Turkey — for the map, the stop cards and the 3D
  buses; if IBB doesn't let browsers read its answers (CORS), it backs off and the cards keep "about every N min".
- **Separators in Persian** (`lib/i18n dot()`): the bits of a line are joined with « • » in Persian, « · » elsewhere — a
  middle dot beside a Persian number reads as a zero («۳۵ · متر» looks like «۳۵۰ متر»). Persian translations never use
  «·» (tests/separator.test.ts); code joins call `dot()`.
- **Türkçe** (`lib/i18n/tr/*`, the same split as `fa/`): a third language everywhere, checked by `npm run i18n:check`
  like Persian (`--missing tr` lists what a new string still needs). A browser in Turkey that lists Turkish gets it;
  a saved choice always wins. Numbers the Turkish way (12.345,5; idle numbers in «milyon», «milyar»), fonts with
  Turkish letters (latin-ext), flags beside each language and an Istanbul emblem (`components/art/Symbols.tsx`).
  People in Turkey speak Turkish in the 3D city whatever the game's language (`lib/street/barksTr.ts`: the same lines,
  Tehran's local ones swapped for Istanbul's — simit, Kadıköy, döner) through the phone's tr-TR voice until recorded
  clips exist (no permissively licensed Turkish Piper voice: `npm run assets:voices -- --import=<dir> --lang=tr`).
- **Istanbul looks like Istanbul**: mosques in Turkey are Ottoman — grey lead hemispheres and tall pencil minarets of
  pale stone with long lead cones (`tileMesh.ts`, by the tile's country) — not Tehran's tiled onion domes.
- **Cinemas in Turkey and trailers** (`lib/cinemaTr.ts`): Istanbul's cinemas are the open map's (built with the transit
  data, `src/data/transit/istanbul-cinemas.json`; elsewhere in Turkey Overpass), each with a link to its own page for
  sessions. A film with a trailer on Cinematicket gets ▶ Trailer on the cinema card (with sound), and the 3D billboard
  nearest you (≤70 m) plays it muted where the sessions are, poster beside it (Aparat's MP4s allow it as a texture; ≤15
  frames a second; not on the lite tier).
- **Stores that show themselves off** (`drive/storefronts.ts`, rules `lib/storeReveal.ts`): every dressed front's
  window shows **what's inside** — the store's own photo (once its card is read) cropped to the window, else an
  interior drawn for its trade (bread on racks, cakes in a lit counter, fruit bins, packs on shelves, medicine with
  the green cross, a clothes rail and a mannequin, phones, a café counter, restaurant tables; banks and offices a
  counter with screens) — one window atlas, a slot each, a reflection and the frame on top, lit brighter by day so
  the goods read. After dark each open store **spills its light** on the pavement (a soft additive pool in its trade's
  glow). The first time you come within 16 m of an open store its **sign ignites** like neon switching on — a few
  stutters, a surge (stronger by day), settling in 1.8 s — and its window lights with it (not with reduced motion).
  A store with a discount (its Takhfifan deal or its menu's biggest cut) hangs a **turning gold medal** «٪۳۰ تخفیف»
  on its sign's corner (the nearest three; one on lite).
- **A shopkeeper in every open shop** (`drive/shopkeepers.ts`, `storefronts.openNear`): one of the street's people
  stands in the doorway facing the street, idling — closed shops, mosques, schools and hospitals have none (≤10 within
  60 m, ≤4 on lite); their calls (already spoken from the door) are that person's voice.
- **Places that aren't shops** (`lib/storeKinds.ts` `civicKind`, card `drive/CivicCard.tsx`): mosques, churches,
  schools, universities, hospitals, clinics, police and fire stations, banks, post offices, libraries, government
  offices and cemeteries — by the map's class, else the name (Persian, English, Turkish) — get no shopkeeper, no wares
  on the sign and no 🚪 Enter. Tapped (3D city, Places list, or a bank/library on the 2D map) they open a place card:
  what it is, the emergency number for police/fire/hospitals (Iran 110/125/115, else 112), the map's opening hours,
  phones and address (`/api/local` with `cat=civic` skips every store lookup), and for a mosque **today's prayer
  times** worked out on the device (`lib/prayerTimes.ts`: University of Tehran Institute of Geophysics angles in
  Iran — dawn 17.7°, maghrib 4.5°, Ja'fari midnight; Muslim World League elsewhere), the next one also on the chip.
- **Shopkeepers that talk and react** (`drive/shopkeepers.ts`, lines `lib/street/shopTalk.ts`): walk past an open
  store's door on foot and its keeper says the store's own name aloud (and its best dish once the menu's been read:
  "Welcome to Nayeb! Try our koobideh today."). They don't run at every bang: each keeper's fear follows how
  threatening it is where they stand (`lib/street/threat.ts` — a car bearing down on them, a gun drawn close by, shots,
  a blast, the wanted level; a crash down the road or a car driving past barely counts; braver than passers-by). Past
  0.7 they shout ("Don't shoot!"), run inside and the shutter comes down (`storefronts.panic`); below 0.3 again (and
  a few seconds in) they come back out to the door and the shutter lifts (`storefronts.reopen`). Now and then a passer-by by a store
  remarks on it ("The koobideh at Nayeb is so good — 250,000 toman") — `storeGossip` in `lib/street/npcTalk.ts`.
- **Store signs that read from across the street** (`drive/storefronts.ts drawSign`, packing `lib/signPack.ts`): a lit
  box sign — dark metal frame, the trade's (or brand's) colour with a glossy top, the logo in a white badge, the name
  outlined, a second line (banner, else what it is ★ rating), open/closed tag, deal sticker; sharper (768×160) on high
  and ultra. Shops on one wall lay their boards side by side over their own doors (sliding apart, then shrinking to
  1.8 m) and only then use a second band — neighbours no longer stack into a tower or lose their board.
- **Talk to anyone on foot** (`drive/TalkPanel.tsx`; rules `lib/street/npcTalk.ts`): beside a passer-by, 💬 Talk (Y)
  opens a conversation — say hello, ask the way to a real café, restaurant, pharmacy or supermarket nearby (they point:
  "on your left, about 80 m"), ask what's good around here, chat, give money, insult them or ask them to follow you.
  Each person has a mood (friendly, busy, grumpy) and a persona of their own (`personaOf`: young / middle-aged / old,
  calm or hot-tempered, brave or not) that change how they answer; what's going on counts too: a gun in your hand
  (most run, the brave ask you to put it away), shots or a crash a moment ago, the time of day ("Good evening!",
  "It's late — what do you want?"), having talked before ("You again!"). A hot temper answers an insult back;
  insulting a grumpy one twice — anyone three times — brings a complaint to the police (a wanted star). They answer out loud and in a subtitle that runs with the voice (word by
  word from the moment it starts — `lib/street/subtitle.ts`, `voices.talk` onSpeak), and walk off when you leave.
  One voice at a time (`lib/street/talkVoice.ts` TalkChannel): the on-device voice, else a recorded line only if it has
  exactly those words, else the phone's own speech, else the subtitle alone; a new line stops the last, and passers-by
  don't talk over an answer. The first tap on the panel wakes the audio and the phone's speech (iOS only allows them
  inside a tap), so answers that arrive a moment later are heard.
  Ask about **this store** and they name its real dish and price. Someone **following you** keeps the panel open and
  takes orders: wait here, come on, **stay close** (right behind you at a run), **keep back** (~7 m behind),
  **wait at the shop** (walks to the nearest open store's door and waits), **wait by my car**, **keep watch** (waits
  and shouts «پلیس!» when a patrol car comes within ~55 m of them or you), go home (`npcTalk.ts` `Pace`,
  `Crowd.setPace` / `goTo`). The 💬 button holds on to whoever it offered a little longer (no flicker
  as they pass, 4.5 m), and standing still beside someone makes them stop and look at you; people step aside for each
  other and for you instead of walking through (`Crowd.separate`).
- **Walk into a store — in 3D** (room `drive/interior3d.ts`, layout `lib/interior.ts`, HUD `drive/ShopScreen.tsx`,
  lines `lib/street/shopTalk.ts`): on foot, **walk at an open shop's door and you're in** — no button (`lib/walkIn.ts`:
  close, moving, heading at the door; after you come out it re-arms once you step 7 m away; B still works on a
  keyboard) — standing in its room, laid
  out for its trade — a chelow-kababi's tables, blue-tiled dado, food counter and lit menu board; a bakery's bread racks
  and glowing sangak tanoor; a supermarket's aisles and drinks fridges; a chemist's wall of boxes behind the counter; a
  phone shop's lit panels; a boutique's rails and mirror. The store's **real menu or catalogue** (Snappfood, Torob, or
  a player's own products) stands on the shelves, one thing per spot with a price tag (drinks in the fridge, discounts
  on yellow tags), the rest stocked with plain goods; a big catalogue gets a bigger shop. The keeper (one of the
  street's people models) stands behind the counter and turns to you. Drag to look round, tap the floor or WASD to
  walk, tap a thing to see it (photo, price, **＋ Add**), tap the keeper to ask what's good, 📋 Menu for the whole
  list (a tap there walks you to it on its shelf), walk out of the door to leave. While you're inside only the room
  is drawn (the city stands still: cooler phone). A real store's order is finished on its site (Snappfood); a
  **player's shop** — now standing in the 3D city too, enterable like any store — sells its coin products right at
  the counter (**Pay 🪙**, held until pickup with a code), its toman ones by 📞 Call / 💳 Pay the seller. No WebGL:
  the same screen as a list.
  **Shopping inside** (`lib/shopPlay.ts` pure, tests/shopPlay.test.ts): a touch stick (pushed all the way runs; Shift on
  a keyboard), walking eases in and out; aisle signs named after the menu sections; a price card floats over the
  thing you aim at, tap / E holds it up spinning, **Take** puts it in the basket on your arm (its shelf spot empties);
  stand at the counter and the keeper rings it up. Walk to the door with things unpaid and the keeper calls you back
  once («Put it all back» empties the basket); walk out anyway and, with the game layer on (`cityGames`), the alarm
  goes and it's a `shoplift` crime (a wanted star) — without it the keeper just takes them back. Other shoppers
  browse the shelves (fewer on the lite city); security gates, baskets, a clock, a card reader and a sale poster.
- **Every product as a real 3D thing — made from its photo** (`lib/product3d/{kinds,pipeline,classifyPrompt}.ts` pure,
  `drive/product3d.ts`, `server/product3d.ts`, runner `scripts/product3d/`, workflow `.github/workflows/product3d.yml`,
  Admin → 🥤 Product models). Each listed thing on a shelf is built at its **real size** from one of ~60 kinds — a can,
  a PET bottle sized by its litres, doogh, a carton, an estekan of tea on its saucer with a sugar cube, a coffee cup,
  a clear shake cup with a straw, a plate with the dish's own photo on it, a pizza on its board sized by its
  centimetres, a stone dizi pot, a sohan tin, a cake slice, a pastry box, sangak, a rice sack, a jar of saffron, a
  pile of fruit, a pot plant (its photo cut out), a phone… — with **its own photo** mapped on (laid on the food,
  projected on the front cropped to the product, or a cut-out standee; Snappfood's CDN allows it). Shelf labels show
  the name, the price, and on a discount a red ٪ badge and the old price struck through. The kind comes from rules
  (Persian/English/Turkish words; the head noun wins: «ساندویچ … با پنیر پیتزا» is a sandwich; the container wins: «نوشابه
  قوطی» is a can; fresh-produce words only count at a greengrocer; 98 % of the 3,456 cached items are placed
  confidently) and, for the rest, a small LLM on the runner.
  **The pipeline** (a public repo's free GitHub runners, no GPU, nothing committed): every Snappfood menu the game reads
  feeds the queue (one row per distinct photo, shared by every store that sells it — 20k products locally); every 6 h
  (or *Start runner* in the admin) the workflow sweeps the cached menus, asks **Qwen3.5-4B** (llama.cpp, pinned +
  SHA-256-checked, 25 products a request under a JSON schema whose kinds are the list itself) for unsure kinds and an
  English name, then 4 parallel shards each **claim** jobs (leased 30 min, `FOR UPDATE SKIP LOCKED`), fetch the photo
  (direct, else through the server and the Iran relay; no photo → Torob's product shots or Wikimedia Commons by the
  English name), cut the background (rembg), reconstruct with **TripoSR** (MIT, weights pinned + checked; ~1–3 min a
  product), drop floating specks, simplify to ≤6k triangles and meshopt-compress (≤400 KB), and report back. The
  server checks and **scores** each model (proportions against the kind, cut-out, pieces, colour, size): ≥0.72 goes
  live in the game, 0.45–0.72 waits for review, lower keeps the template. Failures back off (10 min ×4, ≤1 day, 4
  tries; "no object in the photo" goes straight to the template); a new `PIPE_V` redoes every model; a run that made
  progress starts the next while work is left. Plates, pizzas, bowls and bread stay templates by default (TripoSR is
  poor at top-down food photos); the admin can switch any product either way, change its kind or picture, approve,
  reject, make it again or upload their own .glb (locked: the pipeline never touches it again). Setup: README →
  Deploy → "Product models".
- **Your store in 3D — the owner's own scan** (My shop → 🧊 *Your store in 3D*; `game/ScanCard.tsx`, optimiser
  `game/scan.ts`, checks `lib/glbCheck.ts`, `/api/shops/scan`, file `/shop-scan/<id>?v=`): the owner scans the real
  store with a free phone app (Polycam, Scaniverse, RealityScan — LiDAR iPhones/iPads give the best rooms), exports
  .glb and picks it. It's made game-ready **in the browser** (the Workers server can't run mesh tools): welded,
  simplified to ≤300k triangles (meshoptimizer), textures ≤2048 px re-encoded to WebP (JPEG on Safari), meshopt
  compressed — a 40–80 MB scan becomes 3–8 MB; the server only checks it (glTF 2, ≤12 MB, ≤600k triangles, ≤16
  textures, only extensions the game's loader draws) and keeps one per shop (`ShopScan`, cached forever per version).
  Players walking in then stand in the real store (the generated room shows until it loads); ↻ Turn it so its street
  side faces the door, replace or take it down. Inside a scan you walk on its **own floor** (`lib/scanFloor.ts`: the
  scan's points between knee and head height block a 25 cm cell — shelves, counters, walls — and you slide along
  them), start at the clear spot nearest the street, and the **keeper** stands at the clear spot deepest inside,
  facing the door.
- **On-device voices — Persian, English, Turkish** (`drive/tts/`, rules `lib/tts/neural.ts`, voices
  `lib/tts/sherpa.ts`): what the shopkeeper and passers-by say that isn't a recorded line is spoken by sherpa-onnx
  (WebAssembly) in a Web Worker, in the player's language (`voiceLangOf`: the game's language, Turkish in Turkey).
  Persian has every voice the khabar news site offers, the same pinned builds: Ganji, Amir, Reza (and bilingual
  Reza), Gyro, Ganji Adabi, Musa for men; Khadije (Matcha — the clearest Persian of all in khabar's Whisper test) and
  Haaniye for women. English (Ryan, Danny, Alan; Amy, Kathleen, Lessac) and Turkish (Fahrettin, Fettah, DFKI — no
  woman's voice yet: Turkish women use the phone's) are the smallest int8 Piper builds, 36 MB each. Defaults: Persian
  men and police Ganji, women Khadije; English Ryan / Amy; Turkish Fahrettin. **Only the player's own language is
  downloaded, on the 3D city's loading screen** (`warmLanguage`, the «🗣️ Downloading the Persian voice · 40%» line
  under the game files' one — `drive/VoiceLine.tsx`): the men's voice first (and loaded), then the women's, then the
  police's if it's another; phones too, unless saving data, on 2G, or weak (< 4 GB, < 4 cores, the lite mode).
  Chrome calls Iran's high-latency links "3g" even at a megabyte a second, so 3G doesn't hold voices back.
  **Settings → Natural voices**: Auto / On / Off, then «Voices in Persian»: a picker each for 👨 men, 👩 women and
  👮 police (any of that language's voices, or none — the phone's own), each with its size, its speed on a phone and
  a ✓ once it's here, and ▶ to hear it (`previewVoice`); «More voices» downloads extra ones the street's people share
  out, each person keeping theirs (`familyFor`). Picks are saved per language (`sq_voice_picks`, `sq_voice_extras`).
  Files come from Hugging Face, else hf-mirror.com where it's blocked (or `NEXT_PUBLIC_TTS_BASE` first), in 8 MB
  parts that resume after a dropped connection, each checked against its SHA-256, kept in Cache Storage; the 12 MB
  runtime is shared by every voice. Never on the render thread, never blocking a line: until the voice is on the
  device the phone's own voice speaks; held back (data saver, 2G), the talk panel offers it in one tap
  («🔊 Hear them speak»). Once a voice is on the device a conversation's answer is waited for (up to 15 s: the model's first load on a phone
  is slow) instead of dropped, it's never crowded out of the mix by traffic, and a new answer cuts the last one off. Without a neural voice the game uses the phone's voice, and where the phone has no Persian voice either
  (most), the speaker says one recorded
  greeting in their own voice per conversation (`talkClip`, `lib/street/voiceLang.ts`) while the bubble carries the
  words. The recorded lines are fetched as bytes when the city opens and decoded on first use, so a city opened
  before the first tap (no audio yet) still gets its voices.
- **Public data API for other apps** (`/api/v1`, `server/apiV1.ts`, `lib/apiV1.ts`; docs at `/developers`, OpenAPI at
  `/api/v1/openapi.json`): stores, a store's menu, deals, cinemas and sessions, Divar ads, product search, bus stops and
  arrivals, Istanbul's live buses and each city's metro — read-only, answered from our cache (a source's normal paced
  free fetch may fill a gap; never a paid lookup), each answer credits its sources and their licences, one-country
  sources only in their country, never sellers or phone numbers. Keys are made and revoked on `/developers` (only their
  SHA-256 is stored; 5 each, 60 requests a minute, admins can raise it); CORS for GET.
- **Everything outside is cached**: every store site, cinema, IETT and the other maps go through `ExtCache` with a TTL
  (one answer for everyone), and OSRM routes are remembered 10 minutes per ~10 m start/end.
- **Bridges in the 3D city** (`tileMesh.ts` drawBridges; `vectorTile.ts` bridgeSpan): every bridge road (`brunnel=bridge`)
  gets low concrete parapets, its deck's edge and a pier every 40 m (none on lite); a long one (≥ 450 m on its tile —
  the Bosphorus bridges, Tehran's long overpasses) becomes a suspension span: two towers of two legs with cross beams
  at about a fifth in from each end, main cables sagging between them down to anchors, hangers to the deck. The road
  surface stays where it was, so driving is unchanged; a twin carriageway shares one structure. Tiles are version 3
  (`TILE_V`): stored tiles refresh in the background.
- **/dev/lag: the lag test** (`app/dev/lag/LagPanel.tsx`, `lib/perf/frameStats.ts`, `components/perf/benchRunner.ts`):
  every game mode scripted the same way each time — 2D map pan & zoom, the 3D city standing still, driving (with
  nitro), on foot walking/running, shooting, hero Sky Rings, skydive, every camera — measured frame by frame: fps,
  1% low, p50/p95/p99 frame time, stutters (frames over 2× the display's), freezes (> 100 ms), long tasks, the
  renderer's tier, draw calls and triangles, JS heap. Each run gets a verdict against its budget (map 55 fps / p99
  34 ms; 3D 45 fps / p99 50 ms; laggy under 30 fps, a 1% low under 15 or a freeze every 10 s; a 3D run over its tier's
  draw budget — `GFX_BUDGETS`, low 240 calls / 0.5M triangles up to ultra 420 / 2.5M — is never "smooth") and the reasons; earlier
  runs on the device stay for before/after. Run it on the phone you care about. From the terminal:
  `npm run test:lag` (installed Chrome against :3000, CPU slowed 4× like a mid-range phone; `--only drive,foot`,
  `--cpu 1`, `--phone`, `--headed` for real GPU numbers — headless WebGL is software) — exits 1 when a mode is laggy.
  Any page can be measured by hand: `/play?bench=<mode>` (or `/play?drive=1&bench=<mode>`).
- **/dev/sounds: every sound in the game** (`app/dev/sounds/SoundsPanel.tsx`, `/api/dev/sounds`): the street (crashes,
  horns, sirens, doors…), the fight (reload, hit, kill, hurt, empty click, bomb beep, throw, flashbang), each gun's shot
  and the 25 interface sounds — each a slot in `lib/soundSlots.ts` that plays its recordings, or the game's synth while
  it has none (guns and the interface can now be recorded too). ▶ In game plays it exactly as players hear it; ⤒ add
  takes, 🎙 record one, ✎ edit (trim, gain, fades, normalise; saved as a WAV source), 🗑 drop one, then ⚙ Build (runs
  `npm run assets:sounds`; a slot whose sources aren't on this machine keeps what ships). Voices and radio are linked.
- **/dev/voices: every line, any voice** (`app/dev/voices/VoiceMaker.tsx`, `lib/voiceTools.ts`; the dev tools share one
  look and a top bar, `app/dev/{layout.tsx,dev.css}`): all the game's lines in Persian, English and Turkish, searchable
  and filterable (missing / made, by voice), with checkboxes to generate a selection, keyboard keys (↑↓ g r p c) and a
  raw-vs-shipped compare with both waveforms. Per voice — or per line, overriding its voice — choose how it's made: Piper
  in the browser, the game's speech server, a **Hugging Face** model (`HF_TOKEN` in .env; a list of TTS models with their
  licences — non-commercial ones are marked "try only" and never ship — or any model id), any other TTS with an HTTP GET (`{text}`, `{lang}`, `{voice}` in its
  address: a local Coqui, an OpenAI-compatible server…), or by hand — then generate, ▶ Try a voice before choosing,
  🎙 record a line with the microphone (silence trimmed), ⤒ upload any audio for one line or many at once (named like
  `greet-3-f.mp3`). Everything is saved as the 16-bit mono WAV `npm run assets:voices` reads.
  Turkish is spoken by Piper too: Fahrettin (men) and Fettah (police) — CC0, trained on NabuCasa's dataset, kept on
  sherpa-onnx's mirror since Piper's list dropped them — and İlkiz (women, MIT by its author), run by the page's own
  Piper runner (`piperRun.ts`; piper-tts-web only knows its own list). The speech server (`/api/tts`, Azure or OpenAI)
  now speaks Turkish and English as well (`&l=tr`), so Turkish players hear neural voices in the game, not the phone's.
- **Players in a match find each other**: teammates (and friends in the open city) beyond the minimap's edge sit on
  its rim, pointing the way.
- **Soldiers drawn like the rest of the city, and cheaper** (`arena/avatar.ts`): in the cartoon look they use the
  city's banded toon light instead of the model's own PBR materials; each soldier has a fixed sphere round the body,
  so ones behind the camera are neither skinned nor drawn (culling used to be off), and only soldiers within 45 m
  cast shadows. Shared by remote players, police and your own third-person soldier.
- **One loading scene everywhere** (`components/LoadingScene.tsx`, `app/loading.css`): the app starting, the 3D
  code downloading and the city being drawn all show dusk over Tehran — the Alborz, Milad and Azadi towers — whose
  windows light up as it loads, a car on a scrolling road, the title with a light sweeping across, the bar, the
  stage and a tip; when the city is ready the scene lifts away like a curtain. All SVG + CSS, still under
  reduced motion.
- **Back to my real location** (playing from home): a button in the map's column jumps you to your real GPS fix;
  the server lets such a reset pass its travel speed cap once in 10 minutes, and only within 150 km of where the
  request's IP says it's from when it says (`/api/loc` `real`; e2e `realReset.spec.ts`).
- **List · Map · Game** — three ways to use it, switched from the bottom bar and remembered on the device
  (`lib/appView.ts`): **List** is the app as a website — a full page (no map behind it) with sections *Stores ·
  Products & prices · Trips · Hotels & stays* (`lib/listTabs.ts`, `/play?view=list&tab=hotels`); the same screens the
  map opens as sheets, drawn as pages (`components/game/pageMode.tsx`, `components/list/ListView.tsx`,
  `app/list.css`): on a wide screen the filters sit open in a sidebar beside a grid of cards and the header carries
  List · Map · Game; on a phone the filters are one button away. Above the results an **at-a-glance strip**
  (`components/list/Insights.tsx`, pure numbers `lib/insights.ts`) draws what the list holds: for stores, how many,
  a ring of how many are open now, deals, the average rating and one bar of what kinds of store they are (tap a kind
  to filter); for products, the cheapest and the typical price, how many are discounted and a price histogram (tap a
  bar to cap the price there). Glass header with a sliding tab marker, a search box like a search engine's, cards
  that lift and come in one after another, photo-first product cards; all CSS/SVG, still under "reduce motion";
  **Map** is the stores and places on the map without the game (no money, jobs, players, wallet, quests or
  3D button; the filter has no "The game" group); **Game** is everything, with a Map tab first in its bar to step out
  (the wallet lives on its chip up top). On the map, stores that would sit on each other become one bubble with a
  count at every zoom but the closest (tap: zoom in) — never dots.
- **Moving along the streets** (`lib/homeWalk.ts`, `server/footRoute.ts`, `/api/route?mode=foot`) — playing from home,
  a tap sends your marker there down the streets and round the blocks, never through buildings: a walking route from
  OpenStreetMap's public OSRM (routing.openstreetmap.de, worldwide, no key, paced to one request a second and
  remembered ten minutes; `OSRM_FOOT_URL` / `OSRM_CAR_URL` for your own server). The marker waits a moment for it
  ("finding the way along the streets…") and only goes straight if no route comes in 6 s. Driving navigation uses
  OSRM's car profile everywhere. Exploring another city shows that city's own layers and data (its
  delivery site, its cinemas, its transit), whatever country you're really in.
- **3D city & play from home** — tap 🚗 DRIVE to drive a cartoon car through your real streets in 3D (real building
  footprints and heights, roads, parks, water and store signs, storybook toon style with day/night). A loading screen
  (`src/components/drive/DriveBoot.tsx`, rules `src/lib/bootGate.ts`) covers the city — progress, what it's doing, a tip —
  until every tile within 150 m is drawn and your car stands on a street; the controls stay off until then. After 9 s
  a **Play now** button lets you start anyway, after 30 s it starts by itself, and **Back to the map** works throughout. Playing from home, you
  arrive where you really are (one GPS fix, up to 8 s); without one, where the server last saw you, your IP's city, or a
  spot you tap.
  A mission giver's marker opens its briefing when you drive into it, never because you arrived on top of it. From home or in
  test mode the car *is* your commander: where you drive is where you are, missions are beacons of light, loot is collected by
  driving through it — the only things drawn as game markers. Stores look like stores: their own signs (a board on the
  wall, or a lit sign on a pole at the kerb for the game's businesses — `markers.ts`, `lib/storefront.ts`), small
  square blips on the minimap, and as you slow down or walk past one its card slides in under the street name
  (name, trade, distance; tap it for the store's card) (money and beacons whose map spot is inside a building move to the nearest street, so they're never
  hidden by walls or out of the car's reach). Walking with GPS, the car follows you. Cells without map data yet are drawn
  as a fantasy village. In the realistic style every building wears a material — the map's `building:material` (or the
  colour OpenMapTiles gives that material), else a guess for its kind and region: Tehran's travertine stone and brick
  blocks, plaster, concrete panels, metal-clad sheds — with its paint colour from the map when it has one. Blocks of flats
  get balconies on their street side and shop windows on the ground floor, flat roofs get a parapet and (in the Middle
  East) evaporative coolers and water tanks, pitched roofs are gabled, hipped (with a real ridge) or skillion, and places
  of worship in the region are mosques with a tiled onion dome and two minarets. Balconies and rooftop kit are drawn only
  within 320 m and never on lite phones (`src/components/drive/tileMesh.ts`, `world3d.ts`).
- **3D sound** — everything that happens somewhere in the 3D city is heard from there: a shot, a blast, a crash, a
  horn, a siren, a voice. One set of rules (`src/lib/audio/spatial.ts`, pure) decides what reaches the player's ears:
  full volume inside a reference distance, then −6 dB each time the distance doubles, fading to exact silence at the
  sound's own range (a gunshot carries 420 m, a voice 48 m — nothing pops in or out); the air dulls far sounds; sound
  takes its time (a blast 340 m off is seen a second before it's heard); a far sound is mostly its echo; a siren's pitch
  bends as the patrol car closes in or pulls away; and when too many sounds play at once the near, loud ones keep their
  voices. Distance is measured from the player and direction from the camera. **Settings → Sound → Sound output**:
  *Headphones (3D)* (binaural HRTF — also behind and above you; what "Auto" picks except on weak phones), *Speakers*
  (stereo), or *5.1* when the audio device has six channels (front pair, subwoofer, and a rear pair for what's behind
  you). A browser can't encode Dolby itself — over HDMI the 5.1 mix reaches the receiver as multichannel PCM, and on
  headphones the 3D mode is the same idea as Dolby's headphone rendering (`src/components/game/spatial.ts`).
  **Settings → Sound** (on the map, and in the 3D city's menu → Settings) also has a mixer: one slider for everything and one each for *effects & menus*, *cars & sirens*,
  *guns & explosions*, *voices*, *city ambience* and the *car radio* (music keeps its own) — heard as you drag, saved on the device
  (`sq_mix`; which sound answers to which slider: `src/lib/audio/mix.ts`).
- **The following camera never looks at a wall** (`lib/cameraClear.ts`): the chase and far cameras check the whole
  line from the car's roof to where they want to be; a building in the way lifts the camera to look over the roofs
  (+6 / 12 / 20 m), and only a tower too tall for that pulls it in to the last clear point (never closer than 3 m).
- **The film look** (High and Ultra, realistic style) — camera motion blur: each pixel is traced back to where it was
  a frame ago from its depth and the two cameras, and smeared along the way; whatever is nearer than the player's car
  stays sharp (the car never smears), a change of camera never blurs, and behind the wheel there's a third of it.
  The sun's shafts pour through the gaps in the skyline (the open sky near the sun, smeared outwards at ¼ size), with a
  soft lens flare that fades as a building hides the sun — none at night or under a closed sky. The corners fringe a
  little (more at speed), fine grain (more at night), and split toning: shadows lean teal, highlights warm
  (`src/lib/filmLook.ts` — pure — sets all of it per frame from speed, camera, time of day and weather;
  `graphics/post.ts` draws it). **3D LUT:** set `NEXT_PUBLIC_DRIVE_LUT` to the URL of a `.cube` file (any size up to
  64³, e.g. `/luts/night.cube` in `public/`) and the finished picture goes through it (`src/lib/lut.ts`).
- **Reflections** — in the rain the street mirrors what's on it: the lit windows, the tail lamps ahead, the car
  itself; car paint and glass show the street too. Screen-space reflections (Ultra: traced at full size, High: at half
  size): surfaces say how mirror-like they are (wet asphalt a sheen, puddles — from the same noise that places them —
  nearly a mirror, lacquer, glass), a ray is marched along the reflection through the depth buffer, and what it hits
  is laid over the surface, stronger at a glancing angle. Window glass and glass towers mirror the street and the
  buildings across it the same way. The rays' dither is fixed per pixel (no frame-to-frame jitter, so reflections'
  edges don't crawl). Where the ray finds nothing on screen, and on Medium and Low, the surface reflects the sky's
  environment map as before. Stripped by the adaptive controller with AO.
- **Night lighting** (realistic style) — at night the city is lit by real lights, from one fixed pool handed to the
  most useful candidates around the player (`src/lib/lightBudget.ts`, pure: nearest first, ahead of behind, a lit one
  keeps its light so nothing flickers between two equals): street lamps that pour a cone of light down onto the
  pavement and road under them (spot lights aimed down, so the walls above a lamp and the sky stay dark), a dipped beam
  down the lane ahead of every moving car, a red glow behind every braking one. Lights fade in and out, never pop.
  Within the real lights' reach the painted glow under each lamp gives way to them (both would light the ground twice),
  and further off it fades into the fog. Ultra spends 8, High 4, Medium and Low none (the glow textures and light pools as before); the adaptive
  controller halves the pool, then drops it, before it touches a shadow. Ultra's own headlights also cast shadows
  (a lamp post throws its across the road). Shop signs run past white at night, so under the HDR pipeline they bloom
  like neon, as the lit windows and lamp heads do. The pool is built whole at dusk and its lights never leave the
  scene, so many spot lights and so many points (`poolKinds`) — three.js recompiles every material when the number
  of lights of a type changes, which would stall the frame (`src/components/drive/nightLights.ts`).
- **Atmosphere** (High and Ultra) — height fog computed from each pixel's depth: thicker near the ground, clear above
  the rooftops, glowing towards the sun (haze in line with a low sun lights up), thicker in rain and cloud
  (`src/lib/atmosphere.ts`, pure; `graphics/post.ts` draws it). At a hot, clear, dry midday the far tarmac shimmers with
  heat. Under each lit street lamp at night a soft cone of lit air (more of it in rain), dust motes drift brighter in the
  low sun's light, a car that slides or stands on its brakes smokes from both rear tyres (and squeals), and a hard crash
  throws up a cloud of tan dust. Ambient occlusion goes on under the haze, not over it (a far wall's fog isn't
  darkened). Stripped by the adaptive controller together with the film look.
- **City detail** (realistic style, close up; not on lite phones) — every window has a room behind it: the view goes
  on through the glass into a room a bay wide, a storey high and 4 m deep (interior mapping — no geometry), so rooms
  shift with the camera: their own wall paint, a wood or stone floor, the ceiling, a sofa or cupboard along the back
  wall, often curtains drawn to the sides, darker further in; lit at night, the ceiling glows most and furniture
  stands in silhouette (Medium and up). Split air-conditioners hang beside the windows (some blocks bristle with them),
  striped awnings shade two shops in five, satellite dishes turned to the southern sky and the odd TV aerial stand on
  the flat roofs. The asphalt has cast-iron manhole covers, oil dripped in the lanes and pooled where cars wait at a
  junction, black tyre marks swinging round the corners, and trenches patched with fresh tarmac; road paint is worn
  through in patches; kerbstones have a bevelled lip that catches the light (`tileMesh.ts`; soft stains are their own
  `decals` layer, laid over the street without touching how wet it mirrors; `world3d.ts` `INTERIOR`).
- **Car finish** (realistic style) — most cars are metallic: flakes under the lacquer glint as the light moves over
  them and fade to a sheen further off (never to noise); the rest are solid colours. Road dust cakes the sills and
  wheel arches and films the bonnet — each car in traffic its own amount, yours building up as you drive (filthy after
  ~40 km) and washed off by the rain; raindrops bead on the paint. Dents are scraped to bare metal, and a battered car
  is scratched all over. Glass is dark tinted: clear looking straight in (the driver shows), a mirror at a glancing
  angle. Chrome bumpers and grilles are polished mirrors, black trim satin plastic; tyres have a tread (grooves and
  sipes) and a sidewall with a rim lip and raised lettering, and the drawn wheels are five-spoke alloys with the brake
  disc behind (`src/components/drive/carLook.ts`).
- **A calmer HUD and pause menu** — the 3D city's screen UI is flat, dark and quiet (one accent, 11/13/15/20 type,
  1.75 px line icons from `src/lib/iconPaths.ts`, no gradients, glows or emoji; `src/app/hud.css`). Camera / get out /
  menu are one tool rail with active and disabled states and tooltips on a mouse; the bottom prompt is a key glyph plus
  the verb (Enter on a keyboard, a touch glyph on a phone). **Menu** opens a pause menu (`DriveMenu.tsx`): full screen
  on a phone, a column at the start edge on a desktop, with a tab rail — Map, Missions, Garage, Party, Settings
  (Garage is the cars and paint; Settings is steering, graphics, time, weather, names). Arrow keys / D-pad change tab,
  Esc / B go back. Markers share the HUD's icon language: ONE canvas icon atlas (`markerKit.ts`), ground-projected
  pulsing rings and a soft light pillar that fade with distance and thin when you are close (`src/lib/hudMarkers.ts`),
  pickups that bob and turn with a common / rare / epic rim and a burst when taken, and HUD waypoints
  (`waypoints.ts`) — the destination and the nearest jobs show an icon with their distance, or a screen-edge arrow
  when off screen. The lite tier drops the light pillar and the second ring and shows fewer waypoints.
- **Any screen shape** — the 3D city fills whatever screen it gets. Wide screens (landscape phones, 16:9, ultrawide)
  keep the camera's field of view and simply show more to the sides; a phone held upright used to see a 31° slit, so
  there the view opens up to what a 2:3 screen would show (`src/lib/view.ts`). Garage → **Wide view → Full screen**
  goes full screen and, where the browser allows (Android), turns to landscape like a console game; on an iPhone, turn
  the phone. The finished frame is sharpened — lightly at the screen's own resolution, more when dynamic resolution
  draws it smaller — never past a pixel's neighbours, so edges get crisper without halos (High/Ultra).
- **Realistic graphics that scale to the device** — the 3D city picks a quality tier for the device it runs on (GPU
  name, texture limits, float render targets, memory, cores, screen size, lite mode): **Ultra** (big shadow maps,
  screen-space ambient occlusion, clear-coated car paint on all traffic), **High** (an HDR pipeline with 4× MSAA, bloom
  and colour grading, drifting clouds, and the film look below), **Medium** (a light version of that pipeline:
  no MSAA target, FXAA on the finished frame, bloom from a quarter of the picture, grading and vignette — and shadows;
  a phone without float render targets draws straight to the screen instead) or **Low** (the old lite look, straight
  to the screen). Because iOS and Safari call every Apple chip "Apple GPU" (a 2019 iPad and an M4 iPad Pro looked the
  same and both got High), **Auto** also runs a ~0.25 s GPU benchmark once per device and browser build, behind the
  loading screen (`graphics/bench.ts`, rules in `lib/perf/tier.ts`: a blended ALU shader into a 512² target, in growing
  batches; an M1 scores ~1.8 Mpx/ms, SwiftShader 0.09): the score caps the tier the name picked (< 0.3 low, < 0.9 medium,
  < 2.4 high), and with a masked name may lift it one step, never past High. On **Low** the city is built lite as well
  (`lib/perf/features.ts`: fewer walkers, cars, signs and beacons, no street kit or cinema trailers, the phone's voice
  instead of neural voices) and Settings lists those with the effects it turned off. On **Auto** it keeps the frame rate up by lowering the resolution first, then stripping AO, then the
  film look, then bloom and clouds, and only then shadow detail and shadows; if that's still not enough for 20 s, or the GPU context is lost, the next
  visit starts a tier lower (picking Auto again forgets that and re-runs the benchmark; five minutes with nothing taken
  away unlearns one step). It also spots a browser that caps the frame rate (iOS Low
  Power Mode: frames sitting tightly on 33 ms) and stops lowering things that won't help; when fewer pixels don't help
  but it isn't a cap (a busy CPU), it gives the sharpness back and strips effects instead. Phones and tablets (iPads
  too, though iPadOS Safari calls itself a Mac) never draw past 1.5× resolution or 2× MSAA unless Ultra is picked —
  the sharpening pass makes up the difference on a small screen. Real-world geometry is untouched: what changes is how it's
  drawn — façades get relief (recessed windows, sills, mortar), windows reflect the sky, walls weather toward the
  pavement; walls are laid in real-size
  brick, travertine or render; asphalt gets aggregate and cracks, pavements 50 cm slabs, lawns blades and dry spots; trees sway; the sun's shadow box follows
  where the camera looks and snaps to whole texels so it doesn't shimmer. Garage → **Time of day**: Day (default),
  **Real time** (the sun where it really is over your streets now, from the date and GPS — golden hour, blue hour and
  night as they happen), Sunset or Night, with lit windows, light pools under every street lamp, glowing head and tail
  lamps (brake lamps bloom). **Weather**: clear, cloudy (overcast sky and soft light) or rain (streaks around the
  camera, streets that turn wet and glossy over a few seconds with puddles that mirror the sky). The cartoon style
  keeps its flat look (never through the HDR pipeline). All procedural — no texture downloads
  (`src/components/drive/graphics/`, `src/lib/daylight.ts`).
- **Iran's streets in 3D** — the traffic is what you see in Tehran: Prides everywhere, Peugeot 206 / 207 / Pars,
  Samands, Tibas, old Peykans, crossovers, yellow taxis with their roof sign and yellow plate, the blue Zamyad pickup
  (empty or stacked with fruit crates), the Khavar light truck under its tarp, red city buses and white minibuses on
  the main roads and motorbikes — commuters and delivery bikes
  with their box — riding by the kerb and leaning into corners (`src/lib/fleet.ts`: the mix, paints and sizes). Each
  model is built once from its side profile (wheel arches cut in) with its own lamps, grille, bumpers, mirrors and the
  Iranian number plate, and traffic draws every copy of a model instanced — a handful of draw calls for the whole
  street (`src/components/drive/fleet3d.ts`). Cars keep a bumper-to-bumper gap sized to what's ahead, stop at red
  lights and brake for you. Every car that's driving has someone at the wheel (on the left), seen through tinted
  glass with a dark cabin behind it — seats, dashboard, steering wheel — worked out from each model's own windows
  (`crew.ts`; four instanced meshes draw every driver in the city, the cabin rides in the traffic copy of the trim, so
  it costs no draw calls; parked cars are empty). About a third of drivers are women in a headscarf and manteau;
  patrol cars have an officer in uniform at the wheel. Traffic never appears in front of you: a car joins the street
  behind the camera, beyond 170 m or out of sight behind buildings, and the parked cars drawn favour the street you're
  looking down, so a row is there before you reach it. Posts, lights, bins and shop signs mapped on the asphalt stand
  on the pavement — at a junction on the corner, not in the cross street (`tileMesh.ts` `pavement`).
- **Real 3D car models** — the Pars (Peugeot 405), Samand (and the Samand taxi), Shahin, Tondar 90 (Dacia Logan),
  Xantia, the Zamyad pickup and the crossover are real models, built from CC BY 4.0 Sketchfab models
  by `npm run assets:cars` (`scripts/cars.ts`; the sources are big and not in git — put them in `assets/models/`).
  To find more: `npm run assets:find -- "assault rifle"` lists downloadable **CC BY / CC0** Sketchfab models (never
  NonCommercial, and nothing that names another game or calls itself a rip — `src/lib/assetLicense.ts`);
  `npm run assets:get -- <uid> --kind=weapon|character|car|prop|building|fx` downloads one into
  `assets/models/<kind>/` and credits it in `assets/credits.json` (needs your own `SKETCHFAB_TOKEN` in `.env`).
  `npm run assets:arena` (Blender) turns `assets/models/weapon/<key>.glb` into the soldier's and the first-person
  guns (`assets/blender/guns.py`: joined, turned barrel-forward, scaled to the real gun, grip at the hand, colours
  baked into vertex colours so each gun is two draw calls, thinned to 3,500 triangles) and writes each gun's sight
  line and muzzle to `src/lib/arena/gunFit.ts`; a gun without its source falls back to a procedural one. The same
  build also puts a downloaded CC-BY character on the soldier's skeleton as `police.glb` (`assets/blender/police.py`)
  and the main character as `civilian.glb` (`assets/blender/civilian.py`, from `assets/models/character/casual.glb`;
  `ARENA_ONLY=civilian npm run assets:arena` rebuilds it alone).
- **Real street furniture** — where OpenStreetMap maps them (trees, street lamps, bus stops, benches, bins,
  hydrants) and where the city fills them in along the real streets (rows of trees, lamps every 34 m, and a
  municipal dumpster every block or two at the kerb, solid to cars), the 3D city draws real CC BY models for a
  street lamp whose arm and glow reach out over the road, a bus shelter, a bench, a bin and a hydrant. `npm run assets:props` (`scripts/props.ts`) builds them from `assets/models/prop/*.glb`: colours
  and textures baked into vertex colours, each stood on its foot, turned to the street, scaled to its real
  height and simplified (≤ 760 triangles), all in one ~80 KB file (`public/models/props`, manifest
  `src/lib/propModels.ts`, credits on /credits). Every kind stays one instanced draw call per tile; tiles show
  the drawn ones until the file arrives and then swap over. The storybook style keeps its drawn furniture;
  Iran's own (the green kiosk, the blue charity box, the water-cooler fountain, and the street kit below) stays drawn too.
  **Trees** in the realistic city are drawn in code too (`graphics/trees.ts`, shapes in `src/lib/treeShape.ts`, leaves
  and bark painted in `graphics/leaves.ts`): the broad plane tree (*chenar*), a young street tree, a pine and a
  cypress, with real branches and leaf sprays that let the sun through and sway. The trees near you are full models,
  farther ones lighter, the farthest a few flat cards, melting from one to the next; leaves between the camera and
  your car thin out. Trunks along Iranian streets are whitewashed. They follow the **season** of the real date
  (`src/lib/season.ts`): gold in late November, thin in winter, budding at Nowruz, the other way round in the southern
  half of the world, evergreen in the tropics.
- **Real sky and city light** — in the realistic style the sky is worked out, not painted: sunlight scattered by air
  and dust (`src/lib/skyModel.ts`, `skyLight.ts`), so noon, sunset and blue hour get their colours, and the same sky
  lights the streets, fogs the distance and shows in windows and wet roads (`graphics/{realSky,skyDome}.ts`). Around
  you a **light field** (`graphics/cityLight.ts`) knows how much sky each spot sees and where buildings shade it, so
  narrow alleys are darker than squares and shade goes on past the shadow map; at night it carries the street lamps'
  light. The picture adapts to the dark and the bright like an eye (`src/lib/eye.ts`). Every tier has the sky and the
  trees; Low and Medium draw simpler ones.
- **Iran's street kit** — what every Iranian street has and no map records, drawn in code from photos of Tehran
  (`src/components/drive/streetKit3d.ts`) and placed per tile from its seeded random (`streetKit.ts`, the same tile
  always looks the same): the municipality's **galvanised waste container** on castors with its no-parking plate (now
  the only dumpster; rubbish bags lie beside about half of them), the yellow-and-red **Iran Post box**, cream
  **electricity cabinets** and grey **telecom cabinets (کافو)** at the back of the pavement, the odd yellow
  **payphone** hood on a main road and, in Iran, a turquoise-tiled **saqakhaneh (سقاخانه)** on a named side street.
  Two-way main roads (14–20 m wide) get **green-and-yellow median railings** down the middle, with a gap at every
  junction (solid: a U-turn across them is a crash), and one wide main road per tile may get a **pedestrian bridge
  (پل عابر پیاده)** — a canopied truss deck high over the traffic (solid only up where it is) and a stair tower on
  each pavement. At the crossings: **street-name plates** are Tehran's charcoal ones in Iran (Persian over English
  under a white rule, a wrought-iron scroll under the plate), **white arrow signs** stand on the right-hand pavement
  ~30 m before a main road's junction naming the cross street to each side, and motorways get a **green overhead
  sign** ~110 m before a junction (the road itself straight on, the exit with a slanted arrow). All of it is skipped on
  lite phones except a few signs; caps per tile in `KIT_CAPS`. Admin → Objects lists the kit (`STREET_KIT` in
  `src/lib/objectCatalog.ts`). Tests `tests/streetKit.test.ts`.
  `scripts/lib/meshSoup.ts` is the reading / baking / welding / preview code the car and furniture builds share.
  The build bakes each texture into vertex colours, removes everything you can't see from outside (the cabin,
  engine and underside: it draws the car from 60 directions with the glass opaque), levels the car, scales it to the
  real car's length, finds its four wheels, sorts the rest into the parts traffic instances (paint, trim, glass,
  head lamps, tail lamps, wheel) and simplifies them to a near and a far version (~16–23k / ~3–7k triangles,
  120–260 KB each, meshopt-compressed). Files are named by their hash (`public/models/cars/<car>.<hash>.glb`, listed
  in `src/lib/carModels.ts`) and served `immutable`; the service worker keeps them cache-first and drops a car's
  older build. In drive mode they download in the background while traffic shows the drawn models, then swap in
  (`src/components/drive/carModels.ts`) — full detail within 30 m, the far version beyond (and everywhere on lite
  phones). `--report` lists a source's materials and draws each one highlighted, `--preview` draws the result;
  new cars go in the `CARS` list with rules for their material names. Credits are on `/credits`, linked from drive
  mode. Only CC BY models are used: NonCommercial ones (e.g. CC BY-NC-SA) aren't allowed in a game with paid features. People walk the pavements — men in shirts and jackets, women in a manteau and headscarf or
  a chador — turning back at walls or carrying on round the corner (`people.ts`). The men nearest you (14, 6 on lite
  phones, within 60 m) are **real rigged, animated people** — three CC BY Sketchfab models with walk, run, idle and
  fall clips, in a few clothing shades (`src/components/drive/peopleModels.ts`); everyone else is drawn instanced.
  `npm run assets:people` (`scripts/people.ts`) builds them from `assets/models/character/*.glb`: only the street's
  clips kept (fingers and face channels dropped, long clips cut to 4 s), textures 512 px WebP, meshopt-compressed —
  ~200 KB each (`public/models/people/<key>.<hash>.glb`, manifest `src/lib/peopleModels.ts`, credits on /credits);
  the game measures each skinned figure with three.js itself (these rigs' stored rest pose lies flat) to set its
  height, feet and facing. No CC BY animated woman in a hijab or chador exists on Sketchfab yet, so the women stay
  drawn. The pavements also have blue-and-yellow charity boxes every block or two and green newspaper kiosks on the
  main roads.
- **Skydiving** (`lib/skydive.ts`, `drive/skydive3d.ts`) — jump out of the helicopter, or *Skydive from here* (the
  driving menu: 900 m over where you are). Freefall at a skydiver's speed (gas dives, brake spreads out), pull the cord
  yourself (Space or the big button; below 70 m it opens by itself, late), a jolt as the canopy fills, then glide and
  flare (brake just before the ground) for a perfect landing — on a roof too. A dropped jump has a course: six gold rings
  on the way down and a target with a beam of light; the landing is graded (perfect / good / hard / no canopy), scored
  and paid as a street job (`skydive`, 1–5 stars). Coloured smoke from your ankles, wind that roars with your speed, an
  altimeter, the camera over your shoulder looking down.
- **Hero moves** (`lib/hero.ts`, on foot outside matches: 🦸 in the side bar) — hold the hook (T, or 🪝) to fire a line
  up and ahead onto the first wall (or high over an open street) and swing under it, pumping with forward; let go to be
  flung on. Hit a wall in the air and hold forward to run up it and vault onto the roof; jump kicks off; jump while
  falling to glide. Rooftops are floors; heroes don't take fall damage. A zip that something blocks (the building next
  door, a corner) lets go after 0.3 s instead of pinning you; wedged in the air between buildings for 1.4 s, you're
  lifted onto the roof above. Plain feet step up kerbs and stairs (≤ 45 cm, eased), walk down them, stand on roofs and
  footbridges and fall off real edges (`arena/foot.ts` floor). On a slope (a ramp, a sloping street, stairs) the walk
  follows the ground: the body tips into it about the hips so the legs swing in the ground's plane, and the spine takes
  most of it back — leaning into a climb, sitting back a little going down (`lib/walkSlope.ts`, eased, ≤ 20°).
- **Bare hands & knockable furniture** (`lib/street/melee.ts`, `lib/street/props.ts`, `drive/looseProps.ts`): on foot in
  the open city you start empty-handed (fire = right, left, right hook; Q draws a gun, X / 3 puts it away). Other
  players see your fists, not your last gun (weapon byte 255 = bare, in the realtime STATE/SNAP and `/api/drive`), and
  you can punch them too — both out of passive mode, at arm's length (1.7 m), checked by the realtime server with lag
  rewind or by `/api/drive/arena` on the HTTP presence (fists only with empty hands, the punch cooldown enforced).
  Bins, rubbish bags, benches and the galvanised dumpsters are light bodies: a car hands them an impulse by mass and
  speed (and slows by what it gave), they slide, spin, tip over on a hard hit and break past their limit (a bag bursts,
  a bin is crushed); a dumpster rolls but stops a Pride. The street kit joins in: traffic cones keeping a parking spot
  just inside a shop street's kerb and white plastic chairs on its pavement (`streetKit.ts sitOut`) fly at a touch; a
  post box, a telecom cabinet or a payphone is wrenched off its bolts by a real hit and falls. The knocked instance is
  moved inside its tile's InstancedMesh, only within 40 m and at most 16 at once; once knocked it stays a body, so you
  can hit it again where it came to rest.
- **The police helicopter** (`lib/street/heli.ts` rules, `drive/heli3d.ts` look): at 4 wanted stars one flies in from
  ~400 m out and circles 45 m over you; while it's within 70 m it counts as the police seeing you (only cover would hide
  you), and at night a searchlight cone follows you. Below 4 stars it climbs away and is gone. Drawn in code (body,
  tail, skids, spinning rotor discs, a blinking beacon); no rotor sound yet (no recorded sample).
- **After an arrest or a knock-out** (`lib/street/setback.ts`): a moment later you're set down outside the nearest
  police station (arrested) or hospital / clinic (knocked out) within 1.5 km — else where it happened. Admin → Game
  settings → *Street life* can set an arrest fine per wanted star and a hospital bill in coins (both 0 by default: no
  money is taken unless the admin turns it on; never more than the player has; `/api/drive/street {setback}`).
- **Street life — crashes, crime and the police** (outside matches; `src/components/drive/street.ts`, numbers in
  `src/lib/street/{damage,wanted}.ts`) — the open city plays like a crime game (each country's own police: Iran's
  green-band Samands, Turkey's white-and-blue «POLİS 155» saloons with navy uniforms — `lib/street/policeLook.ts`):
  - *Crashes are real*: your car takes damage by how hard it hit (a scrape is free, ~18 at 36 km/h, ~70 at 72 km/h, a
    wreck at 90), dents where it hit (`carDamage.ts` folds the body in; the shared model is copied first), loses pull,
    smokes grey then black, catches fire at zero and explodes ~6 s later — inside it you're thrown out hurt and it's a
    charred shell (take another car off the street with F, or pick one in the garage). The car you hit is shoved off
    its lane and slides to a stop with its hazards flashing, damaged the same way — every street car and patrol car
    shows its dent where it was hit, scuffed to bare metal, and gets more battered all over as it loses health
    (`fleetDamage.ts`: one dent per instanced copy, folded in by the shader with the same shape as your car's;
    `dentCar`/`localHit` in `damage.ts`); bullets leave holes where they went in — a dark hole ringed with bare
    metal on the paint, a star of cracks in the glass — drawn by the same shader on the real curved body (the last four
    per car; on your own car they're decals laid on the model where the ray met it, `carDamage.ts`). A parked car you
    hit or shoot sets off its alarm; traffic behind honks and pulls round the wreck. A health bar shows while your car is hurt.
  - *Pile-ups are physical*: every car is a box with a mass (from its size: a Pride ≈ 1 t, a bus ≈ 11 t) and a spin,
    and a car knocked loose crashes into whatever it slides into — driving cars, parked cars, wrecks, patrol cars and
    yours — passing its momentum on (`lib/street/carPhysics.ts`: separating-axis contact, impulse with restitution,
    friction and spin from where the hit lands). Hit hard enough, that car comes loose too and hits the next one, so a
    crash runs down the line; a bus hardly notices a Pride. Hard hits throw glass and bits of bumper that bounce and
    lie on the road, kick up dust, spark, shake the camera and screech. A parked car knocked off the kerb leaves it
    at once and becomes exactly one loose car, whoever hits it and through whichever of the frame's footprints
    (`traffic.ts` `unpark`/`offKerb`, held by `tests/trafficCars.test.ts`), and a row keeps its cars where they were
    when a crossing street loads later (`parkedRow` rolls the same dice for a spot whether or not it's free).
  - *Explosions* are 3D (`blast3d.ts`, plan in `lib/street/blast.ts`): a boiling fireball that cools from white-hot
    through orange and red into a column of black smoke, the car's bonnet, boot lid, doors, bumper and a wheel
    thrown up in its own paint, trailing smoke, bouncing and lying on the road, burning fuel round the wreck, a
    scorch mark and a flash on the ground; burning cars and wrecks carry 3D flames. They throw cars (some onto their
    roofs) and people, and set the cars beside them burning — chain reactions; your grenades do the same in the open
    city. A thrown car turns about the middle of its body and is
    held up by its lowest corner (`tumbleOrigin`), so a burnt-out wreck on its roof lies on the road where it landed.
  - *People react*: gunfire, crashes and blasts send everyone near running (off the pavement if need be, back to it
    when they calm down); a speeding car makes them dive aside; a car hits them hard enough and they're thrown (fast,
    they don't get up); bullets hit them; drivers near trouble floor it through red lights.
  - *Crime and the wanted level* (1–5 ★): what a passer-by or an officer sees raises it — shooting, hitting or killing
    someone, pulling a driver out of their car, blowing a car up, ramming or shooting the police (one crime per
    victim, a burst of fire is one report). The police send patrol cars — white Samands in the Iranian police livery
    (a green band sweeping up from behind the front wheel to the boot, «پلیس» on it, a gold roundel on the front door,
    POLICE across the bonnet: `livery.ts` draws it in the shader), a roof light bar whose red lenses flash in a
    chase, an officer at the wheel, and a siren — up the streets with a clear run at you; from 2 ★ they ram your car, officers get out
    (a real officer model — green uniform and cap — on the arena soldier's skeleton, so it has
    every soldier animation: `assets/blender/police.py` fits a downloaded T-pose mesh to it, re-skins it and recolours
    the uniform; `ARENA_ONLY=police npm run assets:arena` rebuilds `public/models/arena/police.glb`) and shoot at you on foot, from 3 ★ at your car too. Out of every
    officer's sight long enough (6 s + 4 s per star), they lose you; stopped beside an officer (on foot, or in a
    stopped car with one at the door), you're arrested. Their shots hurt only in the open city and apart from the
    referee's health (`Combat.streetHurt`): at zero you're knocked out and up again 5 s later.
  - *Street jobs* (`src/lib/street/jobs.ts`), little GTA-style stories that start from what's already happening: a
    bag snatched within 45 m of you is yours to chase — **Stop the thief** shows under the stars with its 45 s clock
    and how far ahead they are; they keep looking back and running on; reach them on foot (2 m) or cut them off with
    the car (4 m) and they give up — run 140 m behind, or out of time, and they're gone. Shake off a chase of 2 ★ or
    more and it's a **Clean getaway**, paid by the stars. The server pays both (`POST /api/drive/street`, XP and
    coins with the admin's multipliers, less from home) but can't see the chase, so it limits them: one of a kind
    per 3 minutes (a unique `Claim` per window) and 12 a day.
  - *Story scenarios* (`src/lib/scenarios/*`, `src/components/drive/{scenarios.ts,ScenarioHud.tsx}`), GTA-style missions
    described as data. **Mission givers** stand on the streets around you as amber beacons (the same beacons jobs
    use; they are put again when you drive 1.8 km away); drive or walk into one for the briefing card, **Accept**, and
    the steps play in order. A step is one of: *go to a place* (radius, optional clock), *get a car* (any, or given
    models — taking one off the street, **F**), *pick up a person / package* and *deliver*, *chase and ram* (a moving
    car ahead flees, kept in the traffic by `TrafficCars.pin`; wrecked wins, 220 m away or gone fails), *lose the
    police* (raises the wanted level — they come by themselves — and wins when they give up), *survive* N seconds,
    *take out N gunmen* (the armed officers `Police` sends at 3 ★; counted by `StreetLife.kills`), *photograph a
    landmark* (close, facing it, still for 1.2 s — a flash) and *drift* N metres (a held slide; there is no slow-mo
    in the game, so the drift is the distance slid sideways above 7 m/s). Steps can carry a checkpoint (a retry
    resumes after it, with the clock it had), their own objective text, a clock and dialogue (subtitles in the
    player's language, plus a recorded street line by id when one exists, `voices.ts`). Fail rules: the whole clock,
    a step clock, car wrecked, knocked out or arrested, target escaped. The HUD shows the objective, clock, distance,
    progress, a waypoint arrow, a pass / fail card with retry; nothing runs during an arena match (a run in progress
    is called off). Places are **anchors** (`fixed` lat/lng, `start`, nearest `junction`, `store` of a kind,
    `landmark`, a point `along` the roads — each within a ring, measured from the start or the previous place), resolved
    when you accept, so every scenario plays in any city. The pure state machine (`machine.ts`) is unit-tested
    (`tests/scenarios.test.ts`); the six starters (`starters.ts`: *Midnight Getaway*, *Bazaar Run*, *Davoud's Debt*,
    *Cold Trail*, *City Postcard*, *Hold the Tea House*) are data like any other. Server (`/api/scenarios`,
    `src/server/scenarios.ts`, models `ScenarioDef` / `ScenarioRun`): `start` takes the places the client resolved and
    refuses ones that don't fit the scenario or where you are; `finish` can't see the chase, so it checks the run could
    have happened (`plausibility.ts`: the claimed time ≤ the real clock and ≥ the legs at the fastest vehicle's speed
    + the other steps' minimums; the distance driven ≥ the legs and ≤ speed × time; for a run that ends at a place,
    the last position `/api/loc` accepted is there), then pays the reward through `grant` (the admin's multipliers) —
    **one reward per scenario per 6 h window** (a unique `(user, scenario, window)`), at most 12 paid a day; replays
    pay nothing. Runs are kept (`ScenarioRun`: status, time, distance, reason). **Admin → Scenarios**
    (`AdminScenarios.tsx`, `/api/admin/scenarios`): list with on/off switches and won/failed counts, create,
    duplicate, edit (a starter is edited by saving over it; *Reset* deletes the row), a form per step type, anchor
    pickers with a map pin picker (`AdminDropMap`), dialogue editor, and the validator's problems shown beside each
    field. **Test it** opens `/play?drive=1&scenario=<id>` — the 3D city with that briefing open, even if the scenario
    is switched off (admins only). E2E: `e2e/api/scenarios.spec.ts`.
  - All of it is local to your phone, like the traffic: nobody else sees your wanted level, and it never touches a
    match (a match is a clean shooter: no traffic, no people, no police).
- **After the chase** (`drive/police.ts`): when the police stand down, an officer tells the onlookers to move along,
  passers-by gather round the scene to look (`Crowd.gather`), and the officers walk back to their car and get in before
  it pulls away — no one vanishes. (A police car used to be moved twice a frame — drive and coast — fixed.)
- **Your number plate and your horn** (`drive/plates.ts`, `lib/plate.ts`, `lib/street/carHorn.ts`): the car you drive
  wears a real Iranian plate front and back (white, the blue I.R. IRAN strip, «۱۲ ب ۳۴۵ | ۶۷»; yellow with «ت» on a
  taxi; one at the back of a bike), the same number each time. Traffic and parked cars near you (≤ 32 m, 16 m on
  lite) wear real numbers too: one sheet of 64 plates (`plateAtlas`, `lib/plate.ts` `plateCell`, 8 of them taxi
  yellow) drawn as a single instanced mesh over each model's blank plate (`fleet3d.ts` `plateSpots`; a real model's
  are found from its size). Every vehicle has its own horn — a scooter beeps high,
  a bus blares low.
- **Small phones** — on screens ≤ 380 px wide or ≤ 680 px tall (iPhone SE, 360×640 Androids) the HUD is a size
  smaller everywhere (`src/app/compact.css`): map chips, toasts (two at most, long text clamped), pop-ups, the 3D top
  bar (buttons beside the minimap), the driving and on-foot pads and the crime HUD.
- **The street's edge** — up close (within 320 m, not on lite phones) every street has a kerb and a raised pavement,
  with Tehran's *jube* — the open gutter — between them in Iran, all cut short where they meet the next street
  (`tileMesh.ts` `streetSide`). About half of Iran's streets are lined on each side with plane trees growing out of
  the jube. Cars are parked nose to tail along the kerbs — one side of a two-lane side street, both sides of wider
  ones, none on expressways or roundabouts — with gaps at driveways and traffic lights and every junction kept clear
  5 m past the crossing street's kerb (measured to that street's segments, so a crossing with no shared map point
  still stays clear, while the same street carrying on as another line leaves no gap), none piled into the inside of
  a bend, and about half the kerb taken on side streets, a third on avenues; the same cars are there each time
  you come back, they're solid, and traffic keeps to the lanes they leave (`src/lib/parking.ts`; the nearest 60 are
  drawn, 20 on lite phones). Leaves close to the camera aren't drawn, so the chase camera never looks out from inside
  a tree.
- **The garage** — a new player starts in a real Saipa Shahin (`STARTER_CAR`, `lib/vehicles.ts` `startVehicle`);
  the same street cars are yours to drive (Pride, Peykan, 206, 207, Pars, Samand, the taxi, the
  Zamyad pickup, the city bus, a delivery bike with its box) next to the hatchback, sports car, pickup, motorbike,
  drone and helicopter. Every vehicle — the drone and the helicopter too — is free from level 1 (admin: *Every vehicle
  free from the start*; turn it off to unlock them by level). A bus gets collision circles down its length and a
  camera further back; bikes lean and steer by the bars (`src/lib/vehicles.ts`). Flyers count as low enough for
  pick-ups under 12 m and stay so up to 15 m, so the job card at the bottom doesn't flicker while you hover over
  uneven roofs. The touch controls let go of any finger the browser loses (a system swipe, the screen's edge, the app
  going to the background) and a new touch always takes the wheel or stick, so a control never sticks or freezes;
  keys let go when the window loses focus. **The pedals are analog**, like a sim racer's: the higher up the pedal your
  thumb is, the deeper it's pushed (45 % at its foot, full at its top — feather the throttle round a corner, brake
  lightly in traffic), with a meter on each pedal's edge; the horn sounds as long as it's held. **Drone and
  helicopter fly on two sticks** laid out like a real radio ("mode 2"): the left stick turns and climbs or sinks,
  the right stick (a vertical slot) tips the nose — up flies forward, down backs off — as far as you push it. **Jump from the helicopter** above 12 m (Get out, or F):
  a moment of free fall, then a green-white-red canopy opens by itself — gas to dive, brake to flare, steer as usual —
  and you land on foot while the helicopter flies itself down under where you jumped and waits there
  (`physics.ts` `stepChute`, `chute3d.ts`). **Car radio** (📻 button beside the camera opens the station list — Persian and international, the playing one
  bouncing — or N steps through them): real music stations,
  [Remixt Radio](https://remixt.app/radio/remixt-radio) first — songs and remixes its listeners vote for,
  played through Remixt's own embed for games (a frame made only while it's the station and removed after, driven
  by postMessage; on iOS its card shows once for a tap on ▶; `NEXT_PUBLIC_REMIXT_RADIO` sets the station page, empty
  turns it off) — then Persian (Navahang, Radio Faaz, Radio Simorgh) and international (Capital UK, NRJ Paris, classic rock), picked from
  radio-browser.info's open directory — music only, no news, talk, politics or religion — kept by the directory's stable
  ids; `/api/radio` looks up today's https stream addresses (`lib/radio.ts`, `server/radio.ts`, `drive/radio.ts`). It plays in the
  car only and pauses when you get out; its own slider in the mixer (iOS ignores a media element's volume, so there
  the slider only mutes it at 0). **Shopkeepers** call you in as you walk or cruise past an open store — their trade's
  line with the store's real name, in the bubble and called out loud («نونوایی نایب! نون تازه، نون داغ!») where a voice
  can say any words (the on-device Persian voice, the phone's own) — else the recorded line without the name (`barks.ts`
  `shopCall` lines, `SHOP_CALLS`, `street.ts` `shopCall`, `storefronts.ts` `nearestOpen`); signs carry a readable
  «باز» / «بسته» tag and a shut store's sign dims; carpet and general stores hang a Persian rug by the door, cafés
  and restaurants keep a brass samovar on the sill. Stores only the store sites know of (Snappfood, Torob, the directories) get a sign on a pole at the nearest
  kerb, so the city shows the same stores the List does. People step round cars, never through them. The driving pad
  follows the vehicle you're actually in (a car you jumped into, not the garage pick). A store whose menu isn't online shows what that kind of store usually has (never
  made-up prices) and two ways to find the real one — a web search for its name + «منو» and the place on the map
  (`storeKinds.ts` `USUALLY`, `menuSearch`). **Tap the
  minimap (or press M) for a bigger map** — the same live map over the game, twice the reach, with a button to the
  full 2D map. Your driver sits at the wheel —
  seen through the glass from the chase camera — in the same cabin the traffic's drivers have.
- **Play together** — one tab in the 3D city's menu (☰ → 👥 Play together) for everything with other people: start
  a party (or join one by its code or an invite), invite friends or players online near you (each is pinged once),
  and 🚀 go to the host — your car lines up right behind theirs, so you see each other drive. Then the host picks the
  game for everyone: a party round (🏁 checkpoint race, 🫵 tag, 🪙 coin rush — the server referees it from the
  position stream and warps everyone to the start line) or a Street Arena match (below), and starts it. Members in
  the 3D city are pulled into the host's match on their own; the others get a notification. Games with others are
  played from home (players on real GPS can watch, and switch with one tap). Members see how far each other is, and
  a deliberate jump of the car (start line, going to the host) is announced to the referee so it isn't taken for a
  speed hack (`warp`). `src/components/drive/PlayTogether.tsx`, `src/server/drive.ts`, `src/app/api/party`.
- **Vasatyab (وسط‌یاب) — where should the party meet?** Works with any friends — on their real GPS or playing from
  home: ⋯ → Vasatyab on the map (its own round button only while you're in a party) opens a party (or joins one by code or invite) and invites friends right there; only
  *driving* there together is a from-home game. A group finds the point in the middle of all its members,
  from where each was last seen (the 3D city position while driving, else the last GPS report; positions older than
  10 minutes are marked stale, older than 6 hours ignored). Three ways to pick it: **Balanced** (the geometric median,
  the default — least travel for everyone put together; robust to one far-away friend), **Fairest** (the minimax point —
  the farthest friend travels the least) and **Plain centre** (the average on the globe). It shows each member's distance,
  up to six places to meet near it (cafés, restaurants, bakeries, parks… from the real-places data and Snappfood's
  cached vendors, ranked by the farthest member's trip; places with 3+ Siktir marks are left out), **Set as gather
  point** (the party remembers it and everyone is notified; in the 3D city 🚀 *Gather here* puts your car there) and
  **Share** (a maps link). In the 3D city it is a section of the Play together tab; on the 2D map a party button
  (only while you're in a party) opens the panel and draws the middle, each member and a dashed line to the middle. It
  refreshes as members move (4 s while open). **In the 3D city** the point (the gather point once one is set) is a
  violet beacon with a light column, a dot on the minimap (on its rim when further away) and a HUD waypoint, polled
  every 20 s while you're in a party. Not done: snapping the point to the nearest street (there is no cheap
  server-side street helper). Maths `src/lib/midpoint.ts` (tests
  `tests/midpoint.test.ts`), server `src/server/midpoint.ts`, `GET/POST /api/party/midpoint` (`?method=`, `?lite=1`),
  UI `src/components/game/Vasatyab.tsx`, `DriveParty.meetLat/meetLng/meetName`.
- **Reviews (نظرها) on every store** — the same store cards (Snappfood vendor, Torob store, real place, business,
  Market shop, the 3D city's store sheet) show the rating (average, a bar per star) and players' reviews: stars 1–5
  and up to 1,000 characters, one per player per place (writing again edits it; delete any time), sorted by most
  helpful / newest / highest / lowest. 👍 *Helpful* counts each player once; ⚑ reports (spam, rude, fake, private
  details, not about this place) hide a review after three until an admin looks (Admin → ⭐ Reviews: show, hide,
  delete). Links, handles, phone numbers and slurs are refused; 15 new reviews a day. The place's owner — a player's
  own shop, or a business on the game that is that OSM place, Snappfood restaurant or Torob shop — is told about a new
  review, answers it (the reviewer is told), and can't review their own place. A shop's public page (`/s/<id>`)
  lists the reviews and puts `aggregateRating` + `review` in its schema.org data. Keys as Siktir's
  (`lib/reviews.ts` pure, `server/reviews.ts`, `/api/reviews`, `/api/admin/reviews`, `game/PlaceReviews.tsx`;
  tests `tests/reviews.test.ts`, `e2e/api/reviews.spec.ts`).
- **Siktir (سیکتیر) — "never again" for a place** — mark a place you didn't like, with a reason (dirty, rude staff,
  overpriced, unsafe, scam, too noisy, bad quality, something else) and an optional note of up to 280 characters.
  Every store card (Snappfood vendor, Torob store, real place, business, Market shop) has a **Siktir** button and
  shows "N people said Siktir — top reasons"; a **long press anywhere on the 2D map** (right-click on a desktop) opens
  the reason sheet for that spot, and the **Siktir spots** map layer (⋯ → On the map → Around you) shows the marked
  places (tap one for the reasons). One mark per player per place (the store id, or the spot rounded to ~11 m);
  marking again changes it, "Take it back" removes it; 8 new marks an hour and 25 a day. Players only ever see counts
  and reasons, never who. Admin → Community → **Siktir** lists every mark with the player, hides one (it stops
  counting and the author can't bring it back by editing) or deletes it. Rules and counts `src/lib/siktir.ts`
  (tests `tests/siktir.test.ts`), server `src/server/siktir.ts`, `GET/POST/DELETE /api/siktir` (box or `placeKey`),
  `/api/admin/siktir`, UI `src/components/game/{Siktir,SiktirLayer}.tsx`, `src/components/AdminSiktir.tsx`, model `PlaceDislike`.
- **Street Arena (GTA Online meets Counter-Strike, on your real streets)** — in the 3D city, everyone driving or walking
  nearby shows up live (20 updates a second over WebSockets, or a few a second over HTTP without the realtime
  server). Press **F** / 🚶 to get out of the car and walk as your character — a plain-clothes Tehrani
  everyman in the open city (the main character, `public/models/arena/civilian.glb`), a soldier in a match —
  third-person over the shoulder, or first-person with the gun in hand. On foot, **F** / the car button next to
  any car on the street — parked at the kerb, or stopped at a light or in a jam — takes it: you drive it in its own paint
  (a Tiba, a Shahin, a Khavar truck, the city bus…, each with its own handling; the street-only ones never show in the
  garage), the car you got out of stays parked at the kerb, and a new pick in the garage puts you back in your own
  (`TrafficCars.take/leave`, `carToTake` in `src/lib/vehicles.ts`; the server accepts any street car in a report). In the open city fighting is opt-in:
  everyone starts in 🕊️ passive mode, fighting unlocks at level 3, and you can't drop back to passive mid-fight. Or start a
  **match** on the streets around you (Menu → Street Arena): 💀 Deathmatch, ⚔️ Team Deathmatch, 💣 Bomb Defusal (plant at
  site A or B, defuse, rounds, side swap, and **round money**: $800 to start, $300 a kill or a plant, $3,250 for a won
  round and $1,400 + $500 for each round lost in a row (up to $3,400) — spent in the freeze time on the buy strip, cheapest
  first; die and the next round starts you on the free SMG and pistol; money starts over at half time; bots buy too —
  `lib/arena/economy.ts`, `realtime/match.ts`), 🔫 Gun Game (every 2 kills hand you the next gun — SMG, shotgun, rifle, sniper,
  pistol; first through all 10 wins) or 🚩 Hardpoint (a glowing zone on a street, coloured by who holds it, moves every
  minute; a point a second for the team alone in it, first to 120), small / medium / large arena (70 / 120 / 200 m — small enough that you meet; its edge is a dashed red ring on the minimap), with up to 10 bots (easy / normal / hard) so it's
  fun with one friend or none. On a touch screen: a second, smaller trigger high on the left (move, look and shoot at once),
  tap the ammo readout to switch guns, one grenade button (the row of kinds is for the keyboard), first person by
  default in matches (V / the camera button switches and is remembered), every shot punches the view a little and
  hits outside matches flash the hit marker too. Nine guns built from real low-poly models (CC BY, credited on /credits): pick a primary —
  AR-7 rifle, KR-47 battle rifle (three heavy rounds, kicks harder; best just past SMG range), Vex SMG, Breacher shotgun,
  Bulldog LMG (a 100-round belt, slow to move and reload), Marksman DMR (semi-auto, owns 100–200 m) or the Longshot
  sniper with a scope — and a sidearm (P9 pistol or the Hammer .50, whose headshot drops anyone up close); every
  primary but the LMG is the fastest kill in its own band of range (`tests/balance.test.ts`). Aim down sights, recoil,
  headshots, kill feed, scoreboard. **Grenades and C4** (`src/lib/arena/throwables.ts`): every life carries a 💣 frag,
  two ⚡ flashbangs, a 💨 smoke, a 🔥 molotov and a 🧨 C4 (none in Gun Game). Hold **G** (or the touch grenade button)
  to see the throw's dotted arc, let go to throw; **4** / ⟳ switches which one. They bounce off walls and roll; a frag
  or C4 hurts everyone its blast can see (walls shelter you, your own grenade hurts you too), a flashbang whites out
  the screen of whoever looks at it (longer the closer and more squarely), smoke is a cloud nobody — bots and aim assist
  included — sees through for 16 s, a molotov breaks into a pool of fire that burns whoever stands in it for 7 s, and C4
  sticks where it lands until you press G again. The referee flies each throw with the same code the clients draw it
  with (`fly()`), so a grenade lands where everyone saw it land. **Battle damage**: bullets leave holes in walls and
  the street, hits throw blood onto the wall behind and the pavement, whoever falls leaves a pool, blasts and fires leave
  scorch marks (all pooled, `src/components/arena/decals.ts`); a hit flinches your aim and splashes blood on your
  screen. Phones get a shooter layout (floating stick, drag to aim, fire buttons on both sides,
  aim assist and optional auto-fire); desktop uses mouse look and WASD. Matches pay XP and coins (12 paid matches a day;
  beating people pays more than farming bots). Medals pop up for double / triple kills, rampages, killing sprees (5 and
  every 5 after 10 without dying), first blood and headshots, with a 🔥 run counter (`src/lib/arena/medals.ts`). Every
  3 kills without dying call in a 📡 UAV: for 12 s enemies' name tags show from 400 m, through walls — to your whole
  team in team modes (`earnsUav`, `UAV_S`). `npm run rt:sim -- gun|hill` plays a whole bot match of either. Matches
  work between real players with or without the realtime server: without it the match runs in its host's browser
  (the same referee code) and the others link to it through the game server — everyone's moves go straight to
  everyone (one hop), the referee's messages and bots go through the host, and soldiers are drawn as far behind as
  their news arrives (adaptive, ~0.5–1.5 s on phones), with lag compensation to match. A match is open to its host's
  party from anywhere and to players within its circle + 250 m (Matches nearby); one with two or more people pays
  like the realtime server's. The host keeps the game open until it's over; if the host vanishes for 25 s, the
  others are sent back to the city (`src/lib/arena/relay.ts`, `src/components/arena/relay.ts`,
  `src/server/arenaRelay.ts`, `/api/arena`). Every
  primary is the fastest killer in its own band of range — shotgun point-blank, SMG up close, rifle mid, sniper far — and
  `tests/balance.test.ts` keeps it that way when the numbers are tuned.
- **Fantasy map** — the 2D map is an illustrated parchment map (paper grain, drifting cloud shadows, compass rose, colours
  of the hour). ⋯ → Map style picks any of 17 looks: fantasy, street, night ops, satellite (with or without place names),
  terrain, topographic, light, midnight, voyager, city streets, humanitarian, cycling, retro, noir, blueprint and neon
  (`src/components/game/mapStyles.ts`; every provider there works without a key — `tests/mapStyles.test.ts` keeps keyed
  providers out, since CARTO began drawing "API KEY REQUIRED" on every tile — and the service worker keeps their tiles
  for offline). Styles whose provider is blocked in your country (Esri, on and off in Iran) switch to a keyless look-alike.
- **Social network** — 🌐 Social: a feed (following / nearby / trending), posts with photos, check-ins at real places,
  follows, likes, comments, reports, profiles; deliveries and store visits post themselves. Mutual followers can DM
  and call. Crew chat lives inside Social.
- **Business center** — real store owners claim their place from inside the store, post missions (check-in for coins)
  and coupons (a code the cashier redeems at the till), and see visits, redemptions and repeat customers. Plans:
  Free / Starter / Pro / Chain (Stripe), with a free trial. See `marketing/BUSINESS_PLAN.md` for the monetisation plan.
- **Proving a store is yours, and the audit log** — a business starts unverified; Business center → 🪪 *Prove it's
  your store* offers three ways: 🌐 the code (`SQ-XXXXXX`) anywhere on the store's own website (read by the server,
  approved at once), 📍 two check-ins from inside the store on different days at least 16 h apart (approved at once),
  📄 a photo of the business licence / a bill / the sign with the code on paper (an admin checks it). A risk score
  (new account, claims turned down before, many claims a week, several stores, a store someone else runs) sends an
  "at once" claim to an admin instead. *Is this your store? Prove it* on someone else's store card starts a
  **dispute** (document only); approving it hands the store over and tells the old owner. A verified store that
  changes its name or website proves itself again. Admin → 🪪 **Store claims** (queue with the photo, the visits and
  their distances, the website, the risk flags; approve / turn down with a reason the owner sees) and Admin → 🧾
  **Audit log** (every store edit with what changed, claims and decisions, missions, coupon redemptions, admin plan
  and verification changes, with the IP; filter by kind, player, target or words). The owner sees their store's
  history without IPs. Rules `lib/claims.ts`, work `server/claims.ts`, log `server/audit.ts`; `/api/business`
  (`claim`, `claim_check`, `claim_visit`, `claim_doc`, `history`), `/api/admin/claims`, `/api/admin/audit`.
- **Travel: a trip planner, tickets, stays and real planes** — ⋯ → **Travel** (its own screen, apart from product
  search; or ✈️ in the 3D city's Places, or a tap on an airport ✈️ / train station 🚆 pin on the map from zoom 7 / 10).
  **A whole trip**: start from the nearest city, add any number of cities (by name — Persian, English, airport code —
  or tapped on a **map** of every city with tickets, the trip drawn on it), so many nights in each, one way or a
  **round trip**, for 1–9 travellers. The plan is a timeline: each leg with its day, how it's travelled and its price
  for everyone; each city with its dates, nights (− / +) and its stay. A leg opens **flight, train, bus and your own
  car side by side** (cheapest, fastest, how many; the car's road km, hours and petrol for every car needed — ~1.3× the
  straight line, 80 km/h, 8 L/100 km at the petrol price beyond the quota — 10,000 toman; "My fuel card still has
  quota" prices the first 60 L at 1,500 and the next 50 L at 3,000; all five numbers are in Admin → Game settings →
  Travel planner, `fuelCost` in `lib/travel/plan.ts`), then that way's tickets; any day can be moved (the first leg
  moves the trip, a later one the nights before it). The **day strip shows each day's cheapest ticket** for the way
  picked (`lib/travel/calendar.ts`): the three days either side are searched ahead two at a time through the same
  searches and phone cache as the list (so tapping one opens at once), the cheapest day is green, a day with nothing
  is greyed, and an empty day offers **Next day with tickets**. The **bill** stays at the bottom: total, per person, tickets /
  fuel / stays, and what's still to choose — **Cheapest everywhere** fills every open leg and stay. The plan and
  every answer are kept on the phone (`lib/travel/plan.ts`, pure, `tests/travelPlan.test.ts`). Tickets: each list reads
  [Alibaba](https://www.alibaba.ir) (flights, trains, buses) and [MrBilit](https://mrbilit.com) (flights, and trains
  straight from Raja), and the same flight or train sold by both is **one row with both prices**, the cheaper first,
  each opening that site's booking page on the right day (Jalali dates for Alibaba). Bus sites give no arrival
  time, so a bus ride shows **about** its length: the site's road km at ~70 km/h, else the cities' distance with
  winding roads (`busMinutes`, `tests/busDuration.test.ts`). Filters (in their own sheet):
  time of day, price cap, company, refundable, direct; sort by price, departure, duration or seats; only tickets with
  seats for everyone. The plan opens on **the trip at a glance**: the route as a line (each city's dates, nights and
  stay; each leg's way, time and price — solid once chosen, dashed while open), the trip **day by day**
  (`lib/travel/plan.ts` `itinerary` — each line with its time, price and site), the route on a map, and the cost
  split into tickets / fuel / stays / your steps. **Your own steps** (`lib/travel/steps.ts`): on any day, paste a
  booking link from any site (a concert, a tour, a restaurant) — the site is told from the host, the title from the
  link — set the price a person and how many go; it joins the diary and the bill. **To book**
  (`lib/travel/extras.ts checklist`): everything chosen, in date order with Jalali dates, its price for everyone, the
  site and a *Reserve ↗* link, then the total — *Share* (the phone's share sheet), *Copy*, or *Save as text*.
  Under the stops, **Nearby, worth a stop** (`nearbyCities`): up to four cities within 300 km by road of the last
  stop, with the drive time, added with a tap.
  **Stays**: villas, suites, apartments, eco-lodges, hostels and hotels from [Jabama](https://www.jabama.com) — its
  `city-<key>` list and its separate `hotels-<key>` list (stars, amenities) — with photos, rating, guests and price a
  night and for the whole stay (units enough for everyone; kind, stars, guest rating, amenities, instant booking,
  price; sort by price, rating, stars, distance, size); **Hotels & stays** in the List view searches any city by
  check-in, nights and guests without a trip. Stays load fast: a list kept on the phone shows at once while the fresh
  one comes (stale-while-revalidate, both on the phone and in ExtCache), and the fresh one streams in as each page of
  each list answers (`/api/travel?stays=<city>&stream=1`, NDJSON — `lib/ndjson.ts`), with placeholder rows until the
  last part; a stop's stays are fetched as soon as it's added to the plan. Plus Alibaba's and [Booking.ir](https://www.booking.ir)'s
  hotel pages and Alibaba's tours. [Flytoday](https://www.flytoday.ir), [Raja](https://www.raja.ir) and
  [Payaneh](https://payaneh.ir) publish no data the game can read: they are *Compare on* links. Product search knows
  a trip too: "بلیط مشهد", "hotel in Shiraz" offer the planner. **Planes**: live ADS-B positions
  ([adsb.lol](https://adsb.lol): callsign, type, height, speed) where receivers hear them — Turkey, the Gulf, Europe —
  and, over Iran (no public receivers), today's real flights from the nearest airport placed on their great circle
  by the clock (climb, cruise, descent). They fly on smoothly on the 2D map (a tap: who, what, how high, from → to)
  and in the 3D city's sky, at the real direction and angle above the horizon, banking into turns with blinking
  navigation lights. On the 2D map every city's ways in are one pin (✈️🚆🚌): airports with the whole country in
  view, stations from zoom 6, bus terminals from 8, names from 7, overlapping pins giving way to the busier city
  (`hubGlyphs`; filter → *Airports, stations & planes*). Cities: `lib/travel/hubs.generated.json` (MrBilit's station and bus-city lists, Alibaba's
  airports, positions from OpenStreetMap); rules `lib/travel`, `lib/flights.ts`; data `server/travel.ts`
  (`/api/travel`, `/api/flights`; tickets cached 20 min per route and day, stays 3 h, planes 10 s);
  `drive/planes3d.ts`, `game/TravelLayer.tsx`, `game/Travel.tsx`, `game/CityMap.tsx`. Each site: `ALIBABA_URL` / `MRBILIT_FLIGHT_URL` /
  `MRBILIT_TRAIN_URL` / `JABAMA_URL` / `ADSB_URL` (`off` disables; through the relay add `alibaba,mrbilit,jabama` to
  `RELAY_FOR`). **Every search goes through the server** (`game/travelClient.ts`; `NEXT_PUBLIC_TRAVEL_DIRECT="on"` lets
  the phone ask Alibaba's bus search itself again): one shared cache for every player, and the same flight on Alibaba
  and MrBilit is one row (`flightId`: the number's digits, the minute, the cabin — Alibaba names airlines by IATA code,
  MrBilit by ICAO). Alibaba's results are read as soon as its search is complete (~0.1–0.7 s, `ALIBABA_POLL_MS`), airline
  logos come from Alibaba's CDN. **Warm-up:** every hour `docker/cron.mjs` calls `/api/cron/warm` (`server/travel.ts`
  `warmTravel`, plan in `lib/travel/warm.ts`): tickets on the busiest routes (Tehran both ways to 11 cities + 5 more
  routes) for today and the next two days, one search every `TRAVEL_WARM_GAP_MS` (15 s), then the popular cities'
  stays and experiences — so a player's first look is instant. `TRAVEL_WARM="off"` turns it off.
- **Travel, the rest of the trip** — the planner opens on a destination home (*Where to next?*: from-city, search,
  the map of every city, trips by mood — sea & islands, history, the green north, desert, pilgrimage — and destination
  cards). Each city has **things to do** (`lib/travel/activities.ts`: diving off Qeshm, the Greek ship on Kish,
  Persepolis…), added with a price a person and how many go — rough estimates you edit — and counted in the bill (🎟️).
  **Booking** (`lib/travel/experiences.ts`, `server/travel.ts` `experiencesIn`, `/api/travel?experiences=<city>`): in
  the cities Jabama Events covers (Tehran, Shiraz, Isfahan, Yazd, Mashhad, Kashan, Rasht, Tabriz, Ramsar, Kerman) an
  outing that it sells links straight to that experience — «🎟️ Bookable online», its real price a person (toman), next
  date and stars, added to the bill at that price — and the city's other tours, walks and workshops are listed under
  «Book online in …» to add too. The booking and payment finish on jabama.events/events/<id>, where you pick the
  session (the site has no link that picks one). **Kish** has 39 outings (parasail, diving, jet ski, flyboard, underwater
  scooter, swimming with dolphins, wind tunnel, ice rink, bungee, gyrocopter, night shows…, prices of Azar 1405) and
  its bookable list comes from [kish-takhfif.com](https://kish-takhfif.com/shop/) (`lib/travel/kishTakhfif.ts`: the
  shop's open WooCommerce Store API, its whole catalogue in one request read at most twice a day, `KISHTAKHFIF_URL`;
  36 of the 39 outings show its live price and «Book it» opens the product page); [kishtafrihat.ir](https://kishtafrihat.ir/)
  is a «Compare prices on» link only (its robots.txt keeps crawlers off its API). Elsewhere (Qeshm…) the outing keeps
  its search link. Cached an
  hour; `JABAMA_EVENTS_URL` (`off` disables; through the relay with `jabama` in `RELAY_FOR`).
  **Respina24** ([respina24.ir](https://respina24.ir/), `lib/travel/respina.ts` + `fromRespina*` in `lib/travel/index.ts`,
  `RESPINA_URL`): the open JSON its own pages read (robots.txt allows all), paced 60 a minute. Flights, trains and buses
  join Alibaba's and MrBilit's rows as one more price (the same bus on two sites is matched by company words, minute and
  VIP — `busId`); its hotels join Jabama's list (a hotel both have shows once; Respina's photo goes first where Jabama's
  are Alibaba's slow 1–2 MB files), cached 3 h; its outings (Kish's sea fun, Mashhad's tours, a few in Tehran, Shiraz,
  Tabriz, Nishapur) join «Book online in …», read twice a day. Outings can be searched, and «Everything around {city}
  on the map» opens the map exploring the city. Photos that never arrive drop out after 20 s (`Gallery.tsx`), the kind's
  icon showing under a slow one meanwhile.
  **Destination guides** (`lib/travel/guide.ts`, `Travel.tsx` GuideView, `game/GuideMap.tsx`): a stop with a guide
  (Kish: 57 places; since 2026-11-28 also Tehran, Mashhad, Isfahan, Shiraz, Tabriz, Yazd and Qeshm — 15–37 places
  each with their fun: theme and water parks, cable cars and zip-lines, sleds, bowling, escape rooms, zoos, rooftop
  views, each linked to an outing) gets «🗺️ <city> guide» — beaches (the men's and women's ones marked), sights (Greek ship, Kariz,
  Harireh…), fun (water park, snow park, dolphins, cable car, cruise), malls, parks, the airport and sea terminals and
  hospitals, on a map and in a list by kind, at their OpenStreetMap spots. A place has directions (the phone's map
  apps), «Add to the trip» where it's an outing, and «Stores & food around it», which opens the game map in explore
  mode there — Snappfood, Torob, Divar and every mapped shop load around it. Add a city: one `guide(...)` in guide.ts.
  «Highlights» lists the hand-picked places; each kind's chip adds the city's **long tail from OpenStreetMap**
  (`lib/travel/guideOsm.ts`, `npm run guide:osm -- kish` → `src/data/guide/kish.json`, shipped with the app): every
  named hotel (with stars), restaurant and café (with its cuisine), supermarket, bank and exchange, pharmacy and clinic,
  police station and tourist info, mosque, fuel station, taxi rank, bike and car hire, dive centre — 355 more on Kish
  (2026-12-03), none repeating a highlight (same name within 400 m, or same kind within 40 m). A place's card shows its
  opening hours, «📞 Call» and «🌐 Website» when the map has them. **About <city>** (Kish): size and free zone, visa,
  flights and ferries, the best months, getting around, diving, cash (foreign cards don't work), emergency numbers.
  Re-run `guide:osm` after `city:pack` (it reads the same cached extract) to refresh; add a city's JSON to `OSM` in guide.ts.
  **Before you go** (`lib/travel/prep.ts`, under *To book*): a checklist built from the plan — papers, money, packing,
  what to do before leaving and there — with items for a flight, your own car, the sea, the south's hot months
  (May–October), diving (no flying within 24 h) and the destination (Kish: free-zone entry, separate beaches,
  duty-free allowance, getting around, the car ferry). Ticks are kept in the plan on the phone (`Plan.prep`).
  **More sites** (`lib/travel/sources.ts`, one adapter per site — `deepLink` to its page for the query and, where it
  serves its data openly, a `read` parsed into one `SourceOffer` (toman, source, link, checked-at), deduped and cheapest
  first by `mergeOffers`): tickets on Sepehr360, 3click, Flytoday, Snapptrip, Ghasedak24, Safar724, Raja and Payaneh;
  stays on Eghamat24, Otaghak, Jajiga, Shab, Snapptrip and Flytoday; events on Evand, Tiwall, Vadoostan and
  Emruzkojaberam (Tehran). Probed 2026-11-26: only Jajiga puts prices in its page (`__NEXT_DATA__`), so a city's stays
  also show «On other sites» — Jajiga's first stays with photo, price a night and for your nights
  (`/api/travel?offers=stay&city=`, cached an hour, `JAJIGA_URL`); the rest render prices from private APIs and are
  «Compare on» links with each site's own city spelling.
  Every stay has **its own page** (all its photos, amenities, the bill for your nights and rooms). Photos everywhere
  (stays, store directories, products) are a swipeable **gallery** with dots, a counter and full screen
  (`game/Gallery.tsx`); Bilbooard/Irangaah store pages give their whole gallery, not just the listed photo
  (`galleryFromHtml`). Sorting is a pill at the start of every filter bar (`Filters.tsx SortMenu`). Every link out goes
  through the leave dialog, which now shows what you're opening (photo, name, price — `data-leave-*`).
- **Maps for travellers** — map filter → *Travel*: ✈️ airports, stations & planes, 🛤️ the **rail network**
  (OpenRailwayMap overlay), 🧭 **my trip's routes** (the planner's legs drawn by how they're travelled: flights bow,
  trains solid, buses dashed — `lib/travel/routes.ts`); the 🧳 *Travelling* preset turns them on with the metro, places
  and store sites; the 🧳 *Traveller* map look is a soft street map with the railways over it.
- **Always answers, asks rarely** — every other site's data the server reads is kept in `ExtCache` and answered
  from: fresh copies as they are; a stale one at once while a fresh copy loads in the background, for up to 12× its
  TTL (tickets 4 h, planes 2 min, store lists a week); older, the request waits — and still gets the old copy if the
  site fails (`lib/cachePolicy.ts`, `cached()` in `server/localData.ts`; `CACHE_SWR`, `CACHE_STALE_MAX_MS`). The phone
  keeps its own copy of tickets, stays and product searches (`game/keep.ts`, last 40, localStorage): shown at once
  next time — offline too, "Saved …" — and asked again only once it's old (tickets 15 min, stays 6 h, products
  10 min).
- **Fast search** — the server keeps its hot `ExtCache` rows in memory too (`lib/lru.ts`, O(1) LRU; `HOT_CACHE_MAX`),
  so a search's ~160 menus come from memory, not the database. What the sites answered for a product search
  (every hit, before price/rating/distance/order) is remembered 90 s per words + sources + spot (~11 m), so changing
  the price, the order or a filter is answered in ~20 ms without asking any site again, and identical searches in
  flight share one run (`singleFlight`). New words are asked twice at once: the quick answer (what's already known,
  ~0.3 s) shows first, the one that also reads a few new menus replaces it. While typing, what's on screen narrows at
  every key with the server's own ranking (`filterProducts`), before the answer arrives.
- **Storefronts that sell the plans** — every store that joined stands in the 3D city as a real shop: it takes over
  its own shop front on the map (the map sign of the same name within 40 m, else the nearest within 12 m; otherwise
  a pole sign at the kerb). **Free**: its own sign with its real name and opening hours (open/closed lamp).
  **Starter**: + logo, brand colour, a banner line and its own menu (on the sign's panel and the store card), an
  awning in its colour, always dressed (window, props) and a shopkeeper at the door. **Pro / Chain**: + a lit
  billboard over the store (gold frame, chasing marquee bulbs, a turning star; on two posts at the kerb) and a gold
  map pin with the logo. Owners set it in Business center → 🎨 Storefront & menu (live sign preview; logo ≤ 400 KB,
  hours like `09:00-22:00`, `09:00-13:00, 16:00-21:00` or `24`, closed days). Rules: `lib/business.ts`
  (`bizLook`, `bizWeek`); 3D: `drive/markers.ts`, `drive/storefronts.ts`, `drive/bizBillboards.ts`; logo:
  `/api/business/logo`. Every joined store within 1.5 km comes in the world, mission or not.
- **Seller center** (Market → My shop → 🧑‍💼; `lib/sellerCenter.ts`, `server/seller.ts`, `/api/seller`,
  `SellerCenter.tsx`): your player shop and your real businesses in one place. A to-do list, urgent first — orders to
  hand over (late after 2 days), the shop closing or closed, products turned down / waiting for review / sold out, empty
  shelves, a business to verify or to link, a paid plan about to end — each opening its screen. Shop and Business are
  **linked, not merged**: a *verified* business of yours can stand behind your shop (`Shop.businessId`, one shop per
  business, checked in a transaction), and the shop then shows «✅ Verified store: <name>»; unlink any time.
- **Player shops (Market)** — open a shop where you stand and sell any kind of thing the store sites carry
  (`lib/shopKinds.ts`): a product (brand, model, condition, warranty), food (menu section, what's in it, ready in),
  a ticket (date, venue, from → to, seat — a show that's over can't be bought), a classified ad (category,
  negotiable, any facts, neighbourhood, phone), a deal voucher, or a service. Price it in **coins** (bought in the
  game, held until the buyer shows their pickup code) or in **toman** (paid to the seller directly — call, their own
  payment page, or a message in the game: the game never touches that money). Buyers can message a shop about any
  product; the seller sees the chats under My shop → Messages from buyers. Every shop has a public page `/s/<id>`
  (indexed while it's open and stocked, Store + Offer structured data) with Share and "Open in the game"
  (`/play?shop=<id>`).
- **Listing moderation** (`lib/stores/moderation.ts` pure rules, `server/moderation.ts`, `/api/shops/report`,
  `/api/admin/listings`, Admin → Listings): every new or edited listing is pre-checked. Things that can't be sold
  (weapons, drugs, alcohol, adult content, gambling, forged papers — Persian and English, with harmless uses like toy
  guns or alcohol-free beer let through) are refused with the reason. A listing is **held** (saved, hidden from buyers,
  marked 🕓 for the seller) when it's one of a new seller's first 3, has a phone number or link/handle in the text,
  shouts, repeats marks, copies another of the seller's listings, or is priced 10× off the seller's own range; verified
  businesses and admins skip the first-3 hold. Buyers report a shop or product with 🚩 (anonymous, 15 an hour); 3
  players reporting a live product hide it until a moderator looks. Admin → Listings approves, turns down with a
  reason the seller is notified of (an edit puts it back in the queue), or dismisses reports; every decision is audited.
  **Limits** (`lib/limits.ts`, `server/limits.ts`): a player may list 30 new products an hour and buy 10 ads a day
  (a sliding window of `rl:<key>` Metric rows; 429 with the minutes to wait; admins exempt).
- **Search engines & sharing** — every public page names its language versions (`?lang=en|fa|tr`, hreflang,
  x-default) with a canonical per language, so the Persian and Turkish pages get indexed too (`lib/seo.ts`); the
  footer links them for crawlers; the sitemap lists pages, events and open shops with their language versions;
  JSON-LD (VideoGame, Organization, WebSite, FAQ, Event, Store) is escaped so user text can't break out of it.
  Google Search Console's verification file is `public/google9dca6b8d6eae63d6.html`.
  `/features` and `/features/<slug>` describe each part of the game in every language (`lib/features.ts`); Persian
  pages carry the Persian name «استریت کوئست». Search-console verification: the files in `public/` (Google, Bing
  `BingSiteAuth.xml`, Yandex) or meta tags from `NEXT_PUBLIC_GOOGLE_VERIFICATION` / `NEXT_PUBLIC_BING_VERIFICATION` /
  `NEXT_PUBLIC_YANDEX_VERIFICATION`. With `INDEXNOW_KEY` set (and an https site URL) new public events and products
  are pushed to Bing/Yandex through IndexNow at once; the key file is served at `/indexnow.txt`.
- **Real menus & prices** — every store card (real places, businesses, Market shops) shows the store's real menu or
  catalog from Snappfood (restaurants, cafés, bakeries, supermarkets — matched by name within ~150 m, or up to
  400 m when every word of the name matches, from the area's whole vendor list or else Snappfood's own search) and,
  for non-food stores, its own Torob shop (found by exact name or the owner's torob.com/shop link) with that shop's
  catalog and a search inside it — only the store's own products, never other stores' (a store that isn't on Torob
  has no Torob tab; a catalog row shows Torob's lowest price and says so). On top: a picture (Snappfood cover, an OSM photo), a logo
  (Snappfood, Torob, or the store website's icon), the address and opening hours, and links to call, its website and
  Instagram — contacts come from the map (OSM `phone`, `website`, `contact:instagram`, `opening_hours`, `addr:*`,
  `image` / `wikimedia_commons`, stored with each place by the city pack). **Phone numbers are the store's own:**
  Snappfood answers every vendor with its own call centre (021-96612), which is never shown. **Every card shows all
  the numbers anyone has**, each once (`+98 21…` and `021…` are one number) with where it was read — the map, the
  store's own Torob page (both its numbers), Snappfood, **Google**, Balad: one number is a **Call** button, several
  open a list to pick from, and Info lists them all (at most 6). **Google Places is asked first** (the official Text
  Search API, only when `GOOGLE_PLACES_KEY` is set: matched by name and distance like Balad below, at most
  `GOOGLE_PLACES_PER_DAY` paid lookups a day, default 300, cached a month); when it has no number, Balad is asked by name where the store stands — the
  name without Snappfood's "(Area)", then without "Restaurant" / "Pizza"… (Balad answers those with the whole category,
  so "پیتزا پرپروک" is asked again as "پرپروک") — and the place is matched by name and distance: 120 m for a similar
  name, 300 m for the same one, 700 m word for word, one name however it is spaced ("برگرلند" / "برگر لند"), never
  another kind of place ("بیمه ایران" is not "ایران برگر"). Every number on its page is kept, cached a month; a miss
  (Balad's 404 too) is retried after a week (`BALAD_URL` / `BALAD_POI_URL`, `off` disables). Balad lists about half of Snappfood's
  vendors with a number (delivery-only kitchens are often not on any map), so a card that came back without one asks
  again on its own (`/api/local?phone=1`, waiting up to 12 s for Balad and Google), and with no number anywhere it
  offers **Find the number** — a Google search for the store (and a Balad search beside it in Info) — so every store has a way to call.
  Neshan's API has no phone numbers. Owners can paste their Snappfood / Torob /
  Divar links in the Business center or their Market shop, which beat the automatic match. Names match however Persian
  words are spaced ("چلوکباب" / "چلو کباب"). The card is built for phones: a compact head with the rating and 🟢 open
  now / 🔴 closed (in the store's own time zone), the actions in one row, and tabs that stick while you scroll — Menu,
  ⭐ Reviews (Snappfood customers' reviews, ten at a time, with the star split, what they ordered and the store's
  replies) and ℹ️ Info (the week's hours with today marked, the address, the phone, minimum order and delivery fee).
  Tap a menu item to open it: its full-size picture, whole description, price and discount, and Order on Snappfood.
  Prices are toman, as Snappfood quotes them; its links go to `snappfood.ir/restaurant/menu/<code>/` (the vendor's
  own `menuUrl` redirects to a 404).
  Hours come from the map's `opening_hours` when it reads as a week, else from Snappfood's schedule.
- **Torob walk-in stores** (the map's filter → 🏷️): every store Torob's own map of sellers knows, at its real spot
  — built once a day from the walk-in sellers of a few everyday products (kept per ~2 km cell), plus Torob's own
  in-person search around you (the "buy in person" pages: products ranked by what stores near a point stock), run
  once a day per ~5 km square the first time a player looks there. Tap one for what it was seen selling *at its own
  price* (with its own note and when it last changed the price), then the rest of its Torob catalog (searchable inside
  the store only), its photos, hours, full address and phone. Torob's calls are spaced out (`TOROB_GAP_MS`, 450 ms) and
  stop for half an hour when Torob answers "are you a robot?" (490) or 429.
- **On the map** (the map's filter button, or ⋯ → 🗺️ *On the map*; everything on by default): the game's own 💵 money,
  📦 store jobs, 👥 players and 🏪 businesses, 📍 every real place within 1.2 km (restaurants,
  cafés, shops, parks — with or without a job; tap for its menu and contacts), Snappfood vendors by kind with their
  logo up close (one sign per store: an OSM place that is a vendor shows as the vendor), 🏷️ Torob's walk-in stores, 🎬 cinemas from
  [cinematicket.org](https://cinematicket.org) (each with its name; its card has every film today and tomorrow with its
  poster and sessions — time, hall, price in toman, VIP halls marked — and buys the tickets there; `src/lib/cinema.ts`,
  `src/server/cinema.ts`, `/api/cinema`, read from cinematicket's own JSON API, which answers from abroad: no relay;
  the list cached a day, a cinema's sessions ten minutes; `CINEMATICKET_URL`. Cinematicket drops the Arvan server's
  address (no TCP at all): until `CINEMATICKET_URL` goes through the egress Worker (Deploy → «Sites that refuse the
  server»), Iran's cinemas come from the open map instead — on the map, without sessions, a search for «سانس …»; a
  failed Cinematicket call isn't tried again for 10 minutes (the map's cinemas answer at once meanwhile); like every place it shrinks as you zoom
  out and names itself only where there's room), 🏷️ **Deals (Takhfifan)** — stores within 2.5 km with a discount or
  cashback on [takhfifan.com](https://takhfifan.com), each a price tag on the map ("−15%" red, "5%↺" cashback green,
  a dot where crowded); its card is laid out like a Snappfood one — a photo strip, logo, rating, open now, then tabs:
  **Deals** (photo, price in toman, the usual price, % off, until when, how many sold; tap one for its page with what
  you get and the terms), **Reviews** (stars, text, the store's reply, ten more at a time) and **Info** (the week's
  hours, address, phones, how to pay for the cashback and which bank cards earn it, features, categories, website) —
  plus Call, the way there and "Open on Takhfifan". The layer is the list behind takhfifan.com/nearby (one call with
  the box round you, ~1 km cells, 6 h cache); if that fails, its search by the nearest five neighbourhoods' names (Divar's
  list) fills in. A store's page and deals are read when its card opens (`?dealInfo=<id>`, 2 h cache), its comments by
  page (`?dealReviews=<id>&page=`). `TAKHFIFAN_URL`, `off` disables; `?deals=1`. **The prod relay must be redeployed
  (`relay/install.sh`; relay v2 forwards any path, so this was the last time)**, 🗂️ **Store sites** — Iran's
  directories and store sites as layers of their own, each a chip in the filter with how many it has round you:
  🪧 [Bilbooard](https://bilbooard.ir) (its bbox map API: ~1,500 businesses per cell, photos, hours, description),
  🧭 [Irangaah](https://irangaah.ir) (its whole-city index, read once a day: doctors, shops and services with their
  phone numbers), 🛒 [Okala](https://www.okala.com) (supermarkets, bakeries and fruit shops that deliver: rating,
  delivery time, smallest order, customers' reviews), 🎟️ [Netbarg](https://netbarg.com) (the city's live deals from Netbarg's own
  "deals on the map" feed, `/deals/dealMap.json?city_slug=<city>` — one request per city, cached 3 h, every deal with
  its store's position, price in toman and "−64%"; its 33 cities come from the menu of its map page; a deal's own page
  is read only for its card) and 📣 [Sheypoor](https://www.sheypoor.com) (the
  city's newest ads pinned on the neighbourhoods they name, like Divar). Every store gets one of 25 **store types**
  (restaurants, cafés, supermarkets, doctors, pharmacies, beauty, cars, phones, estate agents…) read from its site's
  own category words, and the filter's **Types of store** section hides any of them. One store listed by two sites is
  one marker (its card lists both). Its card: photos you swipe, rating, open now, the deal, about, then tabs —
  **Info** (week's hours, address, every phone), **Menu & prices** (the same store's Snappfood menu or Torob catalog
  when one matches), **Reviews** (Okala) and **On Basalam** (products of its kind from [Basalam](https://basalam.com),
  sellers in your city first).
- **Search — every store and every product, no map needed** (🔍 on the map, or Menu → Places in the 3D city). One
  screen with two halves. **Stores**: every store the game knows round you from *every* site as one list
  (`src/lib/stores/listing.ts`) — Snappfood restaurants, Torob's walk-in shops, Takhfifan deals, cinemas, Bilbooard,
  Irangaah, Okala, Netbarg and the map's own places; the same shop on two sites is one row wearing both sites' badges
  (and the best of each site's facts). **Products & prices**: dishes from nearby Snappfood menus (Yemeksepeti's in
  Turkey, prices in lira; idea chips in each country's own words, and Turkish letters folded so «cig kofte» finds «Çiğ
  Köfte») plus Takhfifan, Torob and Basalam, and **players' shops** round you (source «Player shops»: open shops'
  approved, in-stock products within ~30 km, toman prices compared, coin prices shown without one — a hit opens the
  shop in the Market); a dish opens its restaurant on that dish, and ‹ (or the phone's Back) goes
  back to the list with the search kept. The phone's Back closes whatever card is on top everywhere in the game
  (`components/game/backStack.ts`) instead of leaving it (`src/lib/productSearch.ts`) — a price range in toman with one-tap caps, discounted only, by site; sorted by best
  match (each restaurant gets two dishes in before any gets more), cheapest, dearest, nearest, best rated or biggest
  discount; store rating (★ 4+, 4.5+) and distance (500 m, 1 km, 3 km) filters, and each site's chip counts what it
  would add. **It understands what you type** (`lib/search/query.ts`) in Persian, English or Turkish, any digits:
  prices («زیر ۳۰۰ هزار», «بین ۱ تا ۲ میلیون», "under 300k", "over 1.5m", "300 TL altı"; a bare «زیر ۸۰» is thousands of
  toman, in lira as said), an order («ارزان‌ترین», "nearest", "en ucuz"), discounts («تخفیف‌دار», "on sale") — each
  shown as a chip that removes it — and trips («بلیط مشهد» → the travel planner). Words match across languages (pizza
  = پیتزا, kebap = کباب, phone case = قاب گوشی…; Iran's shops are searched in Persian whatever you typed) and with a
  typo from four letters ("piza"). Digikala, Torob, Emalls and Basalam are one tap away for the same words (*Also
  search*) — Digikala refuses servers and other sites' pages alike, so the game links rather than reads it. Recent searches (this device) and a grid view (2 columns on phones, 3–4 on tablets
  and desktops). Both halves — and the 3D city's Places panel — share one filter design (`src/components/game/Filters.tsx`,
  `src/app/filters.css`): a search box, one sideways-scrolling bar of quick chips (open now, deals, ★ 4+, sites in their
  brand colours), and **Filters** opening a panel in place (sort, sites with counts, store types, show only…) with
  "Show n results". Built for 360 px phones first. **Services & shops** (filter → 🛠️) books home services —
  cleaning, repairs, moving, beauty… on [Achareh](https://achareh.co), [Sanjagh](https://sanjagh.pro) and
  [Khedmatazma](https://khedmatazma.com), for your city — and lists the shopping sites (Basalam, Okala,
  [Emalls](https://emalls.ir), [Snapp Shop](https://snapp.shop)…) with what each is for. Every 2D and 3D store card
  also gets the store's Bilbooard / Irangaah pages as links and their phone numbers. **Before any link leaves the
  game** (any site, from the map or the 3D city) a page says where it goes — the site, what it's for, the address and
  whether it's https — with *Stay in the game* / *Open*, and "don't ask again for this site" (this device). Cells are
  cached a day (Okala 6 h, Sheypoor 15 min) in `ExtCache` and in memory; `/api/stores` (`?near=1&sites=`, `?detail=`,
  `?basalam=`, `?city=1`); `BILBOOARD_URL` / `IRANGAAH_URL` / `OKALA_URL` / `NETBARG_URL` / `SHEYPOOR_URL` /
  `BASALAM_URL` (`off` disables), `/api/health?ext=1` checks them. Emalls, Snapp Shop and the three services sites
  publish no data the game can read — they are links. 📢 Divar — each nearby
  neighbourhood pinned on its centre with its latest ads, by category (homes, vehicles, electronics…). **Every ad and
  product opens its own page in the game first** — photos you swipe, the price, and for a Divar ad the whole ad: its
  description, its facts (area, rooms, year, price per metre…), what it has, when it was posted and roughly how far
  (`?divarPost=<token>`, Divar's own post page, 30 min cache); Torob products and Takhfifan deals the same — and only
  its button goes on to divar.ir / torob.com / takhfifan.com. And 🚦 live
  traffic — each chip with how many there are around, and real places narrowed by kind (cafés, pharmacies, banks…).
  The filter opens on one-tap **presets** — Everything, Food & drink, Shopping, Health, Services, Going out, Just the
  game (`src/lib/mapPresets.ts`; the game's markers stay on in each) — then each group folded into one line with how
  many of its layers are on and a switch for the whole group (which groups are open is remembered).
  **One marker for everything** (`src/lib/mapPins.ts`, `src/app/map-pins.css`): every place, store, cinema, deal,
  ad area, game marker, player and bubble is the same disc — one size per zoom level (34 / 28 / 24 px, `--pin`),
  its colour saying what kind of place it is (the filter's chips carry the same colours), an emoji or (up close) the
  store's logo inside, at most one badge (what's off, ⭐, a job, a count) and its name under it. Shape tells the family:
  round = a place, rounded square = a neighbourhood with ads (Divar / Sheypoor), a halo = the game (money, jobs,
  businesses; a gold glow when featured). A marker's HTML depends only on what it is, so it keeps one icon for its
  whole life: whether its name fits is a class toggled on it — nothing is re-inserted, so markers never blink or
  replay their entrance while you pan and zoom; new ones fade in (none with reduced motion); names and badges hide
  during a zoom animation. Grouping: places, cinemas, deals and ad areas are one layer — at city zoom only the game and
  cinemas show (grouped where they'd overlap), at neighbourhood zoom everything groups into bubbles showing their
  most common kind and how many, and at street level nothing groups: one pass over all layers in screen space
  (`declutter.ts`) keeps a gap of about one pin between full markers, turns the rest into small dots on the map's
  canvas (still tappable) — also past a screen's budget of full pins — drops a dot that would sit on another dot or right
  under a pin, stops adding dots past the dot budget, and names at most a few places, only where they have room
  (budgets per screen, pins/dots/names: desktop 120/220/40, phone 44/40/12, lite 32/24/10 — `MARKER_BUDGET`). On a
  phone the HUD is one row (who you are, your money, the inbox): the online count and step counter live in Social and
  Play, and the "ready for you" tray folds to its icon and a count.
  The game's own few (money and jobs, `mapMaxItems`) are ranked from an anchor
  that moves only after a 250 m walk, so they don't reshuffle on every refresh.
- **Visits** — the home page counts its visits (once per browser session, once per network per half hour) and shows
  the total and today's next to the player count (`src/server/visits.ts`, `/api/visits`).
- **Visit analytics** — Admin → *Visits* shows, per Iran-time (Asia/Tehran) day, page visits (home + `/play` game opens),
  unique visitors, unique signed-in players and new players: today's cards, a 30/90/365-day bars-and-lines chart and a
  day-by-day table (`src/components/AdminVisits.tsx`, admin-only `GET /api/admin/visits?days=30|90|365`). Unique visitors
  are rows in `VisitorSeen`, keyed by (day, HMAC of the signed-in user id or of the first-party `sq_vid` cookie under a
  server secret) — no IPs or raw ids are stored and the hash changes daily; rows and counters older than 400 days are
  pruned. `POST /api/visits` takes an optional `{ "path": "home" | "play" }`. Pure rules: `src/lib/visits.ts`.
- **Who's online** — the HUD's 🟢 chip counts everyone online right now; tap it for your online friends (anywhere,
  with their distance) and players within 5 km (`/api/online`). Strangers' distances are measured to their fuzzed spot
  and rounded to 250 m, so moving around can't pin anyone down; no position is ever sent in the list. Each online
  friend has 👀 *Visit* (the map flies to their street in explore mode) and, playing from home, 🚀 *Travel* — you land
  12 m beside them, once every *Travel to a friend* minutes (Admin → Game settings, default 10; `/api/explore`).
- **Walking together** — players within 250 m of you on real GPS (a fix of 150 m or better) are exact and live on both
  maps (every report, ~1 s apart while someone is near), and the slower world list agrees with them, so a friend or a
  stranger walking beside you never jumps to a made-up spot. Further away strangers stay 60–150 m off
  (`src/server/presence.ts`).
- **Explore the map** — ⋯ → 🧭 *Explore the map*, or *Just explore the map* when there's no GPS: the map moves freely and
  Snappfood, Torob, Divar, the real places and players load around the middle of the map instead of around you, with
  quick jumps to big cities and the north (Sari, Babol, Babolsar, Amol, Royan, Nur, Chalus, Nowshahr, Ramsar, Rasht,
  Gorgan), and a «Go to a city…» box over the 400+ towns of the trip planner (`findCities`). Picking things up still
  needs you there; ◎ goes back to you (`src/lib/explore.ts`, `/api/explore`, bar `game/Explore.tsx` in theme colours).
- **The north (shomal)** — city packs for Sari, Babol & Babolsar, Amol, Qaemshahr, Royan / Nur / Izadshahr, Chalus &
  Nowshahr, Ramsar & Tonekabon, Rasht & Anzali and Gorgan (`npm run city:pack -- sari babol amol qaemshahr royan chalus
  ramsar rasht gorgan`). In small towns Snappfood's vendors deliver only a short way, so the map reads the cells around
  you too and reaches 5 km; Divar's small towns (no neighbourhoods) show the nearest three together, even when Divar
  puts a town's centre kilometres off; a city whose centre Divar puts far out (Mashhad's 30 km north) is found by its
  neighbourhoods (`divarCityIn`, lib/localData.ts).
- **Kish Island** — a city pack for the whole island (`npm run city:pack -- kish`: 458 named places, 82 bus stops,
  847 trees in 111 cells, built locally 2026-12-03), a quick jump in explore mode (by the Pardis malls), the island's
  buses 1 and 2 (57 stops, `npm run transit:build -- kish <iran.osm.pbf>`; Kish has no metro, so no Metro sheet) and
  3 cinemas; the trip planner has its guide (412 places), facts and checklist (above).
- **Navigation** — 🧭 *Route* on any place card more than 150 m away draws a driving route (OSRM on OpenStreetMap,
  no key — `OSRM_CAR_URL` for your own server) to it: a blue line, the minutes and distance left and the next turn
  with its arrow and how far to it, worded on the phone in the player's language (`lib/routeSteps.ts`); it re-routes
  when you're 70 m off the line, refreshes every 2 minutes, and ends on arrival. With routing off or unreachable,
  `/api/route` answers 503 and the card keeps its Directions links. (Neshan's metered API is no longer used.)
- **Navigate with…** — 🧭 *Directions* on every place, store, cinema, shop and GPS-game target (also in test mode)
  opens a chooser of real navigation apps (`lib/navApps.ts`, `NavigateWith.tsx`): Android first offers *Any map app*
  (the `geo:` link — Neshan, Balad, Google Maps, Waze on the phone), iPhone Apple Maps, desktop Google Maps; then
  Neshan and Balad (open the place on their map), Google Maps by car or on foot, Waze, Apple Maps and OpenStreetMap
  (route straight away). The app you used last goes to the top; *Copy coordinates* and *Share* are there too.

Plus the original layer: Pokémon-GO-style spawns, GTA-style timed runs, real package deliveries,
location messages, friends/chat/events, an admin panel and SEO/marketing tooling.

## Controls

The 3D city plays with a keyboard (and mouse on foot), a game controller or touch. A controller works on foot, driving
and in arena matches; it writes into the same input state the keyboard and touch controls use (`src/components/drive/gamepad.ts`,
mapping rules in `src/lib/input/gamepad.ts`: radial deadzones, response curves, Xbox / PlayStation / Switch labels
from the pad's id). Plug it in or pair it and press a button; a toast names it and its buttons. It rumbles on crashes,
shots and hits where the browser supports it (Chrome / Edge; Safari has no rumble).

| | Keyboard | Controller | Touch |
|---|---|---|---|
| **Drive** | W/↑ gas · S/↓ brake · A D steer · Space handbrake | left stick steer · R2 gas (analog) · L2 brake / reverse · B/○ handbrake | wheel, buttons or tilt on the left, analog pedals on the right |
| Bigger map · car radio | M · N | — | tap the minimap · 📻 button |
| Horn / camera | H · C | D-pad up (hold) · Y/△ or D-pad left/right | horn and camera buttons |
| Get out / in | F | A/✕ out · Y/△ in (near a car) | HUD button, or the car button in the action arc |
| Menu | on-screen ☰ | Start | on-screen ☰ |
| **Focus** (slow motion) | hold Z, or Q + E together | hold L2 + R2 | FOCUS button (hold) |
| **Nitro** | hold Shift | hold R1 | NITRO button (hold) |
| **On foot** | WASD move · mouse look · Shift sprint · Space jump · C crouch · R reload · Q switch gun · V view · G throw | left stick move · right stick look · R2 fire · L2 aim · A/✕ jump · X/□ reload · B/○ crouch · L3 sprint · L1 dead-eye · R1 throw · D-pad left switch gun, right switch throwable, up view, down plant/defuse | floating stick (under your thumb, push to the edge to sprint) · drag the right half to look · fire and an arc of aim / jump / crouch / reload / switch gun (and "car" only near one) |
| **Dead-eye** (aim in slow motion) | hold Z while aiming | hold L1 while aiming | dead-eye button while aiming |

**Slow motion and nitro** (`src/lib/abilities.ts`): focus eases the world's clock to 0.3x (0.35x for dead-eye) for as
long as its meter lasts (about 6 s, recharging over about 25 s once you let go; an empty meter stays off until it has
recovered a quarter). Steering stays in real time and the tyres grip harder while it's on, the engine pitch drops and
the picture desaturates and vignettes. Nitro has its own meter (4 s, refills in 14 s): more thrust and a 22 % higher top
speed, well inside what the server's position check allows. Positions sent to the server are always real; slow motion
only makes you move less. Both are **off in arena matches and live party games**, where everyone's clock has to agree.

**Touch layout.** The on-foot sticks are tracked by pointer id, so three fingers (stick, look, a button) never steal
each other's events. Drag-to-look speeds up with the flick (up to about 2.2x); with the sights up a quick tap on the
look area fires a shot; holding **Aim** aims while held and a quick tap locks it on. Phones with vibration buzz on
sprint, jump and shots. In the garage (☰ → garage, touch only) there's a **Look sensitivity** slider and a
**Left-handed layout** switch that mirrors the stick, look area and action arc. Colours and sizes of all of it are CSS
variables at the top of `src/app/controls.css` (`--cp-*`, `--ab-*`).

## Run locally

```bash
npm install
docker compose up -d        # local Postgres
cp .env.example .env        # defaults match docker-compose
npx prisma db push          # create tables
npm run db:seed             # demo data (SEED_LAT=.. SEED_LNG=.. to seed near you)
npm run city:pack -- iran   # street detail and real places for the whole country (optional, ~4 min; or one city: tehran)
npm run dev                 # http://localhost:3000
```

**No login:** opening `/play` creates a guest commander automatically (saved in a 1-year cookie);
players can rename their callsign in Profile. To become admin, set `ADMIN_KEY` and open
`/admin?key=<ADMIN_KEY>` once in a browser that has played.

**Test mode (no walking needed):** anyone can tap 🕹️ (or "Test mode — no GPS" when location is off).
Then tap the map to move, and every "Get closer" button becomes **Teleport here**. It's remembered in the
browser until you switch it off. Set `TEST_MODE=off` in production to limit it to admins once the game is live.

**Faster timers for testing:** `GAME_SPEED=600 npm run dev` makes construction and training 600× faster
(ignored in production). Jump straight into a live fight with `/play?match=<id>`.

**Street Arena (live multiplayer):** run the realtime server next to the app and point the app at it:

```bash
npm run rt                                          # ws://localhost:8787 (uses AUTH_SECRET from .env)
NEXT_PUBLIC_RT_URL=ws://localhost:8787 npm run dev  # or put NEXT_PUBLIC_RT_URL in .env
npm run rt:smoke                                    # two scripted players: open-city fight, then a match with bots
npm run rt:sim -- bomb                              # a whole match of bots in simulated time (tdm | ffa | bomb)
```

Without `NEXT_PUBLIC_RT_URL` everything still works over HTTP: other drivers and soldiers through `/api/drive`,
fights in the open city through `/api/drive/arena`, and matches with other players hosted in a player's browser and
relayed through `/api/arena` (slower than the realtime server's 20 Hz, but real multiplayer). On phones far from the
server (Iran ↔ Vercel) each poll is one database round trip (a single SQL statement of CTEs), two polls overlap, and
other players' late corrections are eased in rather than snapped. For the least lag, run the functions and the
database in the region nearest your players: Frankfurt (Vercel `fra1`, Neon `aws-eu-central-1`) is about half the
round trip of the US east coast from Iran. `ARENA_PAID_MIN_S`
(default 60) is how long such a match must run before it pays. The soldier and gun models are generated in Blender from `assets/blender/arena.py`: `npm run assets:arena`
rebuilds `public/models/arena/*.glb` (add `-- preview.png` to render a preview).

**Fast checks:** `npm test` runs the unit tests, the typecheck and the translation check in about a minute.
`npm run test:unit` alone runs `tests/*.test.ts` with Node's own test runner (no browser, no database): opening hours
and name matching (`localData`), map styles (no keyed providers), the 3D city's buildings (materials, balconies,
mosques, a triangle budget) and game balance (guns by range, match prizes, medals, economy defaults).

**End-to-end tests (Playwright):** `npm run test:e2e` starts its own dev server on port 3200 against a separate
`streetquest_e2e` database (create it once: `docker compose exec db createdb -U postgres streetquest_e2e`; override with
`E2E_DATABASE_URL`) and runs two suites:
- `npm run test:e2e:api` — server behaviour: accounts, bans, referrals, admin access, the economy (daily, store, ads,
  selling), base building, claims, lobbies, runs, play-from-home travel, SEO/health/security headers, store data from
  Snappfood / Torob / Divar (served by a stub: menus, hours, reviews, walk-in stores and their catalogs), who's online —
  including double-tap races (two identical requests at once must never charge or pay twice).
- `npm run test:e2e:ui` — the game in a phone-sized Chrome: first visit, GPS on/off, bottom nav, store, double-tap on
  buttons, the marker following GPS. Uses your installed Google Chrome (`PW_CHANNEL=chromium` for Playwright's own).

Older smoke scripts (need the dev server running, ideally with `GAME_SPEED=600`): `npm run test:smoke`,
`npm run test:features` (settings, army delivery, bag multi-sell, goals, store, ads, GPS games, story) and
`npm run test:mp` (lobbies, squad runs, towers shooting players, C4, squads, skirmishes, raider waves, pings).

**Deployed and the store layers are empty?** Open `/api/health?ext=1`: it says whether the server can reach Snappfood,
Torob and Divar. Iranian sites often refuse servers abroad (Snappfood answers Vercel with 403) — run the relay in Iran
(*Deploy → Snappfood from abroad*) and point `SNAPPFOOD_URL` (or `TOROB_URL` / `DIVAR_URL`) at it, or host in Iran.

**Recorded sounds:** the game ships recorded street sounds built from free sources (CC0, public domain and CC BY,
and [fara-download.ir](https://fara-download.ir)'s sound effects — no licence stated, the site allows copying with a
link to the source, so each is credited with its page — all listed in `assets/sound-sources.json` and on `/credits`):
`npm run assets:sounds -- --fetch` downloads them and mixes each take (a crash is several hits layered: metal,
crumple, glass; a honk is cut from a longer recording; the engine starting is the starter cranking and then a rev).
To use your own recordings instead, read on — every street sound is synthesized until it has a recording. The slots
(`src/lib/soundSlots.ts`): `siren` (looped), `crashLight`, `crashHeavy`, `glass`, `horn`, `explosion`, `fire` (looped),
`skid`, `thud`, `city` (street ambience, stereo loop), `carAlarm` (a parked car you hit or shoot), `carLock` (the
remote's chirp as you walk away from your car), `doorOpen` / `doorClose` (getting in and out) and `engineStart`. Put recordings you're licensed to ship — e.g. downloaded with
a [soundsnap.ir](https://soundsnap.ir) subscription (its free previews are watermarked; don't use those) — in
`assets/sounds/<slot>/` (any of wav / mp3 / ogg / flac / aiff / m4a; several files = random variations) and run
`npm run assets:sounds` (needs `ffmpeg`): it trims leading silence, cuts one-shots short, loudness-matches everything
(EBU R128), and writes `public/sounds/<slot>-<n>.mp3` plus `public/sounds/manifest.json` — commit those. `--check`
lists which slots have files and the words to search for. Sources stay out of git (`assets/sounds/` is ignored); a slot
without a file keeps its synth, so nothing goes silent.

**On your phone:** GPS only works on `https://` or `localhost`. Run `npm run tunnel` and open the
`https://….trycloudflare.com` link it prints.

**What people say (Persian and English voices):** the lines are in `src/lib/street/barks.ts` (Tehrani Persian with English
subtitles; women have their own wording of most lines — «وا! یعنی چی؟ نوبت منه!», «سلام عزیزم!»: running from gunfire, the driver whose car you hit, a pedestrian you nearly ran over, a hello in passing, the
police megaphone and orders). They're recorded once, free, and shipped as small files (players download nothing extra). The easy way: with
`npm run dev` running, open `/dev/voices` and press *Make all the voices* — [Piper](https://github.com/rhasspy/piper)
runs in your browser as WebAssembly and saves each line into `assets/voices/raw/` (its runtime and the Persian
models, ~150 MB, come from the dev server — it downloads them once into `assets/voices/lib/`, since the CDNs often cut a
big download off from Iran); then `npm run assets:voices -- --from=assets/voices/raw`. Or record them yourself (or with any
TTS): `assets/voice-lines.tsv` lists every line with its file name, and `npm run assets:voices -- --import=<folder>`
takes those files. Or with the Piper command line: `npm run assets:voices -- --download` (`PIPER=/path/to/piper`), in Piper's Persian
voices — amir (men) and gyro through a megaphone (police) — and, for women, Mycroft Mimic 3's Persian woman's voice
«haaniye» (CC0; Piper has none), run on the same engine at `/dev/voices` (`src/app/dev/voices/haaniye.ts`)
— into `public/sounds/voice/` plus its `manifest.json`; commit those. The models (60 MB each) are downloaded once into
`assets/voices/` (ignored). Without recordings, the server speaks the lines: set `AZURE_SPEECH_KEY` and `AZURE_SPEECH_REGION` (Azure's Persian
neural voices, Farid for men and the police, Dilara for women; the free tier covers every line many times) or
`OPENAI_API_KEY` (gpt-4o-mini-tts told to speak Tehrani Persian). `/api/tts` speaks only the game's own lines, each at
an address with its own hash, and answers with a year-long immutable cache header — Vercel's CDN and every phone keep
it, so each line is made once per voice, ever (`src/server/tts.ts`). With neither, people still talk — a speech
bubble over their head — and a device with its own Persian voice (some Android phones) reads the line aloud.
**English voices** (for players not in Persian; `src/lib/street/voiceLang.ts`): the same lines in their English wording, recorded into
`public/sounds/voice/en/<id>-<voice>.mp3` (the manifest lists both languages; `voices.ts` picks by the player's locale; else the device's English
voice — a woman's for a woman, a man's for men and police, where its name tells —; else the bubble). Persian is unchanged. Exact steps for you
(Claude can't run Piper; you press the button):
1. `npm run assets:voices -- --models` — downloads the models (~60 MB each) and Piper's runtime into `assets/voices/lib/` (ignored), so the dev
   server serves them locally. Optional: the page fetches anything missing itself on first use.
2. `npm run dev`, open `http://localhost:3000/dev/voices`, choose the **English · en** tab, press **Generate all missing** (a progress bar shows;
   ⟳ redoes one line, ▶ plays the raw take, ▶▶ the shipped file to compare). Takes are saved in `assets/voices/raw/en/`.
3. `npm run assets:voices -- --from=assets/voices/raw --lang=en` (needs `ffmpeg`) — trims, levels and, for the police, puts a radio's band on them;
   it rewrites `public/sounds/voice/manifest.json`. Commit `public/sounds/voice/`.

Voices (every MODEL_CARD checked: public domain, CC0 or CC BY only, no NC): men *John* and *Norman* (public domain, LibriVox), women *LJ Speech*
(public domain) and *Alba* (CC BY 4.0, CSTR, University of Edinburgh — credit written into the manifest), police *Bryce* (public domain) through a
radio filter; each line's voice is fixed by its id. Piper itself is MIT. `assets/voice-lines.tsv` also lists the English file names.
**Street scenes:** every half a minute or so, when it's calm, something happens near you (`src/lib/street/scenes.ts`):
two strangers argue over who was first, two friends meet and go for tea, someone talks on the phone, a vendor calls
out (Hafez fortunes, cold water, ice cream), a shared taxi calls its route (Azadi! Vanak, one more!), a bag is
snatched and its owner shouts after the thief — the people stop, turn to each other and say their lines.

## How it works

| Area | Where |
|---|---|
| Smooth driving: the 2D map sleeps under the 3D city (its store layers stop matching stores, the Leaflet map stops re-rendering), the car's position reaches the 2D game every 5 s / 150 m instead of every second, store-name normalisation is cached — measured under 4× CPU throttling: 3.4 → ~31 fps, p90 frame 279 → 33 ms | `src/lib/driveCommit.ts`, `Game.tsx` `mapAsleep`, `GameMap` `asleep`, `localData.ts` `normName` |
| Streets as wide as the map says: mapped `width`/`est_width`, else lanes, else the street's kind (the OSM path; vector tiles go by class) | `src/lib/city.ts` `roadWidthOf` |
| Strategy rules: factions, buildings, power, units, auto-resolved battles (pure, shared client/server) | `src/lib/rts.ts`, `src/app/api/{base,battle}` |
| RPG: classes/attributes/bonus folding, gear rolls, quests, General's Powers (pure) | `src/lib/{hero,gear,quests,powers}.ts`, `src/server/{hero,quests}.ts`, `src/app/api/{hero,powers}` |
| Territory: deterministic outposts per ~900 m cell, only ownership + garrison stored | `src/lib/outposts.ts`, `src/app/api/outposts` |
| Life sim: needs decay computed from a stored snapshot + timestamp, so no background jobs; mood multiplies XP in `grant()` | `src/lib/sims.ts`, `src/server/needs.ts`, `src/app/api/sims` |
| World bosses: deterministic per ~1.3 km region and 2 h window like spawns; only damage is stored. The killing hit pays every contributor | `src/lib/bosses.ts`, `src/server/boss.ts` |
| FPS: the arena is generated from the match seed on every client. Clients POST position + hits ~7×/s; the server owns HP, kills, capture and the result. The first live human is the *host* and runs bot/boss AI; if it goes quiet the next player takes over | `src/lib/arena.ts`, `src/server/match.ts`, `src/components/fps/Fps.tsx` |
| Squad-run lobbies (race / co-op): one lobby per run spawn, state advances whenever a member polls (~1×/s) | `src/lib/lobbies.ts`, `src/server/lobby.ts`, `src/app/api/lobby` |
| Street Empire: pure economy rules shared by client and server; the server settles the stored snapshot to "now" on every request (no background jobs), the client runs the same maths between syncs | `src/lib/idle.ts`, `src/server/empire.ts`, `src/app/api/empire`, `src/components/game/Empire.tsx` |
| Steps: accelerometer pedometer in the browser, batched reports capped by cadence per day, GPS-distance fallback in `/api/loc` | `src/components/game/steps.ts`, `src/lib/steps.ts`, `src/server/steps.ts`, `src/app/api/steps` |
| Art kit: icons as vector shapes + shared gradient materials, one lazily-filled SVG sprite; a MutationObserver swaps emoji text for art without touching React's text nodes | `src/components/art` |
| Tower defense: towers fire when a commander reports their position (`/api/loc` → `takeFire`), HP regenerates from a stored snapshot; raider waves are generated from a seed and fought by a deterministic simulation the server resolves once and clients animate | `src/lib/td.ts`, `src/server/td.ts`, `src/app/api/{towers,waves}` |
| Field armies: squad positions are interpolated from the march (from/to/depart/arrive), arrivals are settled lazily by whoever looks at the map; battles reuse the siege/outpost code with the squad as the attacking force | `src/server/{td,warfare}.ts`, `src/app/api/squads`, `src/components/game/LiveLayer.tsx` |
| Real places & 3D city: OpenStreetMap (Overpass) per ~450 m cell, cached in `CityTile` for a month, never waited on for long (the client draws a generated village meanwhile). `OVERPASS_URL` lists endpoints (`off` disables; admins can upload tiles with `POST /api/city`). Place jobs are deterministic per place and 30-min window, rebuilt from their id to verify | `src/lib/{city,places}.ts`, `src/server/{city,places}.ts`, `/api/{city,places}` |
| Store menus, prices & ads: Snappfood (a cell's whole vendor list — every vendor delivering there, read 400 a page — per ~1 km cell, 12 h; name search 12 h, top 3 hits checked by position; menus 6 h), Torob (search, shop by name / id, a shop's catalog via `shop_id`, 12 h), Divar (cities and neighbourhoods a week, each neighbourhood's latest ads per category 15 min, one ad in full 30 min) and Takhfifan (the nearby map per ~1 km cell 6 h, a store's page + deals and its comments 2 h; neighbourhood-name search as a fallback) cached in `ExtCache`, one fetch per key at a time, stale copy on failure. Menus come from Snappfood's gateway (`apigw.snappfood.ir/menu-read-model/…`, `SNAPPFOOD_API_URL`; its old `details/dynamic` was retired in Nov 2026). None has an official API — `SNAPPFOOD_URL` / `TOROB_URL` / `DIVAR_URL` / `TAKHFIFAN_URL` (`off` disables), admin switch *Menus, prices and ads from Snappfood, Torob and Divar*; *Places on the map* range / most at once | `src/lib/localData.ts`, `src/server/localData.ts`, `/api/local`, `/api/route`, `src/components/game/StoreInfo.tsx`, `GameMap.tsx` |
| 3D drive: three.js, one merged mesh set per tile (toon walls with lit windows, roofs, roads, parks, instanced trees), arcade car physics with building collisions, tiles streamed around the car; the car's position feeds play-from-home travel (server cap `driveSpeedKmh`). Traffic and pedestrians are instanced per model / body part (`fleet3d.ts`, `people.ts`) | `src/components/drive`, `src/lib/{fleet,vehicles}.ts` |
| 3D graphics: `GraphicsEngine` owns the WebGL renderer — tier from `detectTier(caps)` (or the player's pick, `sq_gfx_quality`), dynamic resolution and effect stripping by `Adaptive` (median/p90 frame time per 60 frames, holds when steps don't help), context-loss recovery. High/Ultra render into a half-float 4× MSAA target, then SSAO from the resolved depth (normals rebuilt from depth, no second scene pass, bilateral blur), a 5-mip dual-filter bloom and one final pass (clamped sharpening by render scale — `lib/view.ts` `sharpenFor` —, chromatic aberration, sun shafts and flare, ACES as three.js does it, white balance, saturation, contrast, split toning, optional 3D LUT, vignette, grain). Before it, on `ssr` tiers: screen-space reflections (materials write 1 − mirror into the HDR target's alpha via `shaders.ts` `mirrored`; a 22-step growing ray march with 4 refinement steps, premultiplied by confidence × Fresnel, then a 3×3 tent composite). On `cinematic` tiers: depth-reprojected camera motion blur (8 taps, near pixels masked out) and ¼-size sun shafts (sky mask + two radial blurs); after it, on the light pipeline (medium), FXAA. Colours meant for the screen as-is (fog, night gradient sky, horizon mountains) go through the exact ACES inverse so both paths look alike. Materials are patched per tier (`patchShader`): façade relief/roughness/metal arrays and interior-mapped rooms behind the glass, world-planar asphalt and slabs with wetness and puddles, worn road paint, stain decals that leave the HDR alpha (mirror) alone, wind, lamp pools that fade near the real lights; car paint/glass/trim/wheels (`carLook.ts`, applied inside fleetDamage's `withDents` wrapper); time of day from the solar position (`daylight.ts`), the sky's environment map re-rendered only when it visibly changes. Shaders never stall a frame: `warmup.ts` ShaderGate looks over the scene right before it's drawn (with the HDR target bound) and builds a new material's program in the background (KHR_parallel_shader_compile), holding that mesh back (layer mask 0) for the frame or two it takes; your own car's new model is readied off screen before it's swapped in. Tile bounding spheres are measured in the build worker, the horizon mountains retry failed elevation tiles once a minute (not every frame), and traffic/people re-read the streets only between tile batches, on separate frames | `src/components/drive/graphics/{engine,quality,caps,post,shaders,surfaces,weather}.ts`, `src/lib/daylight.ts` |
| Storefronts & cinema billboards in the 3D city: every store gets a lit sign — all signs in ONE texture atlas drawn by ONE instanced mesh (a per-instance atlas window and lamp level via `patchShader`; the real name in the Persian font, shaped right-to-left by the canvas; text only within ~80 m, farther signs are a coloured bar), tinted by one of 12 kinds (`storeKind` folds OSM classes, place categories, Snappfood kinds and the Persian name into restaurant/fast food/café/bakery/sweets/market/produce/butcher/pharmacy/fashion/tech/general). The nearest fronts are dressed (striped awning, display window that glows at night or a rolled shutter when shut by the store's real hours — else the kind's typical hours —, crates, menu board, neon cup, clothes rail, screen) with steam over food places, stuttering neon and the pharmacy's turning cross; counts capped per tier (`storefrontCap`; lite/low have no or few steam puffs). Slow down by one and the chip under the street name reads its Snappfood/Torob/Takhfifan data (one `/api/local` request, shared with the sheet via `useLocal`'s 60 s cache; only after 0.7 s by a store), a floating panel pops up by its door (rating, open now, deal, first menu lines; reduced-motion aware) and its sign gets the logo and a deal tag; tap the sign or chip for the sheet (photo carousel, hours, deals, full menu/reviews/info with toman prices, order links). Cinemas get a roadside billboard (truss, catwalk, flood lamps; chasing marquee bulbs; posters cross-fading every ~6 s with that film's next sessions — time, hall, toman — beside them; lit at night with a pool of light on the pavement); tapping it opens the cinema card with the tickets link | `src/components/drive/{storefronts,StoreCard,cinemaBoards}.ts(x)`, `src/lib/{storeKinds,cinemaBoard}.ts`, `src/app/storefront.css` |
| Street Arena without the realtime server: the host's browser runs the hub; players poll `/api/arena` (two requests in flight, a poll every 150 ms; each poll one SQL statement): their trail (last ~0.7 s of samples, lat/lng on the host's clock) is written to `ArenaPeer` and read by everyone, the referee's messages wait in `ArenaMsg` until acknowledged, the host's snapshots (bots, health, teams) sit on `ArenaRoom`. Party members see each other on the realtime server too (a pair counts when both list each other) | `src/lib/arena/relay.ts`, `src/components/arena/{relay,rt}.ts`, `src/server/arenaRelay.ts` |
| Street Arena: a separate Node WebSocket server (`realtime/`) holds everyone in memory — no database. The app signs a 10-min ticket (`/api/rt/ticket`: who you are, friends, virtual or real GPS); results come back HMAC-signed (`/api/rt/result`, paid once per match, daily cap). Binary state 20×/s each way, positions in each client's own local metres, interest management (600 m, same privacy rules as the HTTP presence). Hits: the client draws them at once, the server referees with lag compensation (targets rewound ≤ 350 ms), fire-rate/ammo/range checks and, in matches, line of sight through the real buildings (the host's client sends the arena's streets and footprints). Bots walk a street graph built from the same map | `realtime/`, `src/lib/arena`, `src/components/arena`, `/api/rt` |
| Social: posts/follows/likes/comments; game-made posts store a translatable template so each reader sees their language; photos at `/post-img/<id>` | `src/server/social.ts`, `/api/social`, `src/components/game/Social.tsx` |
| Businesses: claim on the spot (≤150 m), campaigns limited by plan, check-in ≤80 m, 6-char coupon codes redeemed once by the owner; plans paid through the same Stripe Checkout + webhook as gems (`biz:<plan>:<id>` purchases) | `src/lib/business.ts`, `src/server/business.ts`, `/api/business`, `src/components/game/Business.tsx` |
| Spawns: deterministic per ~450 m cell and 20-min window, so everyone sees the same world with zero storage; the server rebuilds a spawn from its id to verify claims | `src/lib/spawns.ts` |
| Time of day: local *solar* time decides night/dawn/day/dusk items and golden-hour 2× XP anywhere on Earth; daily streaks reset at the player's own midnight | `src/lib/geo.ts`, `src/lib/progression.ts` |
| Anti-cheat: claims use the server's trusted position, GPS jumps faster than 250 km/h are rejected | `src/app/api/loc`, `src/server/rewards.ts` |
| Live layer (serverless-friendly): position + presence via `/api/loc`, notifications + unread via `/api/sync` (every 4 s in use, 12 s after 2 idle minutes, jittered, paused in a hidden tab, at once on return; its queries run in one round trip, and `Message(createdAt)` / `EventParticipant(userId)` indexes keep each poll to the last seconds — run `npm run db:push` after pulling), chat polled every 3 s. "Online" = pinged in the last 90 s | `src/server/hub.ts`, `src/app/api/{loc,sync,chat}` |
| Deliveries: coins in escrow → courier accepts → GPS check-in at pickup → handover code at drop-off | `src/app/api/deliveries` |
| Live settings: every tunable has a default in `lib/settings.ts`; admin overrides are stored in `GameConfig`, loaded per server instance (15 s cache) and sent to clients with `/api/me`; `applyConfig()` updates the rule constants and catalog stats in place on both sides | `src/lib/{settings,config}.ts`, `src/server/settings.ts` |
| Goals: game events (every `questEvent`) feed per-user, per-faction and world counters per week | `src/server/goals.ts`, `/api/goals` |
| GPS games & story: targets generated server-side around the trusted position; hidden spots never sent to the client | `src/lib/story.ts`, `src/server/gpsgames.ts`, `/api/gpsgame` |
| Store, sponsor spots: Stripe Checkout over REST (no SDK), credited once per session by webhook or on return | `src/server/{store,ads}.ts`, `/api/{store,ads}` |
| Admin: KPIs, 7-day funnel, players (ban/role/gift), sponsored mission drops, banners, live push, moderation, UTM link builder | `/admin` |
| SEO: SSR landing with VideoGame + FAQ JSON-LD, public event pages with Event JSON-LD, sitemap, robots, OG image, PWA manifest | `src/app` |
| Marketing: `?ref=` referrals (+150 coins each), UTM attribution stored when the guest account is created, first-party page-view/share tracking | `src/middleware.ts`, `/api/track` |

## Deploy

### Cloudflare (production)

StreetQuest runs on Cloudflare Workers at `https://streetquest.remixt.app`. Every push to `main` runs the
`Deploy to Cloudflare` GitHub Action (tests → build → deploy → smoke test). See `CLOUDFLARE.md` for the
architecture, required GitHub secrets, manual commands and the realtime server's `APP_URL` step.

Two Cloudflare rules the app follows: a Worker can't `fetch()` a bare IP address (error 1003), so a relay at
`http://<a.b.c.d>:8790/<key>` is reached as `http://<a-b-c-d>.sslip.io:8790/<key>` (`reachable()` in
`src/lib/relayUrl.ts` does it on Workers; set the secret in that form anyway); and Cloudflare's addresses are
abroad, so Iranian sites that refuse foreign servers (Snappfood, Torob 490 "are you a robot?") go through the relay —
`RELAY_FOR=all` on the Worker. The player's address is `cf-connecting-ip` and the country `cf-ipcountry`
(`src/lib/clientIp.ts`; a forged `x-forwarded-for` no longer beats them), and the rough IP location for the map comes
from `request.cf` (`src/server/geoip.ts`).

### One server (Docker) — everything in one place, e.g. a cheap Arvan cloud server

The cheapest way to run all of it: one Linux server, one Docker stack (`docker/compose.yml`). No Cloudflare, Neon,
relay or front door needed — on a server inside Iran the Iranian sites answer directly (leave `RELAY_URL` unset) and
players in Iran reach it without a VPN.

| Container | What |
|---|---|
| `app` | the Next.js standalone server (`Dockerfile`); syncs the schema at start (`docker/start.sh`) |
| `rt` | Street Arena realtime (`realtime/`, bundled), at `wss://<domain>/rt` |
| `cron` | the daily `/api/cron/cleanup` at 04:00 UTC, the hourly travel warm-up `/api/cron/warm` and ticket reminders `/api/cron/tickets` every 5 minutes (`docker/cron.mjs`) |
| `db` + `backup` | Postgres 16; a gzipped dump every night in `~/streetquest/backups` on the server, the last 7 kept |
| `caddy` | HTTPS with a free Let's Encrypt certificate, files uploaded from Admin (`/uploads/*`), ports 80/443 |
| `turn` | coturn, the relay video calls and video chat need between phones on mobile data: 3478 UDP+TCP and UDP 49160–49260 |

1. Arvan panel → Cloud Server → the smallest plan with **2 GB RAM** (1–2 vCPU, 25 GB disk, Ubuntu 24.04), a
   public IP; in its firewall/security group open **22, 80, 443**, and for video calls **3478 (UDP and TCP)** and
   **UDP 49160–49260**. (1 GB works for a few players; the installer adds 2 GB swap
   under 3 GB of RAM.) The image is built on your Mac or in GitHub Actions, never on the server.
2. Your `.env`: `SERVER_SSH=root@<ip>` + `SERVER_SSH_KEY_FILE=<path to the .pem Arvan gave you>` (or `SERVER_SSH_PASSWORD` if it only takes a password; needs `expect`).
3. `npm run server:deploy` — the first run makes `.env.server` (gitignored) with fresh secrets and the address
   `https://<ip-with-dashes>.sslip.io` (or set `SERVER_DOMAIN`, pointing its DNS A record at the server first). Add your
   other production keys to `.env.server` (Stripe, map tiles, VAPID, AI…, see `.env.example`) and run it again after
   any change. It builds the image for linux/amd64, copies it over SSH (Docker Hub and GHCR refuse Iran, so nothing is
   pulled there), installs Docker from the Ubuntu mirror on the first run and starts the stack.
   **A server in Iran:** Let's Encrypt checks the domain by calling the server from abroad, and Iran drops that
   traffic (so does GitHub's) — the sslip.io address never gets a certificate. Use a domain on Cloudflare DNS instead:
   an A record to the server (DNS only, grey cloud), `SERVER_DOMAIN` (+ `SITE_DOMAIN`/URLs in `.env.server`), and in
   `.env.server` `CADDY_TLS=cloudflare` + `CF_DNS_API_TOKEN` (Cloudflare → My Profile → API Tokens → "Edit zone DNS"
   for that zone). Caddy (built with the Cloudflare DNS plugin, `docker/caddy.Dockerfile`) then proves the domain
   with a TXT record and renews by itself. The deploy checks HTTPS on the server itself. `npm run server:dns` (CI runs
   it on every deploy with `CF_DNS_API_TOKEN`, else `CLOUDFLARE_API_TOKEN`) makes that A record, detaching the name
   from a Worker that holds it. Since 2026-11-28 streetquest.remixt.app is served this way from Arvan, and
   "Deploy to Cloudflare" runs only by hand.
4. Automatic: GitHub secrets `SERVER_SSH`, `SERVER_ENV` (= `.env.server`) and `SERVER_SSH_KEY` or `SERVER_SSH_PASSWORD`
   — then every push to `main` runs `Deploy to the server` (`.github/workflows/deploy-server.yml`).

**Video calls need no setup here:** the deploy derives `TURN_SECRET` from `AUTH_SECRET` (or takes yours from
`.env.server`), the installer finds the server's public address (`TURN_EXTERNAL_IP`) and opens the ports in ufw,
and the app hands each phone day-long credentials for `turn:<SITE_DOMAIN>:3478` (`lib/turnCreds.ts`; `TURN_HOST`
to use another name, `TURN_TLS=1` if you give coturn a certificate on 5349). The relay never forwards into private
networks. Check: `/api/health` shows TURN configured; `docker compose logs turn` shows sessions when people call.
A cloud firewall (Arvan's security group) still has to allow the ports above.

Moving the data from Neon: `pg_dump "<neon direct url>" | gzip > neon.sql.gz`, copy it over, then
`gunzip -c neon.sql.gz | docker compose exec -T db psql -U streetquest streetquest` in `~/streetquest`. Logs:
`docker compose logs -f app`. Without Cloudflare the country comes from the server (`SITE_COUNTRY`, default `IR`).

### Supermarket marketplace on the same server

The online part of [Supermarket](https://github.com/AliTaheriMotlagh/supermarket) (its marketplace server,
`src/market`: shops, cart, orders, payment returns and the customers' online receipts at `/r/…`) runs on this
server as its own Docker stack in `~/market` (`docker/market/`), with its own Postgres and nightly backups in
`~/market/backups` (last 14). The game's Caddy serves it: Caddy is also on the shared `edge` network and imports
`~/streetquest/sites/*.caddy`, where the marketplace's deploy writes `market.caddy`. A site file Caddy refuses is
taken back at once, so the game's site is never affected.

- **Automatic:** `.github/workflows/deploy-market.yml` checks out supermarket's `main`, builds it here
  (`docker/market/Dockerfile`), copies it over SSH and starts it (`scripts/market-deploy.sh`,
  `docker/market/install.sh`). It runs when these files change, after every game deploy, every hour (only works
  when supermarket's `main` has a new commit) and by hand (any branch or commit, or forced). It uses the game's
  deploy secrets.
- **Address:** `https://market.remixt.app` (repository variable `MARKET_DOMAIN` for another one). `scripts/market-dns.sh`
  adds its A record (DNS only) with the same Cloudflare token; it only adds, and stops if the name already points
  elsewhere. The certificate comes through Cloudflare DNS like the game's.
- **Settings:** `~/market/.env` on the server, made on the first deploy and kept (the database password lives
  there). The operator's `/admin` password is the game's `ADMIN_KEY` on the first deploy, unless the secret
  `MARKET_ADMIN_PASSWORD` is set (it then replaces it on every deploy). The secret `MARKET_ENV` adds lines:
  `MARKET_NAME`, and `KAVENEGAR_API_KEY` + `KAVENEGAR_TEMPLATE` for customers' SMS login codes (without them the
  codes only appear in `docker compose logs market`).
- **By hand:** `MARKET_SRC=../supermarket bash scripts/market-deploy.sh` (same `.env` as `server:deploy`; `FORCE=1`
  redeploys the same revision). Logs: `cd ~/market && docker compose logs -f market`.
- **The seller's site** (supermarket's `src/hub`: buyers download the app with their phone number and an SMS code,
  the seller gives credit at `/admin`) runs in the same stack as the service `hub`, from the same image, with its
  own database `hub` on the same Postgres (made on the first deploy, dumped every night beside the marketplace's).
  Address: `https://supermarket.remixt.app` (variable `HUB_DOMAIN`; empty turns it off), added to Cloudflare and to
  Caddy the same careful way, in the same `market.caddy`. Its installers are supermarket's latest release: the deploy
  reads its `release.json` and copies the installers it names to `~/market/releases` only when the server has
  another version. `/admin` password: the secret `HUB_ADMIN_PASSWORD`, else the marketplace operator's. Its SMS
  codes use the same `KAVENEGAR_*` from `MARKET_ENV`. Logs: `docker compose logs -f hub`.

### Players in Iran without a VPN: the front door
Iranian mobile and home lines throttle or cut Cloudflare's addresses on and off — then the game only opens with a VPN.
`front/front.mjs` (no dependencies, any Node 18+) puts the whole site at an address inside Iran,
`https://<box-ip-with-dashes>.sslip.io:8443` on the relay box, and passes every request to the real site over the
datacenter's own international link:

- HTTPS + HTTP/2 with the realtime server's sslip.io certificate (re-read when it renews), port 8443;
- the build files (`/_next/static`, immutable 3D models) are kept on the box's disk (1 GB, oldest-used out first), so
  after the first player they load from Iran and never cross the border again; pages and `/api` are never kept;
- the player's address goes to the app as `x-front-ip` with the shared `FRONT_KEY` in `x-front-key` — the app believes
  it only with that key (`src/lib/clientIp.ts`), else every player would look like one address (guest sign-ups are
  capped per address); a player can't forge it (the front door drops incoming `x-front-*`, `cf-*`, `x-forwarded-*`);
- redirects and cookies are rewritten to the front door's address; Cloudflare's `Alt-Svc` (it would send browsers to
  port 443 on the box — another app's), HSTS and NEL are dropped; every answer is `noindex` (search engines keep the
  real domain); when the site can't be reached it shows a short Persian/English "try again" page.

Deploy: `npm run rt:deploy` first (the certificate), then `npm run front:deploy` (`scripts/front-deploy.sh` →
`front/install.sh`: service `streetquest-front`, its own user, 200 MB / half a CPU, low priority; it records the box's
other ports and what 80/443 answer and rolls back if anything changed). The first run makes `FRONT_KEY` in `.env`; give
the Worker the same one: `npx wrangler secret put FRONT_KEY --name streetquest`. Check:
`curl https://<box>.sslip.io:8443/__front/health`. Players sign in separately on each address (cookies are per
address). Test `tests/front.test.ts`.

### Vercel (legacy)
1. Push this repo to GitHub, then on vercel.com: **Add New → Project → import the repo**.
2. In the project: **Storage → Create Database → Neon (Postgres)** and connect it. That sets
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` automatically.
3. **Settings → Environment Variables**: add `AUTH_SECRET` (`openssl rand -base64 32`),
   `NEXT_PUBLIC_SITE_URL` (e.g. `https://your-app.vercel.app`) and `ADMIN_KEY` (any long secret).
4. **Deployments → Redeploy**. Every build runs `scripts/db-sync.mjs`, which creates/updates the tables
   (and fails the build with a clear message if no database is connected).
5. Open `https://your-app.vercel.app/api/health` — it says exactly what's missing if anything is wrong.

### Render
1. Push to GitHub, then on render.com: **New → Blueprint** and pick the repo. `render.yaml` creates
   the web service + Postgres and generates `AUTH_SECRET`.
2. Set `NEXT_PUBLIC_SITE_URL` to your `https://….onrender.com` URL when prompted.
3. The blueprint also creates `streetquest-realtime` (Street Arena). Set its `APP_URL` to the web app's URL and
   `RT_ORIGINS` to the same origin, and set the web app's `NEXT_PUBLIC_RT_URL` to `wss://<realtime-service>.onrender.com`,
   then redeploy the web app (NEXT_PUBLIC_ values are baked in at build time). It shares the web app's `AUTH_SECRET`.
4. Note: free web services sleep after 15 min idle (slow first load) — use a paid instance for the realtime server, or
   players wait for it to wake — and free Postgres expires after 30 days.

**On Vercel**, the app can't hold WebSockets: run `npm run rt` anywhere that can (Render, Fly.io, Railway, a VPS) with
`AUTH_SECRET` (same as the app), `APP_URL` and `RT_ORIGINS`, and set `NEXT_PUBLIC_RT_URL` on Vercel.

After the first deploy, play once, then open `/admin?key=<ADMIN_KEY>` to make yourself admin.
Don't run the demo seed in production.

### Is every source answering? `npm run sources:check`
One request per outside source through the running app, as a guest (`scripts/sources-check.ts`): Snappfood, Divar,
Takhfifan, Torob, product search, Irangaah, Okala, Netbarg, Bilbooard, Sheypoor, Basalam, cinemas, flights/trains/
buses, Jabama stays, Jajiga, Jabama Events, kish-takhfif and Kish's food — how many came back and how long it took.
`npm run sources:check` asks prod; `npm run sources:check -- http://localhost:3000` a local server. It exits 1 when a
source is empty, except the two known ones (Torob refuses datacenter addresses; Bilbooard answers 403 everywhere).
`/api/health?ext=1` is the server's own quicker probe of the store sites.

### Sites that refuse the server: the egress Worker abroad
The one server is in an Iranian datacenter, and a few sites drop that address range — cinematicket.org gives the Arvan
box no TCP connection at all while it answers from abroad. `relay/egress/worker.mjs` is a small Cloudflare Worker that
asks those sites from abroad: the same address shape as the relay's generic route (`/<EGRESS_KEY>/https/<host>/<path>`),
a wrong key is a 404, only the hosts in `EGRESS_HOSTS` (`relay/egress/wrangler.jsonc`, today `cinematicket.org`), no
cookies or authorization passed on, answers never cached (`tests/egress.test.ts`).
1. `npx wrangler login` once, then `npm run egress:deploy` — it makes `EGRESS_KEY` (saved in `.env`), deploys the
   Worker `streetquest-egress`, sets its secret, checks cinematicket through it and prints the line to use.
2. Put `CINEMATICKET_URL=https://streetquest-egress.<account>.workers.dev/<EGRESS_KEY>/https/cinematicket.org/api/v1`
   in `.env.server`, update the GitHub secret (`gh secret set SERVER_ENV < .env.server`) and push (or edit
   `~/streetquest/.env` on the box and `docker compose up -d app cron`). `npm run sources:check` → «Cinemas» shows 40.
A site that starts refusing the server later: add its host to `EGRESS_HOSTS`, redeploy the Worker, set its `*_URL`.

### Iranian sites from abroad: the relay (ArvanCloud)
Snappfood refuses servers outside Iran: on Vercel the map shows no restaurants and no menus, and `/api/health?ext=1`
says `snappfood (403)`. Browsers can't read it either (it only allows its own sites). `relay/relay.mjs` is a small
relay with no dependencies (any Node 18+) that runs on a server in Iran; the app reads Snappfood through it.
1. In the ArvanCloud panel, create a **Cloud Server** in an Iranian region with **Ubuntu 24.04** (the smallest size is
   plenty) and make sure port 80 is open in its security group.
2. From the repo: `scp relay/relay.mjs relay/install.sh <user>@<server-ip>:` then
   `ssh -t <user>@<server-ip> sudo bash install.sh`. It installs Node from Ubuntu's mirror, runs the relay as a service
   on port 80 with a random key (kept in `/etc/streetquest-relay.env`), checks that Snappfood answers the server
   (`200 = good`) and prints the `RELAY_URL` to use. Run it again to update the relay; the key stays. Or, once
   `RELAY_SSH=<user>@<server-ip>` is in your local `.env`, `npm run relay:deploy` does all of it
   (`scripts/relay-deploy.sh`: your SSH key, or `RELAY_SSH_PASSWORD` in `.env` typed at the prompts by `expect`).
3. HTTPS (recommended — the key is part of the URL): put a (sub)domain on **ArvanCloud CDN** with an A record to the
   server, going through the CDN with HTTPS on. The relay marks every answer `no-store`, so the CDN doesn't cache them.
4. On the app (Cloudflare: `npx wrangler secret put RELAY_URL --name streetquest`; Vercel: `vercel env add RELAY_URL
   production`) = `https://<domain>/<key>` or the `http://<a-b-c-d>.sslip.io:<port>/<key>` the script printed (Cloudflare
   Workers can't reach a bare IP), then redeploy. `/api/health?ext=1` should say `snappfood` `200`. (An older `SNAPPFOOD_URL=…/<key>/snappfood`
   keeps working and wins over `RELAY_URL` for Snappfood.)

Since **relay v2** it is generic, so new features never need it redeployed: `/<key>/https/<host>/<path>` reaches any
public HTTPS site (the app builds these from `RELAY_URL`, `src/lib/relayUrl.ts`), and the named addresses
(`/<key>/snappfood`, `/torob`, `/divar`, `/takhfifan`, `/balad`, `/baladpoi`, `/cinematicket`) forward any path. Which
sites go through it is `RELAY_FOR` on the app (default `snappfood`; e.g. `snappfood,torob,divar`, or `all`) — a site
that starts refusing Vercel is one env change. It is still not an open proxy: a wrong key is a 404; it never connects to
a private, loopback or link-local address (checked after DNS and pinned, so the other services on the server stay out of
reach); `RELAY_HOSTS` on the server can narrow the generic route to a list of domains; it passes the app's User-Agent,
Accept*, Content-Type and Referer/Origin and nothing about the player (no cookies, authorization or forwarded-for — a
header a site needs is sent as `x-relay-<name>` and passed on as `<name>`); bodies up to 1 MB; cookies are dropped,
answers are `no-store`, redirects aren't followed, and no query string (positions) is logged. `GET /health` says its
`version`. Tests `tests/relay.test.ts`, `tests/relayUrl.test.ts`.

### Street Arena realtime server on the relay box

Matches and the 3D city's live players over a WebSocket instead of the database relay (`npm run rt`
anywhere that keeps a socket open; Vercel can't). `npm run rt:deploy` bundles `realtime/server.ts` into one
file and installs it on the relay box with `realtime/install.sh`, which only adds to the box:

- service `streetquest-rt` on port 8791 as its own user, capped at 300 MB and half a CPU, lowest priority,
  first to be killed if memory runs out; the install records what else listens and what ports 80/443 answer,
  and rolls itself back if anything changed;
- TLS (an https page may only open `wss://`) with no domain: the name is `<box-ip>.sslip.io`, and sslip.io
  delegates `_acme-challenge.<box-ip>.sslip.io` to that IP — so for the minute a certificate is issued, the box
  answers Let's Encrypt's DNS question itself (`realtime/acme-answer.mjs` on port 53, only that one name;
  ports 80/443 stay the other app's). Free dynamic-DNS names (DuckDNS, dynv6, all of Dynu's free domains,
  mooo.com) are DNS-filtered in Iran; a real domain works too (`RT_DNS=acmedns|desec|dynu`, see `.env.example`). Renewed by the daily timer `streetquest-rt-renew`; the server reloads it without dropping matches.

Needs in `.env`: `RT_SECRET` (`openssl rand -hex 32`) and `RELAY_SSH`. Then on
Vercel (production): `RT_URL=wss://<box-ip-with-dashes>.sslip.io:8791` and the same `RT_SECRET`, and redeploy. A browser
that can't open the socket twice in a row (8 s each) plays on through the database relay, as without `RT_URL`.
Live since 2026-11-15: `RT_URL=wss://37-32-28-215.sslip.io:8791`. Check: `curl https://37-32-28-215.sslip.io:8791/health`; remove: `systemctl disable --now streetquest-rt streetquest-rt-renew.timer`.

### Product models (photo → 3D on GitHub Actions)

1. Make a token: `openssl rand -hex 24`. Put it on the server as `PRODUCT3D_TOKEN` (`npx wrangler secret put
   PRODUCT3D_TOKEN --name streetquest`) and on GitHub as the secret `PRODUCT3D_TOKEN` (`gh secret set PRODUCT3D_TOKEN`).
2. GitHub variable `PRODUCT3D_APP_URL` = the game's https address (`gh variable set PRODUCT3D_APP_URL`); optional
   `P3D_CONTACT` (a URL or e-mail for Wikimedia's User-Agent rule).
   **Server in Iran (the one-server setup on Arvan):** Iran drops HTTPS from abroad, so the runner reaches the server
   through an SSH tunnel (`scripts/product3d/tunnel.sh`) with the deploy's own secrets `SERVER_SSH` + `SERVER_SSH_KEY`
   — nothing else to set; the app, the database and the finished models all stay on the server (`uploads` volume,
   served by Caddy), GitHub only lends the CPU (the server's 2 GB can't run the LLM and TripoSR).
3. Optional, to start it from Admin → Product models: `GITHUB_DISPATCH_TOKEN` (a fine-grained token with Actions:
   write on this repo) and `GITHUB_REPO` (`owner/name`) on the server.
4. Actions → product3d → Run workflow (or wait for the schedule). The step summary of each shard lists what it made.
   On a Mac: `npm run product3d:setup` once (~2.5 GB in `~/.cache/streetquest-3d`), then `APP_URL=… PRODUCT3D_TOKEN=…
   npm run product3d`.

## Production checklist

- **Installable app & offline:** `/sw.js` (service worker) caches the app, map tiles you've seen and your last game
  state, so the game opens offline. It also keeps the heavy files on the phone so a launch never downloads them again:
  fonts, the arena's 3D models and the 3D decoder (fetched in the background on install and every launch), the whole
  game when the 3D city first opens — **"Downloading the game · 4.2 of 12 MB · 1.3 MB/s · 9 s left"** on the loading
  screen: every model, sound and the player's language's voices (`/api/game-files` lists them at build time;
  `game/downloader.ts`, rules `lib/gameDownload.ts`), three at a time into the worker's caches, only what's missing,
  not by itself on a data-saving or 2G/3G connection (Settings → *Game files on this phone* → Download), and the
  3D city's street maps you've driven through (vector tiles a week, city-pack detail a day). The app asks the browser
  for persistent storage so Android doesn't clear it when space runs low. Every deploy gets a new version id, and
  players see "New version ready → Update". *Later* keeps the bar away for 6 hours (across reloads), and an update
  that couldn't take over (the old version kept the page busy) isn't offered again in a loop: it waits 30 min, then
  longer each time, and the new version takes over by itself the next time the app is opened (`lib/updatePrompt.ts`). Offline, every message is in the player's language: the worker's
  "offline" answer is shown as the app's own translation (`x-offline`), and picking another language re-fetches the
  offline page and the game shell it keeps.
  A long-press on the installed icon offers shortcuts: Play, Story missions (`/play?panel=play`) and Drive the 3D city
  (`/play?drive=1`, straight into the car once there's a position to start from).
- **Push notifications:** set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT`
  (`npx web-push generate-vapid-keys`). Every in-game notification is also pushed to the phone when the player isn't
  in the app; Admin → Campaigns → live push can send to everyone. iPhone needs the app added to the Home Screen
  (iOS 16.4+).

- **Real ads (Google AdSense):** sign up at adsense.google.com with your production domain, then apply for
  **H5 Games Ads** (AdSense → Ads → By site → H5 games). Set `ADSENSE_CLIENT="ca-pub-…"` and redeploy: `/ads.txt`
  is served automatically and the store's *Free gems* button plays a Google rewarded video first. Where Google has no
  ad (Iran and other sanctioned countries, ad blockers, frequency caps) players get your sponsor spot instead, so the
  button always works. `ADSENSE_TEST=on` shows Google's test ads while you try it. Admin → Game settings → Store & ads
  → *Google video ads on* switches it live; views are counted as "Google video ads" in Admin → Revenue.

- **City packs (3D street detail and real places):** `npm run city:pack:prod -- iran` (the whole country — every town
  and the roads between them, ~118k places in ~35k cells, ~4 min to read; or single cities: `tehran karaj mashhad
  isfahan shiraz tabriz`) reads production settings from `.env.prod` (a copy of `.env` with the production
  `DATABASE_URL` and `DATABASE_URL_UNPOOLED`; git-ignored — keep `.env` on your local database; its values win over
  `.env`, and the first line printed is the database it writes to) and Geofabrik's daily Iran extract and stores every mapped tree, traffic
  light, crossing, bus stop, bench, fountain and sports pitch per cell (`CityDetail`), and every named restaurant, café,
  shop and park (`CityTile.pois`) — without it, places only arrive with an Overpass tile, which is often busy. `--top 3` builds the three places with the most
  active players (any country — the right extract is found automatically), `--list` shows what's built and where
  players are. Re-run weekly to pick up map edits.
- **Live traffic:** comes from players' real GPS only (shown only where 2+ players drove in the last 15 min, so
  nobody's own trip shows). There is no free live-traffic API that covers Iran; Neshan's metered one is no longer used.
  The 2D map draws it as short dashes per direction (green → dark red by speed), refreshed every minute.
  AI cars drive the real streets at those speeds and stop at the traffic lights, which run one 40 s cycle on the
  clock (north–south first) so every player sees the same lights.
- **Mountain skyline:** `/api/dem` proxies Terrarium elevation tiles (AWS open terrain data, cached for a month;
  `DEM_TILE_URL` to use another source) for the real mountains on the horizon — Alborz, Tochal and Damavand from
  Tehran. The streets themselves are still flat.
- `/api/health` must say `"ok": true`.
- Set `CRON_SECRET` on Vercel — `vercel.json` schedules `/api/cron/cleanup` daily (prunes old notifications,
  lobbies, pings, waves, matches and superweapon launches; refunds expired bounties).
- Use a **pooled** database URL for `DATABASE_URL` when you have one; on Vercel the app also caps each
  instance at 1 connection (`DB_CONNECTION_LIMIT`) so a direct URL doesn't run out of connections.
- `NEXT_PUBLIC_SITE_URL` falls back to Vercel's production domain, but set it if you use a custom domain.
- Security headers (HSTS, nosniff, frame, referrer, permissions) and `no-store` on the API are set in
  `next.config.ts`. Client crashes show a recover screen and are recorded as `client_error` metrics.

## Before going big

- Real places / 3D city: public Overpass servers are slow and rate-limited. Tiles are cached a month per cell, but at
  scale run your own Overpass and point `OVERPASS_URL` at it. City packs cover places in the packed cities meanwhile.
- Store menus and ads: Snappfood, Torob and Divar are read through their unofficial web APIs, which can change or
  block servers outside Iran without notice — store cards then simply show no menu, and the map no vendors or ads.
  Check `/api/local?near=1&lat=35.7&lng=51.4` and `/api/local?divar=1&lat=35.7&lng=51.4` from the production server
  after deploying. Re-run the city packs (`npm run city:pack:prod -- iran`)
  so production places carry their contacts.
- Map tiles go through our own server (`/api/tile/<source>/<z>/<x>/<y>.png`, `lib/tileProxy.ts`): it fetches each
  keyless provider's tile once (OSM, OSM Germany/France, HOT, CyclOSM, OpenTopoMap, OpenRailwayMap) and keeps it 30
  days on disk (`TILE_CACHE_DIR`, the `tiles` volume in `docker/compose.yml`), so players only talk to the game's
  domain and a street anyone looked at loads from the box. Esri (satellite) stays direct — it refuses Iranian servers
  — and falls back to a keyless look when blocked. `NEXT_PUBLIC_TILE_PROXY="off"` goes direct.
  The default public OSM tile server is for light use only. Set
  `NEXT_PUBLIC_TILE_URL` (+ `NEXT_PUBLIC_TILE_ATTRIBUTION`) to a provider like MapTiler or Stadia. It replaces the
  default street tiles (fantasy, street, night ops and the filtered looks); the satellite, terrain and CARTO styles
  use the free public servers of Esri, OpenTopoMap, CARTO and OSM France — fine for light use, check their terms
  before heavy traffic.
- Chat/notifications poll every few seconds (`/api/sync`). Most polls find nothing new and answer `{ same: true }`
  from the session's user row alone: every write the poll reports (a notification, a DM or event chat message, a
  call ringing or ending) stamps `User.pulseAt` through `server/pulse.ts`, and a poll with no stamp newer than its last
  full answer skips the five other reads (`lib/pulse.ts`; a unit test fails if a new notification/message/call write
  forgets the stamp). For instant delivery at scale, plug in a hosted realtime service (Ably, Pusher, Supabase
  Realtime) behind `pulse()` — it already marks exactly who needs to hear about a change.
- Street Arena without the realtime server (prod on Vercel alone) relays matches through the database at ~7 polls a
  second per player: in the load test 10 % of players in matches made over half of all requests. Past a few dozen
  simultaneous matches, deploy the realtime server (`npm run rt`, see Run locally) next to the app.
- **Load test** (k6, local only): `npm run load:server` (a production build in `.next-load` on :3300 — `next dev`
  numbers mean nothing), `npm run load:seed -- --players 500`, then `VUS=400 SCENARIO=mix npm run load:test`
  (`map` | `city` | `arena` | `mix`, `HOLD=2m`, `P95_MS=800`). It prints one line per endpoint (rps, p50/p95/p99,
  failures by status) and writes `.load/summary.json`; `npm run load:clean` removes the players. The seed refuses a
  non-local database. On one Mac, past ~1000 virtual players the numbers measure macOS's connection queue
  (`kern.ipc.somaxconn` 128) and one Node process, not the app — compare runs, don't read absolute capacity.
  Measured 2026-11-15, 400 players: the sync shortcut answered 89 % of polls, sync p95 117 → 22 ms, and every other
  endpoint got faster with it (less database contention).
- Street Arena runs in one realtime process (in memory). One instance handles a few thousand players; past that,
  shard by region (each instance owns an area; route players with the ticket). Anti-cheat is server-refereed but
  movement is client-reported (speed-capped, no walking through buildings in matches), so it's casual-grade, not
  competitive: aim itself can't be verified. In the open city the server doesn't know the buildings, so shots
  there aren't checked for walls.
- Switch `prisma db push` in the build to `prisma migrate deploy` once you have real data.
