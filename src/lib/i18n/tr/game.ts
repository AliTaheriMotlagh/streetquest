// The game shell: HUD, banners, floating buttons and the tap-on-map cards (Game.tsx).
const game: Record<string, string> = {
  // ---- HUD & time of day
  "Gem store": "Elmas mağazası",
  "Turn test mode off": "Test modunu kapat",
  TEST: "TEST",
  "Claim reward!": "Ödülünü al!",
  "Couldn't start the game": "Oyun başlatılamadı",
  Retry: "Tekrar dene",
  "LOADING…": "YÜKLENİYOR…",

  // ---- toasts
  "THANK YOU!": "TEŞEKKÜRLER!",
  "📵 That call already ended": "📵 Bu arama zaten bitti",
  "🛋️ Tap where your commander starts": "🛋️ Komutanının nerede başlayacağına haritada dokun",
  "Test mode off": "Test modu kapandı",
  "Using your real GPS location": "Gerçek GPS konumun kullanılıyor",
  "🕹️ Test mode on": "🕹️ Test modu açıldı",
  "No walking needed — tap the map or use “Go here”": "Yürümene gerek yok — haritaya dokun ya da “Buraya git”i kullan",
  "You're already on a call": "Zaten bir aramadasın",

  // ---- banners
  "TIMED RUN": "SÜRELİ GÖREV",
  "{d} to 🎯": "🎯'ye {d}",
  Jump: "Zıpla",
  Failed: "Başarısız",
  Finish: "Bitir",
  "{d} · {n} min": "{d} · {n} dk",
  "ends in {time}": "{time} sonra biter",

  // ---- floating buttons
  Inbox: "Bildirimler",
  "Inbox, {n} new": "Bildirimler, {n} yeni",
  "Test mode on — tap to use real GPS": "Test modu açık — gerçek GPS'i kullanmak için dokun",
  "Test mode: play without walking": "Test modu: yürümeden oyna",
  "Daily reward": "Günlük ödül",
  "Sound on": "Ses açık",
  "Turn sound on": "Sesi aç",
  "Turn sound off": "Sesi kapat",
  "Re-center on me": "Bana ortala",
  "Re-center the map on me": "Haritayı bana ortala",
  "Tap to dismiss": "Kapatmak için dokun",
  "{label}, {n} new": "{label}, {n} yeni",

  // ---- notification prompt
  "Don't miss a call": "Hiçbir aramayı kaçırma",
  "Not now": "Şimdi değil",
  "🔔 Notifications on": "🔔 Bildirimler açıldı",
  "Turn on": "Aç",

  // ---- map card: common
  "Go here · {d}": "Buraya git · {d}",
  "Get closer · {d}": "Yaklaş · {d}",

  // ---- map card: spawns & missions
  "+{n} XP": "+{n} TP",
  "Already collected": "Zaten alındı",
  "Presented by {name}": "Sunan: {name}",
  "📸 Photo at this spot": "📸 Bu noktada bir fotoğraf",
  "💬 Post at this spot": "💬 Bu noktada bir gönderi",

  // ---- map card: events, jobs, shops
  "{start} – {end} · {n}/{max} going · {d}": "{start} – {end} · {n}/{max} kişi geliyor · {d}",
  "All events": "Tüm etkinlikler",
  "Posted by {name} · reward {n} 🪙": "{name} tarafından paylaşıldı · ödül {n} 🪙",
  "({d} trip)": "({d} yolculuk)",
  "Accept job": "İşi kabul et",
  "🚕 {name} needs a ride": "🚕 {name} yolcu arıyor",
  Rider: "Yolcu",
  "{n, plural, one {# seat} other {# seats}} · pickup {d} from you · fare": "{n, plural, one {# koltuk} other {# koltuk}} · alınış noktası sana {d} uzaklıkta · ücret",
  "Accept ride": "Yolculuğu kabul et",
  "All jobs": "Tüm işler",
  "Up to {n}% off": "{n}%'e varan indirim",
  "My shop": "Mağazam",
  "Visit the shop": "Mağazayı ziyaret et",

  // ---- map card: bases & bosses
  "HQ level": "Merkez seviyesi",

  // ---- map card: pings, flags, strikes, players
  "~ approximate location": "~ yaklaşık konum",

  // ---- who's online (Online.tsx)
  "Players online now — tap to see who": "Şu an çevrimiçi oyuncular — kimler olduğunu görmek için dokun",
  "{n} players online": "{n} oyuncu çevrimiçi",
  "playing from home": "evden oynuyor",
  "far away": "uzakta",
  "about {d}": "yaklaşık {d}",
  "Friends online": "Çevrimiçi arkadaşlar",
  "None of your friends is online right now.": "Şu an arkadaşlarından hiçbiri çevrimiçi değil.",
  "Around you": "Etrafında",
  "No one else is playing within 5 km right now.": "Şu an 5 km içinde oynayan başka kimse yok.",
  "Players see only roughly where you are; friends see you exactly.": "Oyuncular senin kabaca nerede olduğunu görür; arkadaşların tam olarak görür.",
  "Exploring the map": "Haritada geziniyor",
  "look around anywhere — stores, menus, ads and players load where the map is; picking things up still needs you there": "istediğin yere bak — mağazalar, menüler, reklamlar ve oyuncular haritada kendi yerinde yüklenir; eşyaları toplamak için yine de orada olman gerekir",
  "Back to me": "Bana dön",
  "👀 Looking around {name}": "👀 {name} çevresine bakıyorsun",
  "Exploring — tap to go back to me": "Geziniyor — bana dönmek için dokun",
  "Explore the map (no location needed)": "Haritayı gez (konum gerekmez)",
  "🧭 Just explore the map": "🧭 Sadece haritayı gez",
  "See where {name} is on the map": "{name} kişisinin haritada nerede olduğunu gör",
  "Jump right next to {name}": "Doğrudan {name} yanına geç",
  "Travel": "Seyahat",
  "🚀 Travel puts you right next to a friend (from home, every {n} min).": "🚀 «Seyahat» seni doğrudan bir arkadaşının yanına götürür (evden, her {n} dakikada bir).",
  "👀 Visit shows a friend's street on the map; from home you can also 🚀 travel there.": "👀 «Ziyaret» arkadaşının sokağını haritada gösterir; evden 🚀 oraya seyahat de edebilirsin.",
  "Tehran": "Tahran",
  "Karaj": "Karaj",
  "Sari": "Sari",
  "Babol": "Babol",
  "Babolsar": "Babolsar",
  "Amol": "Amol",
  "Royan": "Ruyan",
  "Nur": "Nur",
  "Chalus": "Çalus",
  "Nowshahr": "Nowşehr",
  "Ramsar": "Ramsar",
  "Rasht": "Reşt",
  "Gorgan": "Gürgan",
  "Mashhad": "Meşhed",
  "Isfahan": "İsfahan",
  "Shiraz": "Şiraz",
  "Tabriz": "Tebriz",
  "Three ways to use it: List for shopping, Map for the stores around you, Game for everything. Your wallet is the green chip up top.": "Üç şekilde kullanabilirsin: alışveriş için «Liste», etrafındaki mağazalar için «Harita», her şey için «Oyun». Cüzdanın üstteki yeşil simge.",
  "List": "Liste",
  "Location isn't available on this device": "Bu cihazda konum kullanılamıyor",
  "You're back where you really are": "Gerçekte bulunduğun yere geri döndün",
  "Couldn't get your real location — is location allowed?": "Gerçek konumun alınamadı — konuma izin verildi mi?",
  "Back to my real location": "Gerçek konumuma dön",
  "Finding the way along the streets…": "Sokaklardan yol bulunuyor…",
};

export default game;
