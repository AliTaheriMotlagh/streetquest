// Persian (فارسی) translations, keyed by the English text. Split by area so each file
// stays readable; `npm run i18n:check` finds anything missing or mismatched.
//
// Style guide — write it the way a Persian-speaking gamer would say it:
// • Conversational but correct (محاوره‌ی مؤدبانه، نه کتابی): «بزن بریم»، not «اقدام نمایید».
// • Use the half-space (ZWNJ, U+200C) inside words: «می‌شود»، «بازی‌ها»، «پایگاه‌ات».
// • Numbers come in as {placeholders} and are formatted with Persian digits automatically.
// • Persian nouns don't take a plural after numbers: «۳ بازیکن»، never «۳ بازیکن‌ها».
// • Game glossary: toman = تومان، wallet = کیف پول، cash out = برداشت، pickup = پول،
//   coins = سکه، gems = جم، XP = تجربه، HP = جان، level = سطح،
//   base = پایگاه، army = ارتش، squad = جوخه، crew = اکیپ، quest = مأموریت،
//   tower = برج، raid = یورش، siege = محاصره، breach = نفوذ، shop = مغازه، market = بازار،
//   showcase = ویترین، discount = تخفیف، order = سفارش.
import type { Messages } from "../index";
import common from "./common";
import game from "./game";
import market from "./market";
import help from "./help";
import data from "./data";
import server from "./server";
import transit from "./transit";
import developer from "./developer";
import panels from "./panels";
import play from "./play";
import lottery from "./lottery";
import empire from "./empire";
import location from "./location";
import call from "./call";
import app from "./app";
import landing from "./landing";
import pages from "./pages";
import admin from "./admin";
import settings from "./settings";
import world from "./world";
import drive from "./drive";
import money from "./money";
import landmarks from "./landmarks";
import arena from "./arena";
import local from "./local";
import directory from "./directory";
import seo from "./seo";
import social from "./social";
import adminobjects from "./adminobjects";
import product3d from "./product3d";
import scenarios from "./scenarios";
import travel from "./travel";
import street from "./street";
import trips from "./trips";
import guide from "./guide";
import simple from "./simple";
import meet from "./meet";
import tickets from "./tickets";
import reviews from "./reviews";
import outings from "./outings";
import mall from "./mall";

const fa: Messages = {
  ...arena,
  ...adminobjects,
  ...product3d,
  ...common,
  ...game,
  ...market,
  ...help,
  ...data,
  ...server,
  ...panels,
  ...play,
  ...lottery,
  ...empire,
  ...location,
  ...call,
  ...app,
  ...landing,
  ...pages,
  ...admin,
  ...settings,
  ...world,
  ...drive,
  ...money,
  ...landmarks,
  ...local,
  ...transit,
  ...developer,
  ...directory,
  ...seo,
  ...social,
  ...scenarios,
  ...travel,
  ...street,
  ...trips,
  ...guide,
  ...simple,
  ...meet,
  ...tickets,
  ...reviews,
  ...outings,
  ...mall,
};

export default fa;
