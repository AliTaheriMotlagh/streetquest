import Link from "next/link";
import { getT } from "@/server/i18n";

/** The public pages' top bar: the name, what it does, and the two ways in (search, post). */
export async function SiteHeader() {
  const { t } = await getT();
  return (
    <header className="wrap topbar">
      <Link href="/" className="logo" aria-label="StreetQuest">
        <svg className="logo-mark" viewBox="0 0 32 32" aria-hidden>
          <path d="M16 2.5c-6 0-10.5 4.5-10.5 10.3C5.5 20.6 16 29.5 16 29.5s10.5-8.9 10.5-16.7C26.5 7 22 2.5 16 2.5Z" fill="var(--brand)" />
          <circle cx="15" cy="12.5" r="4.2" fill="none" stroke="#fff" strokeWidth="2.4" />
          <path d="M18 15.6l3 3" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span className="logo-word">StreetQuest</span>
      </Link>
      <nav className="row" style={{ marginInlineStart: "auto" }}>
        <Link href="/features" className="lp-btn ghost small hide-sm">{t("Features")}</Link>
        <Link href="/play?post=1" className="lp-btn ghost small hide-sm">＋ {t("Post an ad")}</Link>
        <Link href="/play" className="lp-btn primary small">{t("Open the app")}</Link>
      </nav>
    </header>
  );
}
