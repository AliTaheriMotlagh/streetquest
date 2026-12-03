import { test } from "node:test";
import assert from "node:assert/strict";
import { busId, cityByKey, fromAlibabaBuses, fromJabama, fromRespinaBuses, fromRespinaFlights, fromRespinaTrains, mergeTrips, quickFirst, slowPhoto, respinaSlug, type Route } from "../src/lib/travel";
import { borrowPhotos, fromRespinaHotels, fromRespinaTourism, hotelKey, joinHotels, notListed, respinaTourismSlug, respinaTourismUrl } from "../src/lib/travel/respina";
import { bookableCity, bookableCityUrl } from "../src/lib/travel/experiences";

const route = (to = "mashhad", date = "2026-12-04"): Route => ({ from: cityByKey("tehran")!, to: cityByKey(to)!, date });

test("Respina flights: toman prices, cabin, baggage, charter; same flight as another site's id", () => {
  const r = route("kish");
  const json = { list: [
    { flightNumber: "5820", airlineCode: "IV", airelineNamePersian: "کاسپین", departureDate: "2026-12-04", departureTime: "06:30", arrivalDateMiladi: "2026-12-04", arrivalTime: "08:15", flightDuration: "1:45", adultPrice: 3_250_000, capacity: 7, cobin: "ECONOMY", cobinPersian: "اکونومی", aircraft: "MD-83", type: "charter", stops: 0, Baggage: "20 کیلوگرم", refundable: false },
    { flightNumber: "1", departureDate: "2026-12-04", departureTime: "09:00", adultPrice: 9e6, isInternational: 1 },
    { flightNumber: "2", departureDate: "2026-12-04", departureTime: "10:00" },
  ] };
  const [f, ...rest] = fromRespinaFlights(json, r);
  assert.equal(rest.length, 0, "international and priceless rows are left out");
  assert.equal(f.price, 3_250_000);
  assert.equal(f.minutes, 105);
  assert.equal(f.arrive, "2026-12-04T08:15:00");
  assert.equal(f.company, "کاسپین");
  assert.equal(f.charter, true);
  assert.deepEqual(f.features, ["🧳 20 kg"]);
  assert.equal(f.offers[0].source, "respina");
  assert.equal(f.offers[0].url, "https://respina24.ir/flight/THR-KIH");
});

test("Respina trains: toman → the same toman price after trainTrip's rial step; overnight arrival is the next day", () => {
  const json = { data: { Go: [
    { number: "354", wagonname: "پردیس", moveDate: "2026-12-04T21:10:00+03:30", TimeOfArrival: "08:40", capacity: 12, price2: 4_000_000, discountprice: 3_590_000, isCompartment: "1", compartmentCapicity: "4", airConditioning: "true", media: "true", Ownerfa: "رجا" },
    { number: "9", moveDate: "2026-12-04T10:00:00+03:30", capacity: 0, price2: 1e6 },
  ] } };
  const list = fromRespinaTrains(json, route());
  assert.equal(list.length, 1, "full trains are left out");
  const [x] = list;
  assert.equal(x.price, 3_590_000);
  assert.equal(x.depart, "2026-12-04T21:10:00");
  assert.equal(x.arrive, "2026-12-05T08:40:00");
  assert.equal(x.offers[0].source, "respina");
  assert.equal(x.offers[0].url, "https://respina24.ir/train/tehran-mashhad");
});

test("Respina buses: the Persian day picks the date; the same bus on Alibaba merges into one row", () => {
  // 2026-12-04 is 1405/09/13.
  const json = { data: [
    { company: "تعاونی ۴ میهن نور", deparureDate: "1405/09/13", deparureTime: "21:30", busType: "VIP 25 نفره/ مانیتور دار", typeBus: "vip", source: "ترمینال غرب", destination: "مشهد", capacity: 10, fullprice: 1_900_000, newprice: 1_750_000 },
    { company: "همسفر", deparureDate: "1405/09/14", deparureTime: "1:15", busType: "معمولی", capacity: 4, fullprice: 900_000 },
  ] };
  const [a, b] = fromRespinaBuses(json, route());
  assert.equal(a.depart, "2026-12-04T21:30:00");
  assert.equal(a.price, 1_750_000);
  assert.equal(b.depart, "2026-12-05T01:15:00", "a day on");
  assert.equal(a.id, busId("میهن نور", "2026-12-04T21:30:00", "VIP 2+1"));
  const ali = fromAlibabaBuses({ result: { availableList: [{ companyName: "میهن نور", departureDateTime: "2026-12-04T21:30:00", busType: "وی آی پی 25 نفره", price: 18_000_000, availableSeats: 9, originTerminal: "غرب", destinationTerminal: "مشهد" }] } }, route());
  assert.equal(ali.length, 1);
  const rows = mergeTrips([ali, [a]]);
  assert.equal(rows.length, 1, "one bus, two sites");
  assert.deepEqual(rows[0].offers.map((o) => o.source).sort(), ["alibaba", "respina"]);
});

test("busId: filler words, digits and Arabic letters don't matter; VIP does", () => {
  const d = "2026-12-04T08:00:00";
  assert.equal(busId("شرکت تعاونی شماره ۱۵ همسفر", d, "vip"), busId("همسفر", d, "VIP 2+1"));
  assert.equal(busId("ايران پيما", d, ""), busId("ایران پیما", d, "معمولی"));
  assert.notEqual(busId("همسفر", d, "vip"), busId("همسفر", d, "معمولی"));
});

test("Respina hotels: rials a night → toman, discount, stars, absolute photo, its own page", () => {
  const json = { data: { hotels: [
    { hotelId: "77", hotelNameFa: "آرامیس", hotelCategory: "هتل", hotelStar: "5", hotelLatitude: "26.53", hotelLongitude: "54.01", hotelImage: "/basefile/hotel/77.jpg", link: "https://respina24.ir/hotel/kish/aramis", minPricePerNight: 120_000_000, minPriceDiscount: 20, userRate: 4.26, hotelOptions: [{ option_name: "استخر" }, { option_name: "پارکینگ" }] },
    { hotelId: "78", hotelNameFa: "هتل آپارتمان شایان", hotelCategory: "هتل آپارتمان", minPricePerNight: 50_000_000, link: "https://evil.example/x" },
    { hotelId: "79", hotelNameFa: "بی‌قیمت", minPricePerNight: 0 },
  ] } };
  const [h, ap, ...rest] = fromRespinaHotels(json, "kish", { lat: 26.53, lng: 54.0 });
  assert.equal(rest.length, 0);
  assert.equal(h.id, "respina:77");
  assert.equal(h.name, "هتل آرامیس");
  assert.equal(h.price, 12_000_000);
  assert.equal(h.was, 15_000_000);
  assert.equal(h.stars, 5);
  assert.equal(h.rating, 4.3);
  assert.equal(h.photo, "https://respina24.ir/basefile/hotel/77.jpg");
  assert.ok(h.dist! > 0 && h.dist! < 2000);
  assert.equal(h.url, "https://respina24.ir/hotel/kish/aramis");
  assert.equal(ap.kind, "apartment");
  assert.equal(ap.url, "https://respina24.ir/hotel/kish", "a link off the site falls back to the city page");
});

test("hotel photos: Alibaba's slow ones go last, Respina's photo of the same hotel goes first", () => {
  assert.equal(slowPhoto("https://cdn.alibaba.ir/inh/abc.jpg"), true);
  assert.equal(slowPhoto("https://cdn.alibaba.ir/ostorage/x.jpg"), true);
  assert.equal(slowPhoto("https://cdn.jabama.com/x.jpg"), false);
  assert.deepEqual(quickFirst(["https://cdn.alibaba.ir/inh/a.jpg", "https://cdn.jabama.com/b.jpg"]), ["https://cdn.jabama.com/b.jpg", "https://cdn.alibaba.ir/inh/a.jpg"]);
  const dead = { kind: "hotel", code: 0, id: "ABH_1", name: "رزرو هتل آرامیس کیش", type: "hotel", image: "https://cdn.alibaba.ir/inh/1.jpg", images: ["https://cdn.alibaba.ir/ostorage/2.jpg"], min_price: 100_000_000, price: { discountedPrice: 100_000_000 } };
  const [ours] = fromJabama({ result: { items: [dead] } }, null, "kish");
  assert.equal(ours.photo, "https://cdn.alibaba.ir/inh/1.jpg", "kept, as a last resort");
  const theirs = fromRespinaHotels({ data: { hotels: [
    { hotelId: "77", hotelNameFa: "آرامیس", hotelStar: "5", hotelImage: "/basefile/77.jpg", minPricePerNight: 120_000_000 },
    { hotelId: "80", hotelNameFa: "مارینا پارک", minPricePerNight: 90_000_000 },
  ] } }, "kish");
  assert.equal(hotelKey(ours.name, "کیش"), hotelKey(theirs[0].name, "کیش"));
  const [got] = borrowPhotos([ours], theirs, "کیش");
  assert.equal(got.id, ours.id, "still Jabama's stay, its price and link");
  assert.equal(got.photo, "https://respina24.ir/basefile/77.jpg");
  assert.equal(got.photos[0], "https://respina24.ir/basefile/77.jpg", "Respina's first, Alibaba's after");
  assert.ok(got.photos.includes("https://cdn.alibaba.ir/ostorage/2.jpg"));
  assert.equal(got.stars, 5);
  assert.deepEqual(notListed([ours], theirs, "کیش").map((s) => s.id), ["respina:80"]);
  assert.deepEqual(joinHotels([ours], theirs, "کیش").map((s) => s.id), [ours.id, "respina:80"]);
});

test("Respina outings: one row per outing (its cheapest day), no insurance or car hire, cheapest first", () => {
  const json = {
    list: [
      { productId: "5", name: "پاراسل", categoryId: "3", categoryTitle: "sea", categoryTitleFa: "تفریحات دریایی", image: "/img/5.jpg", prices: [{ priceIntAdl: 1_500_000, priceIntAdlBefore: 1_800_000 }], dateStart: 1_796_400_000, organizer: "کیش سی" },
      { productId: "5", name: "پاراسل", categoryId: "3", categoryTitle: "sea", prices: [{ priceIntAdl: 1_300_000 }], dateStart: 1_796_486_400 },
      { productId: "6", name: "بیمه مسافرتی", categoryId: "27", categoryTitle: "special-tour-services", prices: [{ priceIntAdl: 100 }] },
      { productId: "7", name: "اجاره ماشین", categoryTitle: "car-rental", prices: [{ priceIntAdl: 100 }] },
      { productId: "8", name: "کشتی تفریحی", categoryId: "4", categoryTitle: "keshti", prices: [{ priceIntAdl: 600_000 }] },
    ],
    category: [{ id: "3", searchUrl: "https://respina24.ir/tourism/search/kish/sea" }, { id: "4", searchUrl: "https://bad.example/" }],
  };
  const list = fromRespinaTourism(json, "kish");
  assert.deepEqual(list.map((e) => e.id), ["rs:8", "rs:5"]);
  const sail = list[1];
  assert.equal(sail.price, 1_300_000, "the cheaper day");
  assert.equal(sail.site, "respina");
  assert.equal(sail.url, "https://respina24.ir/tourism/search/kish/sea");
  assert.equal(list[0].url, respinaTourismUrl("kish"), "a link off the site falls back to the city's page");
  assert.deepEqual(fromRespinaTourism(null, "kish"), []);
});

test("Respina cities: slugs, and its outing cities are bookable", () => {
  assert.equal(respinaSlug("isfahan"), "esfahan");
  assert.equal(respinaSlug("bandar-abbas"), "bandarabbas");
  assert.equal(respinaTourismSlug("neyshabur"), "nishapur");
  assert.equal(respinaTourismSlug("yazd"), null);
  assert.equal(bookableCity("neyshabur"), "nishapur");
  assert.equal(bookableCityUrl("neyshabur"), "https://respina24.ir/tourism/search/nishapur");
  assert.equal(bookableCityUrl("kish"), "https://kish-takhfif.com/shop/");
});
