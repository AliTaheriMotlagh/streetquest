"use client";
// ＋ Post — one button for everything people add (the redesign): an ad (sell or rent anything; buyers call
// or message), a product with its price in your store (people order it for pickup), or your store itself
// (hours, phone, menu, products). Free. Each choice opens the Market straight on that form; an ad needs no
// store of its own (MarketPanel makes a personal one on the first). Styles: app/simple.css (.post-*).
import { t } from "@/lib/i18n";
import type { IconName } from "@/lib/iconPaths";
import { Icon } from "../drive/icons";
import type { MarketStart } from "./Market";
import { Sheet, useGame } from "./ui";

type Kind = { key: string; icon: IconName; tone: string; title: string; sub: string; eg: string; start: MarketStart };

export function PostSheet({ onClose, peek, onMarket, onVerify }: { onClose: () => void; peek: boolean; onMarket: (start: MarketStart) => void; onVerify: () => void }) {
  const { me } = useGame();
  const kinds: Kind[] = [
    { key: "ad", icon: "megaphone", tone: "violet", title: t("An ad"), sub: t("Sell or rent anything. Buyers call or message you."), eg: t("Furniture, a car, a flat, a service, a job"), start: "newAd" },
    { key: "product", icon: "tag", tone: "sky", title: t("A product with its price"), sub: t("Something in your store, with its price. People order it for pickup."), eg: t("Phones, groceries, clothes, appliances"), start: "newProduct" },
    { key: "store", icon: "store", tone: "leaf", title: me.shop ? t("My store") : t("My store or menu"), sub: me.shop ? t("Hours, phone, menu, products and orders.") : t("Put your shop, restaurant or café on the map: hours, phone, menu, orders."), eg: t("Supermarket, restaurant, salon, repair shop"), start: me.shop ? "mine" : "setup" },
  ];
  return (
    <Sheet title={t("What do you want to post?")} onClose={onClose} peek={peek}>
      <p className="small muted post-lead">{t("Free. Everyone near you sees it on the map and in search.")}</p>
      <ul className="post-kinds">
        {kinds.map((k) => (
          <li key={k.key}>
            <button type="button" className="post-kind" onClick={() => onMarket(k.start)}>
              <span className={`post-ic tone-${k.tone}`}><Icon name={k.icon} size={26} /></span>
              <span className="post-txt">
                <b>{k.title}</b>
                <span className="small muted">{k.sub}</span>
                <span className="small post-eg">{k.eg}</span>
              </span>
              <Icon name="left" size={18} className="me-chev" />
            </button>
          </li>
        ))}
      </ul>
      <p className="small muted post-foot">
        {t("Every post is checked automatically before it goes live; a new seller's first three are also seen by a person.")}{" "}
        <button type="button" className="link-btn small" onClick={onVerify}>{t("Own a real store? Get it verified")}</button>
      </p>
    </Sheet>
  );
}
