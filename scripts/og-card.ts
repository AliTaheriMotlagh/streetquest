// Renders the Persian link-preview card (public/og/fa.png, served by app/og-card for ?lang=fa) with
// the real Vazirmatn font in headless Chromium: next/og can't shape Persian. Same design as the
// English card in app/og-card/route.tsx. Run after changing either: `npm run og:fa`.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const font = (w: string) => `data:font/woff2;base64,${readFileSync(join(root, `public/fonts/Vazirmatn-UI-FD-${w}.woff2`)).toString("base64")}`;
const cats = ["غذا", "فروشگاه", "قیمت‌ها", "آگهی رایگان", "خیابونت سه‌بعدی"];
const html = `<!doctype html><html dir="rtl" lang="fa"><head><meta charset="utf-8"><style>
@font-face { font-family: V; src: url(${font("Bold")}); font-weight: 700; }
@font-face { font-family: V; src: url(${font("Black")}); font-weight: 900; }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; padding: 80px; display: flex; flex-direction: column; justify-content: center; background: #f6f7f9; color: #14161a; font-family: V; }
.b { font-size: 40px; font-weight: 700; color: #2450e6; }
h1 { font-size: 92px; font-weight: 900; line-height: 1.2; margin-top: 22px; }
h1 span { color: #2450e6; }
.c { display: flex; gap: 14px; margin-top: 40px; }
.c div { padding: 10px 22px; border-radius: 999px; background: #fff; border: 2px solid #e1e4ea; font-size: 28px; font-weight: 700; color: #3b414c; }
</style></head><body><div class="b">📍 استریت‌کوئست</div><h1>هر چیزی دور و برت،<br><span>با یک جستجو.</span></h1>
<div class="c">${cats.map((c) => `<div>${c}</div>`).join("")}</div></body></html>`;

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(root, "public/og/fa.png") });
await browser.close();
console.log("public/og/fa.png written");
