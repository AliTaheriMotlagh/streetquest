// The game shell: HUD, banners, floating buttons and the tap-on-map cards (Game.tsx).
const game: Record<string, string> = {
  // ---- HUD & time of day
  "Gem store": "فروشگاه جم",
  "Turn test mode off": "خاموش کردن حالت آزمایشی",
  TEST: "آزمایشی",
  "Claim reward!": "جایزه‌ات رو بگیر!",
  "Couldn't start the game": "بازی باز نشد",
  Retry: "دوباره امتحان کن",
  "LOADING…": "در حال بارگذاری…",

  // ---- toasts
  "THANK YOU!": "ممنونیم!",
  "📵 That call already ended": "📵 این تماس دیگه تموم شده",
  "🛋️ Tap where your commander starts": "🛋️ روی نقشه بزن که فرمانده‌ت از کجا شروع کنه",
  "Test mode off": "حالت آزمایشی خاموش شد",
  "Using your real GPS location": "از موقعیت واقعی GPS استفاده می‌شه",
  "🕹️ Test mode on": "🕹️ حالت آزمایشی روشن شد",
  "No walking needed — tap the map or use “Go here”": "لازم نیست راه بری — روی نقشه بزن یا از «برو اینجا» استفاده کن",
  "You're already on a call": "الان وسط یه تماس دیگه‌ای",

  // ---- banners
  "TIMED RUN": "مأموریت زمان‌دار",
  "{d} to 🎯": "{d} تا 🎯",
  Jump: "پرش",
  Failed: "شکست",
  Finish: "تمومش کن",
  "{d} · {n} min": "{d} • {n} دقیقه",
  "ends in {time}": "{time} تا پایان",

  // ---- floating buttons
  Inbox: "اعلان‌ها",
  "Inbox, {n} new": "اعلان‌ها، {n} تازه",
  "Test mode on — tap to use real GPS": "حالت آزمایشی روشنه — بزن تا از GPS واقعی استفاده کنی",
  "Test mode: play without walking": "حالت آزمایشی: بازی بدون راه رفتن",
  "Daily reward": "جایزهٔ روزانه",
  "Sound on": "صدا روشنه",
  "Turn sound on": "روشن کردن صدا",
  "Turn sound off": "خاموش کردن صدا",
  "Re-center on me": "برگرد روی من",
  "Re-center the map on me": "نقشه رو روی موقعیتم بیار",
  "Tap to dismiss": "برای بستن بزن",
  "{label}, {n} new": "{label}، {n} مورد تازه",

  // ---- notification prompt
  "Don't miss a call": "هیچ تماسی رو از دست نده",
  "Not now": "الان نه",
  "🔔 Notifications on": "🔔 اعلان‌ها روشن شد",
  "Turn on": "روشن کن",

  // ---- map card: common
  "Go here · {d}": "برو اینجا • {d}",
  "Get closer · {d}": "نزدیک‌تر شو • {d}",

  // ---- map card: spawns & missions
  "+{n} XP": "+{n} تجربه",
  "Already collected": "قبلاً برداشتی",
  "Presented by {name}": "با حمایت {name}",
  "📸 Photo at this spot": "📸 عکسی که اینجا گذاشتن",
  "💬 Post at this spot": "💬 پستی که اینجا گذاشتن",

  // ---- map card: events, jobs, shops
  "{start} – {end} · {n}/{max} going · {d}": "{start} تا {end} • {n}/{max} نفر میان • {d}",
  "All events": "همهٔ رویدادها",
  "Posted by {name} · reward {n} 🪙": "ثبت‌شده توسط {name} • دستمزد {n} 🪙",
  "({d} trip)": "(مسیر {d})",
  "Accept job": "قبول کار",
  "🚕 {name} needs a ride": "🚕 {name} ماشین می‌خواد",
  Rider: "مسافر",
  "{n, plural, one {# seat} other {# seats}} · pickup {d} from you · fare": "{n} صندلی • مبدأ {d} با تو فاصله داره • کرایه",
  "Accept ride": "قبول سفر",
  "All jobs": "همهٔ کارها",
  "Up to {n}% off": "تا {n}٪ تخفیف",
  "My shop": "مغازهٔ من",
  "Visit the shop": "سر زدن به مغازه",

  // ---- map card: bases & bosses
  "HQ level": "سطح مقر",

  // ---- map card: pings, flags, strikes, players
  "~ approximate location": "~ موقعیت تقریبی",

  // ---- who's online (Online.tsx)
  "Players online now — tap to see who": "بازیکن‌های آنلاین — بزن تا ببینی کی‌ان",
  "{n} players online": "{n} بازیکن آنلاین",
  "playing from home": "از خونه بازی می‌کنه",
  "far away": "دور",
  "about {d}": "حدود {d}",
  "Friends online": "دوست‌های آنلاین",
  "None of your friends is online right now.": "الان هیچ‌کدوم از دوست‌هات آنلاین نیست.",
  "Around you": "اطرافت",
  "No one else is playing within 5 km right now.": "الان کس دیگه‌ای تا ۵ کیلومتری‌ات بازی نمی‌کنه.",
  "Players see only roughly where you are; friends see you exactly.": "بقیه فقط حدودی می‌بینن کجایی؛ دوست‌هات دقیق.",
  "Exploring the map": "گشت‌وگذار روی نقشه",
  "look around anywhere — stores, menus, ads and players load where the map is; picking things up still needs you there": "هر جا رو بگرد — فروشگاه‌ها، منوها، آگهی‌ها و بازیکن‌ها همون‌جای نقشه نشون داده می‌شن؛ برای برداشتن چیزها هنوز باید خودت اونجا باشی",
  "Back to me": "برگرد پیش خودم",
  "👀 Looking around {name}": "👀 داری اطراف {name} رو می‌بینی",
  "Exploring — tap to go back to me": "در حال گشت‌وگذار — بزن تا برگردی پیش خودت",
  "Explore the map (no location needed)": "گشت‌وگذار روی نقشه (بدون نیاز به موقعیت)",
  "🧭 Just explore the map": "🧭 فقط نقشه رو بگرد",
  "See where {name} is on the map": "ببین {name} کجای نقشه‌ست",
  "Jump right next to {name}": "مستقیم برو کنار {name}",
  "Travel": "سفر",
  "🚀 Travel puts you right next to a friend (from home, every {n} min).": "🚀 «سفر» تو رو درست کنار دوستت می‌بره (از خونه، هر {n} دقیقه یه بار).",
  "👀 Visit shows a friend's street on the map; from home you can also 🚀 travel there.": "👀 «بازدید» خیابون دوستت رو روی نقشه نشون می‌ده؛ از خونه می‌تونی 🚀 سفر هم بکنی.",
  "Tehran": "تهران",
  "Karaj": "کرج",
  "Sari": "ساری",
  "Babol": "بابل",
  "Babolsar": "بابلسر",
  "Amol": "آمل",
  "Royan": "رویان",
  "Nur": "نور",
  "Chalus": "چالوس",
  "Nowshahr": "نوشهر",
  "Ramsar": "رامسر",
  "Rasht": "رشت",
  "Gorgan": "گرگان",
  "Mashhad": "مشهد",
  "Isfahan": "اصفهان",
  "Shiraz": "شیراز",
  "Tabriz": "تبریز",
  "Three ways to use it: List for shopping, Map for the stores around you, Game for everything. Your wallet is the green chip up top.": "سه جور می‌شه استفاده کرد: «فهرست» برای خرید، «نقشه» برای مغازه‌های اطرافت، «بازی» برای همه‌چیز. کیف پولت همون دکمهٔ سبز بالاست.",
  "List": "فهرست",
  "Location isn't available on this device": "موقعیت‌یابی روی این دستگاه در دسترس نیست",
  "You're back where you really are": "برگشتی همون‌جایی که واقعاً هستی",
  "Couldn't get your real location — is location allowed?": "موقعیت واقعی‌ات پیدا نشد — دسترسی موقعیت رو دادی؟",
  "Back to my real location": "برگرد به موقعیت واقعی من",
  "Finding the way along the streets…": "پیدا کردن مسیر از خیابان‌ها…",
};

export default game;
