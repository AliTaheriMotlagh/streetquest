import { test } from "node:test";
import assert from "node:assert/strict";
import { billOf, budgetOf, cityCost, cleanPlan, compareWays, dailyCost, driveOf, fuelCost, itinerary, legsOf, newPlan, roomsFor, stopDays, tripDays, type Plan } from "../src/lib/travel/plan";
import { cityByKey, type Stay, type Trip } from "../src/lib/travel";

const plan = (over: Partial<Plan> = {}): Plan => ({ home: "tehran", stops: [{ city: "isfahan", nights: 2 }, { city: "shiraz", nights: 3 }], back: true, travellers: 2, start: "2026-12-01", ...over });
const trip = (mode: Trip["mode"], price: number, minutes?: number, seats?: number): Trip => ({ id: `${mode}:${price}`, mode, from: "x", to: "y", depart: "2026-12-01T08:00:00", minutes, price, seats, company: "C", offers: [] });
const stay = (price: number, capacity?: number): Stay => ({ id: `s${price}`, source: "jabama", name: "S", kind: "hotel", city: "isfahan", price, capacity, url: "" } as Stay);

test("legs: home → each city → home, each on the day after the nights before it", () => {
  assert.deepEqual(legsOf(plan()), [
    { i: 0, from: "tehran", to: "isfahan", date: "2026-12-01" },
    { i: 1, from: "isfahan", to: "shiraz", date: "2026-12-03" },
    { i: 2, from: "shiraz", to: "tehran", date: "2026-12-06" },
  ]);
  assert.equal(tripDays(plan()), 5);
  assert.deepEqual(stopDays(plan())[1], { arrive: "2026-12-03", leave: "2026-12-06" });
});

test("one way: no leg back; a stop in the same city is no leg; nowhere yet is no legs", () => {
  assert.equal(legsOf(plan({ back: false })).length, 2);
  assert.equal(legsOf(plan({ stops: [{ city: "tehran", nights: 1 }, { city: "qom", nights: 0 }] })).length, 2);
  assert.deepEqual(legsOf(plan({ stops: [] })), []);
});

test("driving yourself: road distance, time and petrol for every car", () => {
  const d = driveOf(cityByKey("tehran"), cityByKey("isfahan"), 5)!;
  assert.ok(d.km > 380 && d.km < 520, `${d.km} km`);
  assert.equal(d.cars, 2);
  assert.ok(d.minutes > 240);
  assert.equal(d.fuel, d.litres * 10_000 * 2, "a trip is extra driving: the price beyond the quota");
  assert.equal(driveOf(cityByKey("tehran"), cityByKey("isfahan"), 5, true)!.fuel, fuelCost(d.litres, true) * 2);
});

test("petrol: beyond the quota by default; with quota left, the cheaper tiers first", () => {
  const f = { quotaToman: 1500, quotaLitres: 60, tier2Toman: 3000, tier2Litres: 50, toman: 10_000 };
  assert.equal(fuelCost(40, false, f), 400_000);
  assert.equal(fuelCost(40, true, f), 40 * 1500);
  assert.equal(fuelCost(80, true, f), 60 * 1500 + 20 * 3000);
  assert.equal(fuelCost(130, true, f), 60 * 1500 + 50 * 3000 + 20 * 10_000);
  assert.equal(fuelCost(0, true, f), 0);
});

test("the bill: tickets for everyone, fuel per car, stays for each night and enough rooms", () => {
  const p = plan();
  const b = billOf(p, { 0: { way: "train", trip: trip("train", 500_000) }, 1: { way: "car" } }, { 0: { stay: stay(1_000_000, 4) } });
  const fuel = driveOf(cityByKey("isfahan"), cityByKey("shiraz"), 2)!.fuel;
  assert.equal(b.tickets, 1_000_000);
  assert.equal(b.fuel, fuel);
  assert.equal(b.stays, 2_000_000);
  assert.equal(b.total, 3_000_000 + fuel);
  assert.equal(b.perPerson, Math.round(b.total / 2));
  assert.deepEqual(b.open, { legs: 1, stays: 1, nights: 3 });
  assert.equal(roomsFor(stay(1, 2), 5), 3);
});

test("comparing a leg: cheapest and fastest per way, with seats for everyone", () => {
  const ways = compareWays([trip("flight", 3_000_000, 60, 9), trip("flight", 2_000_000, 70, 1), trip("bus", 400_000, 420, 20)], cityByKey("tehran"), cityByKey("mashhad"), 2, ["train"]);
  const f = ways.find((w) => w.way === "flight")!;
  assert.equal(f.n, 1); // the 2 M one has a seat for one
  assert.equal(f.cheapest?.price, 3_000_000);
  assert.equal(ways.find((w) => w.way === "train")!.none, true);
  assert.ok(ways.find((w) => w.way === "car")!.drive!.km > 700);
});

test("a stored plan: unknown cities and odd numbers are dropped, a past start moves to tomorrow", () => {
  const now = Date.parse("2026-12-10T08:00:00Z");
  const p = cleanPlan({ home: "tehran", stops: [{ city: "atlantis", nights: 2 }, { city: "yazd", nights: 99 }], travellers: 40, start: "2026-01-01", back: false }, now)!;
  assert.deepEqual(p.stops, [{ city: "yazd", nights: 30 }]);
  assert.equal(p.travellers, 9);
  assert.equal(p.start, "2026-12-11");
  assert.equal(p.back, false);
  assert.equal(cleanPlan({ home: "nowhere" }), null);
  assert.equal(newPlan("tehran", now).start, "2026-12-11");
});

test("itinerary: the trip day by day — travel, nights, home", () => {
  const p = { home: "tehran", stops: [{ city: "shiraz", nights: 2 }, { city: "isfahan", nights: 0 }, { city: "kashan", nights: 1 }], back: true, travellers: 2, start: "2026-11-20" };
  const days = itinerary(p);
  assert.deepEqual(days.map((d) => [d.date, d.n]), [["2026-11-20", 1], ["2026-11-21", 2], ["2026-11-22", 3], ["2026-11-23", 4]]);
  assert.deepEqual(days[0].items.map((i) => i.kind), ["go", "night"], "arrive in Shiraz, sleep there");
  const d3 = days[2].items;
  assert.deepEqual(d3.map((i) => (i.kind === "go" ? `${i.leg.from}>${i.leg.to}` : i.kind === "night" ? `night:${i.city}` : `home`)), ["shiraz>isfahan", "isfahan>kashan", "night:kashan"], "pass through Isfahan the same day");
  assert.deepEqual(days[3].items.map((i) => i.kind), ["go", "home"]);
  const n2 = days[1].items[0];
  assert.ok(n2.kind === "night" && n2.night === 2 && n2.of === 2);
  // One-way: no way back, no home.
  assert.ok(!itinerary({ ...p, back: false }).flatMap((d) => d.items).some((i) => i.kind === "home"));
});

test("outings at the destination count in the bill (only in cities still on the trip)", async () => {
  const { activitiesIn, ACTIVITIES } = await import("../src/lib/travel/activities");
  const { billOf, newPlan } = await import("../src/lib/travel/plan");
  const dive = activitiesIn("qeshm").find((a) => a.id === "qeshm:dive")!;
  assert.ok(dive && dive.price > 0);
  assert.ok(new Set(ACTIVITIES.map((a) => a.id)).size === ACTIVITIES.length, "ids are unique");
  const plan = { ...newPlan("tehran"), stops: [{ city: "qeshm", nights: 3 }], travellers: 2, acts: [{ id: dive.id, city: "qeshm", title: dive.title, emoji: dive.emoji, price: 1000, people: 2 }, { id: "kish:dive", city: "kish", title: "x", emoji: "", price: 5000, people: 1 }] };
  const b = billOf(plan, {}, {});
  assert.equal(b.acts, 2000);
  assert.equal(b.total, 2000);
  assert.equal(b.perPerson, 1000);
});

test("the trip on the map: flights bow, the rest go straight, unchosen legs have no way", async () => {
  const { tripRoutes, arcPoints } = await import("../src/lib/travel/routes");
  const plan = { ...newPlan("tehran"), stops: [{ city: "shiraz", nights: 2 }, { city: "kish", nights: 2 }] };
  const legs = legsOf(plan);
  const picks = { [`${legs[0].from}>${legs[0].to}@${legs[0].date}`]: { way: "flight" as const, trip: {} as never } };
  const r = tripRoutes(plan, picks);
  assert.equal(r.length, legs.length);
  assert.equal(r[0].way, "flight");
  assert.ok(r[0].points.length > 2, "an arc");
  assert.equal(r[1].way, null);
  assert.equal(r[1].points.length, 2, "a straight line");
  const arc = arcPoints({ lat: 0, lng: 0 }, { lat: 0, lng: 10 });
  assert.deepEqual(arc[0], [0, 0]);
  assert.deepEqual(arc.at(-1), [0, 10]);
  assert.ok(Math.abs(arc[12][0]) > 0.5, "bowed off the straight line");
});

test("the days cost something too: food and getting round, a person a day, at each city's prices", () => {
  const rates = { save: 1_000_000, mid: 2_000_000, comfort: 5_000_000 };
  const p: Plan = { ...newPlan("tehran", Date.UTC(2026, 11, 1)), travellers: 2, stops: [{ city: "kish", nights: 3 }, { city: "yazd", nights: 2 }] };
  assert.equal(dailyCost(p, rates), Math.round((3 * 2_000_000 * cityCost("kish") + 2 * 2_000_000 * cityCost("yazd")) * 2), "comfortable by default");
  assert.ok(cityCost("kish") > cityCost("tehran") && cityCost("tehran") > cityCost("yazd"), "Kish dearest, then Tehran, the smaller cities below");
  assert.ok(dailyCost({ ...p, spend: "save" }, rates) < dailyCost(p, rates) && dailyCost(p, rates) < dailyCost({ ...p, spend: "comfort" }, rates));
  assert.equal(dailyCost({ ...p, stops: [] }, rates), 0);
});

test("a budget: what's planned (chosen + the days), what's left, and what a night may cost in the stays still open", () => {
  const p: Plan = { ...newPlan("tehran", Date.UTC(2026, 11, 1)), stops: [{ city: "kish", nights: 4 }] };
  const bill = { tickets: 6_000_000, fuel: 0, stays: 0, acts: 0, steps: 0, total: 6_000_000, perPerson: 6_000_000, daily: 8_000_000, open: { legs: 0, stays: 1, nights: 4 } };
  assert.equal(budgetOf(p, bill), null, "no budget set: nothing to show");
  const b = budgetOf({ ...p, budget: 30_000_000 }, bill)!;
  assert.equal(b.planned, 14_000_000);
  assert.equal(b.left, 16_000_000);
  assert.equal(b.state, "ok");
  assert.equal(b.stayFits, 4_000_000, "16 M left over 4 open nights");
  assert.equal(budgetOf({ ...p, budget: 15_000_000 }, bill)!.state, "tight");
  const over = budgetOf({ ...p, budget: 10_000_000 }, bill)!;
  assert.equal(over.state, "over");
  assert.ok(over.left < 0 && over.stayFits === null);
  assert.equal(budgetOf({ ...p, budget: 30_000_000 }, { ...bill, open: { legs: 1, stays: 1, nights: 4 } })!.stayFits, null, "a ticket still open: can't say yet");
});

test("budget and spending survive a save, nonsense doesn't", () => {
  const p = cleanPlan({ home: "tehran", stops: [], budget: 25_000_000.4, spend: "save" })!;
  assert.equal(p.budget, 25_000_000);
  assert.equal(p.spend, "save");
  const q = cleanPlan({ home: "tehran", stops: [], budget: -5, spend: "lavish" })!;
  assert.equal(q.budget, undefined);
  assert.equal(q.spend, undefined);
});
