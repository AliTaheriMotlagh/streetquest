// The home page for visitors who aren't logged in yet (src/app/page.tsx): what the game is,
// the features, the FAQ and the call to action. Written to sell the game, not to explain it.
const landing: Record<string, string> = {
  // ---- features

  // ---- FAQ
  "Is StreetQuest free?": "StreetQuest ücretsiz mi?",
  "Does it work in my city?": "Benim şehrimde de çalışır mı?",
  "Is my location shared?": "Konumum paylaşılıyor mu?",

  // ---- how it works
  "Open the map": "Haritayı aç",

  // ---- hero & closing
  "{n, plural, one {# player} other {# players}}": "{n, plural, one {# oyuncu} other {# oyuncu}}",
  Visits: "Ziyaret",
  "{n} today": "Bugün {n}",
  "{n} unique today": "Bugün {n} tekil ziyaretçi",
  New: "Yeni",
  "Free in your browser. No download, no sign-up.": "Tarayıcında ücretsiz. İndirme yok, kayıt yok.",
  Features: "Özellikler",
  "How it works": "Nasıl çalışır",
  FAQ: "SSS",
};

export default landing;
