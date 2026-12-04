"use client";
// Me — everything personal in one list (the ＋ Post / Me redesign): your store and your wallet on top,
// then your ads and orders, friends and chat, events, jobs (deliveries and rides), notifications,
// a real store's verification, and the settings (language, theme, sound, 3D quality, the app).
// Each row opens the screen that already does it. Styles: app/simple.css (.me-*).
import { useState } from "react";
import { fmtNum, t } from "@/lib/i18n";
import type { IconName } from "@/lib/iconPaths";
import { THEMES, type Theme } from "@/lib/theme";
import { Button } from "@/components/Button";
import { LanguagePicker } from "@/components/LanguageSwitch";
import { Icon } from "../drive/icons";
import { api } from "./client";
import type { MarketStart } from "./Market";
import { AppSettings, GraphicsSettings, SoundSettings } from "./Panels";
import { applyTheme, readTheme } from "./theme";
import { useSaved } from "./saved";
import { Directions } from "./NavigateWith";
import { distanceM, formatDistance } from "@/lib/geo";
import { Sheet, useGame, type PanelId } from "./ui";
import { openTicket } from "./Tickets";

const AVATARS = ["🙂", "😎", "🧑", "👩", "👨", "🧕", "👵", "👴", "🦊", "🐱", "🐼", "🌟"];

type Row = { key: string; icon: IconName; label: string; note?: string; badge?: number; go: () => void };

export function MePanel({ onClose, peek, onOpen, onMarket, onMeet, inbox, chats = 0 }: {
  onClose: () => void;
  peek: boolean;
  onOpen: (p: PanelId) => void;
  onMarket: (start: MarketStart) => void;
  /** Vasatyab: where to meet your friends, on the map. */
  onMeet: () => void;
  /** Unread notifications. */
  inbox: number;
  /** Unread chat messages (friends, events, shop chats): shown on «Friends & chat», part of the Me tab's badge. */
  chats?: number;
}) {
  const { me, openVchat } = useGame();
  const [sub, setSub] = useState<"home" | "settings" | "profile" | "saved">("home");
  const saved = useSaved();
  const title = sub === "settings" ? t("Settings") : sub === "profile" ? t("Your name & picture") : sub === "saved" ? t("Saved places") : t("Me");
  const back = sub === "home" ? undefined : () => setSub("home");

  const rows: Row[] = [
    { key: "saved", icon: "bookmark", label: t("Saved places"), badge: 0, note: saved.list.length ? fmtNum(saved.list.length) : undefined, go: () => setSub("saved") },
    { key: "posts", icon: "megaphone", label: t("My ads & products"), go: () => onMarket("mine") },
    { key: "orders", icon: "bag", label: t("My orders"), go: () => onMarket("orders") },
    { key: "tickets", icon: "clock", label: t("My tickets"), note: t("reminders before they start"), go: () => openTicket() },
    { key: "friends", icon: "chat", label: t("Friends & chat"), badge: me.pendingFriends + chats, go: () => onOpen("crew") },
    { key: "meet", icon: "people", label: t("Meet new people"), note: t("❤️ both like = chat"), go: () => onOpen("meet") },
    { key: "vchat", icon: "camera", label: t("Video chat with new people"), note: t("Next for someone new"), go: openVchat },
    { key: "midpoint", icon: "people", label: t("Where to meet friends"), go: onMeet },
    { key: "events", icon: "calendar", label: t("Events near me"), go: () => onOpen("events") },
    { key: "jobs", icon: "box", label: t("Jobs: deliveries & rides"), note: t("earn toman"), go: () => onOpen("jobs") },
    { key: "inbox", icon: "bell", label: t("Notifications"), badge: inbox, go: () => onOpen("inbox") },
    { key: "biz", icon: "check", label: t("Verify my real store"), go: () => onOpen("biz") },
  ];
  const more: Row[] = [
    { key: "settings", icon: "sliders", label: t("Settings"), note: t("language, theme, sound, 3D"), go: () => setSub("settings") },
    { key: "help", icon: "help", label: t("Help & contact"), go: () => window.open("/features", "_blank", "noopener") },
  ];

  return (
    <Sheet title={title} onClose={onClose} onBack={back} peek={peek}>
      {sub === "home" && (
        <div className="me">
          <button type="button" className="me-head" onClick={() => setSub("profile")}>
            <span className="me-avatar" aria-hidden>{me.avatar}</span>
            <span className="me-name">
              <b dir="auto">{me.username}</b>
              <span className="small muted">{t("Edit name & picture")}</span>
            </span>
            <Icon name="left" size={18} className="me-chev" />
          </button>

          <div className="me-cards">
            <button type="button" className="me-card" onClick={() => onMarket(me.shop ? "mine" : "setup")}>
              <span className="me-card-top">
                <Icon name="store" size={22} />
                {!!me.shop?.pending && <span className="badge">{fmtNum(me.shop.pending)}</span>}
              </span>
              <b>{t("My store")}</b>
              <span className="small muted" dir="auto">{me.shop ? me.shop.name : t("Open one — free")}</span>
            </button>
            <button type="button" className="me-card" onClick={() => onOpen("wallet")}>
              <span className="me-card-top"><Icon name="wallet" size={22} /></span>
              <b>{t("Wallet")}</b>
              <span className="small muted">{t("{n} toman", { n: fmtNum(me.toman) })}</span>
            </button>
          </div>

          <RowList rows={rows} />
          <RowList rows={more} />
          {me.role === "ADMIN" && <a className="btn ghost small block" href="/admin">{t("Admin panel")}</a>}
        </div>
      )}
      {sub === "saved" && <Saved list={saved.list} toggle={saved.toggle} />}
      {sub === "settings" && <Settings />}
      {sub === "profile" && <Profile />}
    </Sheet>
  );
}

function RowList({ rows }: { rows: Row[] }) {
  return (
    <ul className="me-rows">
      {rows.map((r) => (
        <li key={r.key}>
          <button type="button" className="me-row" onClick={r.go}>
            <Icon name={r.icon} size={21} />
            <span className="me-row-t">{r.label}</span>
            {r.note && <span className="small muted me-row-n">{r.note}</span>}
            {!!r.badge && <span className="badge">{fmtNum(r.badge)}</span>}
            <Icon name="left" size={18} className="me-chev" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Places saved from their cards (★ Save): directions to each, or take it off the list. */
function Saved({ list, toggle }: ReturnType<typeof useSaved>) {
  const { pos } = useGame();
  if (!list.length) return <p className="muted me-empty">{t("Nothing saved yet. Tap ★ Save on any place to keep it here.")}</p>;
  return (
    <ul className="me-rows">
      {list.map((s) => (
        <li key={s.key} className="me-saved">
          <span className="me-row-t">
            <b dir="auto">{s.name}</b>
            {pos && <span className="small muted">{formatDistance(distanceM(pos, s))}</span>}
          </span>
          <Directions to={s} name={s.name} className="btn small cyan" />
          <button type="button" className="close" onClick={() => toggle(s)} aria-label={t("Remove")}>✕</button>
        </li>
      ))}
    </ul>
  );
}

function Settings() {
  const [theme, setTheme] = useState<Theme>(() => readTheme());
  const pick = (th: Theme) => (setTheme(th), applyTheme(th));
  return (
    <div className="me-settings">
      <label>{t("Language")}</label>
      <LanguagePicker />
      <label>{t("Theme")}</label>
      <div className="seg seg3" role="radiogroup" aria-label={t("Theme")}>
        {THEMES.map((x) => (
          <button key={x.key} type="button" role="radio" aria-checked={theme === x.key} className={theme === x.key ? "on" : ""} onClick={() => pick(x.key)}>
            {t(x.label)}
          </button>
        ))}
      </div>
      <AppSettings />
      <SoundSettings />
      <GraphicsSettings />
    </div>
  );
}

function Profile() {
  const { me, act, refresh } = useGame();
  return (
    <div className="me-settings">
      <label htmlFor="me-name">{t("Your name")}</label>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          const username = String(new FormData(e.currentTarget).get("username") ?? "").trim();
          if (username && username !== me.username) act(() => api("/api/me", { method: "PATCH", body: { username } }).then(() => ({ message: t("You're now {name}", { name: username }) })));
        }}
      >
        <input id="me-name" name="username" defaultValue={me.username} maxLength={20} minLength={3} pattern="[A-Za-z0-9_]+" dir="ltr" title={t("Letters, numbers and _ only (English letters)")} />
        <Button className="btn ghost small">{t("Save")}</Button>
      </form>
      <p className="small muted">{t("No account needed — your things are saved in this browser.")}</p>
      <label>{t("Picture")}</label>
      <div className="row wrap">
        {AVATARS.map((a) => (
          <Button key={a} className={`btn small ${a === me.avatar ? "yellow" : "ghost"}`} style={{ fontSize: 20 }} aria-pressed={a === me.avatar} onClick={() => api("/api/me", { method: "PATCH", body: { avatar: a } }).then(refresh)}>
            {a}
          </Button>
        ))}
      </div>
    </div>
  );
}
