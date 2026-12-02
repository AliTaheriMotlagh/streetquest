// The public feature pages (/features, /features/<slug>; pure — the pages, the sitemap and tests/features.test.ts).
//
// Most of StreetQuest lives inside /play, which crawlers may not open (robots.txt: it would sign them up as guests) and
// which is noindex — so without these pages a search for «آگهی رایگان» or «مسیریابی مترو تهران» never finds
// the app. Each page says what one part does, in words people search with, and links straight into it. Every claim
// here is something the app really does (README.md has the details); keep it that way when editing.
import { msg } from "./i18n";
import type { IconName } from "./iconPaths";

export type Feature = {
  slug: string;
  icon: IconName;
  /** <title> and the card's name. */
  title: string;
  /** The meta description (≤ ~160 characters in every language). */
  description: string;
  h1: string;
  intro: string;
  /** What you can do there: [heading, text]. */
  points: [string, string][];
  faq: [string, string][];
  /** Where the button takes you inside the app. */
  play: string;
  cta: string;
};

export const FEATURES: Feature[] = [
  {
    slug: "stores-prices",
    icon: "store",
    title: msg("Stores, menus and prices near you"),
    description: msg("Find restaurants, cafés, groceries and shops near you with their menus, prices, opening hours, reviews and deals — on a list or on the map."),
    h1: msg("Stores, menus and prices near you"),
    intro: msg("Search what's around you: restaurants, cafés, bakeries, groceries, pharmacies and shops. Each store's card shows what it sells and for how much, when it's open and what people say — gathered from the sites that know it."),
    points: [
      [msg("Menus and prices"), msg("Restaurant menus with prices, walk-in stores selling a product, and second-hand ads near you, each with its source.")],
      [msg("Open now and reviews"), msg("Opening hours, ratings and reviews, and directions with the map app you like.")],
      [msg("List or map"), msg("Search and tap a category, or see everything on the map — and step into the street in 3D.")],
    ],
    faq: [
      [msg("Where does the price data come from?"), msg("From public store and delivery sites, cached and credited on every card. Prices are in toman in Iran.")],
      [msg("Does it work outside Iran?"), msg("Yes. Store cards work anywhere; in Turkey they use Turkish sources.")],
    ],
    play: "/play?view=list",
    cta: msg("Find stores near me"),
  },
  {
    slug: "post-free-ad",
    icon: "megaphone",
    title: msg("Post a free ad near you"),
    description: msg("Sell or rent anything for free: furniture, phones, cars, flats, services and jobs. People near you see it on the map and in search, then call or message you."),
    h1: msg("Post a free ad — people near you see it first"),
    intro: msg("Tap ＋ Post, add a few photos, a title and a price, and you're done. Your ad shows on the map where you are and in everyone's search around you. Buyers call you or message you in the app."),
    points: [
      [msg("Free, in a minute"), msg("No fee and no commission. Photos, a price (or \"negotiable\"), a few details — and it's live after a quick automatic check.")],
      [msg("Seen where it matters"), msg("Ads show to people nearby first, on the map and in search, next to ads from other sites.")],
      [msg("Safe by default"), msg("Buyers reach you by call or chat; we never hold the money. Every ad is checked, and anyone can report one.")],
    ],
    faq: [
      [msg("What can I post?"), msg("Things to sell or rent, a flat or a car, a service you offer, a job, tickets or a deal — anything legal.")],
      [msg("How do buyers pay?"), msg("You agree with the buyer and they pay you directly: in person, by card, or on your own payment link.")],
    ],
    play: "/play?post=1",
    cta: msg("Post an ad"),
  },
  {
    slug: "store-on-map",
    icon: "store",
    title: msg("Put your store on the map — free"),
    description: msg("A free store page on the map, in search and in the 3D city: your products with prices, hours and phone. Customers order for pickup and pay you at the counter."),
    h1: msg("Put your store on the map, for free"),
    intro: msg("Shops, restaurants, cafés and repair shops: open your store page in a minute, add your products with photos and prices, and people near you find you on the map, in search and walking down your street in 3D."),
    points: [
      [msg("Orders for pickup"), msg("Customers order and get a pickup code; you get a notification, hand it over and enter the code. They pay you at the counter or on your own payment link.")],
      [msg("No fees, no commission"), msg("The store page, products, orders and messages are free. We never touch your money.")],
      [msg("A verified badge"), msg("Prove the store is yours and it shows as verified, linked to its place on the map. Scan the inside and people can walk in, in 3D.")],
    ],
    faq: [
      [msg("Do I need a website or an app?"), msg("No. Your store gets its own page with a link to share, and it works in any phone's browser.")],
      [msg("How do I get paid?"), msg("In person when the customer picks up, by card, or on your own payment page (Zarinpal, IDPay and the like). Add the link in your store's details.")],
    ],
    play: "/play?post=1",
    cta: msg("Open my store"),
  },
  {
    slug: "3d-city",
    icon: "cube",
    title: msg("See your street in 3D before you go"),
    description: msg("Your real streets in 3D in the browser: drive there, walk the block, see the shop fronts and step inside a store to look at its shelves and prices."),
    h1: msg("Your real streets, in 3D"),
    intro: msg("StreetQuest builds the streets around you in 3D from the open map: real building shapes and heights, roads, parks and shop signs. Drive or walk to a place before you go, and step inside a store to see what's on its shelves."),
    points: [
      [msg("Real streets, real shops"), msg("Every street, bridge and shop front is where it really is, with its sign. Open shops have a shopkeeper inside.")],
      [msg("Walk into a store"), msg("Inside, the shelves hold the store's real products with their prices; pick one up, look at it, order it.")],
      [msg("Drive or walk"), msg("Take a car through the traffic or walk the pavement, day or night, on a phone or a computer.")],
    ],
    faq: [
      [msg("Do I need to download anything?"), msg("No. The 3D city runs in your phone's or computer's browser. It adjusts its graphics to your device so it stays smooth.")],
      [msg("Which cities are in 3D?"), msg("Any city on Earth: the streets come from the open map. Tehran and Istanbul have the most detail.")],
    ],
    play: "/play?drive=1",
    cta: msg("See it in 3D"),
  },
  {
    slug: "travel",
    icon: "plane",
    title: msg("Trip planner: flights, trains, buses and stays"),
    description: msg("Plan a trip across cities: compare flight, train, bus and car (with fuel cost) side by side, add nights in each city and find stays."),
    h1: msg("Plan a whole trip in one place"),
    intro: msg("Start from your city, add the cities you want to see and how many nights in each. Every leg compares flight, train, bus and your own car side by side — the cheapest, the fastest and the price for everyone."),
    points: [
      [msg("Every way to get there"), msg("Flights, trains and buses with prices and times, and the car's road distance, hours and fuel cost at today's fuel prices.")],
      [msg("Stays in each city"), msg("Hotels and rentals for the nights you pick, and the trip drawn on a map.")],
      [msg("Real planes on the map"), msg("Airports, stations and the rail network on the map, with planes flying live.")],
    ],
    faq: [
      [msg("Can I buy tickets here?"), msg("The planner finds and compares them; you book on the seller's own site, which opens from each result.")],
      [msg("How is the car's fuel cost worked out?"), msg("From the road distance, an average consumption and the current fuel price, including the cheaper quota prices if your fuel card still has quota.")],
    ],
    play: "/play?view=list",
    cta: msg("Plan a trip"),
  },
  {
    slug: "metro",
    icon: "train",
    title: msg("Metro and bus routes: Tehran and Istanbul"),
    description: msg("Metro trips step by step in Tehran and Istanbul: lines, where to change, next trains and every stop, plus bus stops and their lines near you."),
    h1: msg("Metro and buses, step by step"),
    intro: msg("Pick where you are and where you're going: StreetQuest shows the whole trip — walk in, which line and which way, where to change, every stop on the way and where to get off — with leave and arrive times."),
    points: [
      [msg("Every station on the map"), msg("Metro, tram and funicular stations in their line's colour, and the bus stops around you.")],
      [msg("Next trains and buses"), msg("A station's card lists its lines and the next trains each way; a bus stop lists every line that stops there and when it comes.")],
      [msg("Live buses in Istanbul"), msg("In Istanbul buses are shown live; elsewhere timetables come from the city's published schedule — never a made-up number.")],
    ],
    faq: [
      [msg("Which cities have metro routes?"), msg("Tehran and Istanbul today, with every metro, tram and funicular line.")],
      [msg("Is it free?"), msg("Yes, in your browser with no app to install.")],
    ],
    play: "/play?view=map",
    cta: msg("Open the metro map"),
  },
];

// The old game's pages (street-arena, earn-money) redirect to their closest page: next.config.ts redirects().

export const featureBySlug = (slug: string) => FEATURES.find((f) => f.slug === slug) ?? null;
