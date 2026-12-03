"use client";
// The mini chat over the 3D city: talk to friends (and Meet matches, who are friends too) without leaving the
// street — a small card above the controls, a friend list, then that friend's chat (Panels.tsx Chat: the same
// messages as the 2D app). Typing never drives the car (Drive's keys ignore inputs). Escape steps back, then closes.
import { useEffect, useState } from "react";
import { t } from "@/lib/i18n";
import { api } from "../game/client";
import { Chat } from "../game/Panels";
import { useGame } from "../game/ui";
import { Icon } from "./icons";

type Friend = { id: string; username: string; avatar: string; online: boolean };

export function DriveChat({ onClose }: { onClose: () => void }) {
  const { me } = useGame();
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [with_, setWith] = useState<Friend | null>(null);
  useEffect(() => {
    api<{ friends: Friend[] }>("/api/friends").then((r) => setFriends(r.friends)).catch(() => setFriends([]));
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (with_) setWith(null);
      else onClose();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [with_, onClose]);
  if (!me) return null;
  return (
    <section className="drive-chat" aria-label={t("Chat")}>
      <header className="drive-chat-head">
        {with_ ? (
          <button className="dh-x" onClick={() => setWith(null)} aria-label={t("Back")}><Icon name="back" size={16} /></button>
        ) : null}
        <b className="grow" dir="auto">{with_ ? `${with_.avatar} ${with_.username}` : t("Chat with friends")}</b>
        {!with_ && <button className="dh-x" onClick={onClose} aria-label={t("Close")}><Icon name="close" size={16} /></button>}
      </header>
      {with_ ? (
        <Chat room={`dm:${[me.id, with_.id].sort().join(":")}`} />
      ) : friends == null ? (
        <p className="small muted">{t("Loading…")}</p>
      ) : !friends.length ? (
        <p className="small muted">{t("No friends yet — add people in Me → Friends & chat, or meet new people.")}</p>
      ) : (
        <ul className="drive-chat-list">
          {[...friends].sort((a, b) => Number(b.online) - Number(a.online)).map((f) => (
            <li key={f.id}>
              <button onClick={() => setWith(f)}>
                <span aria-hidden>{f.avatar}</span>
                <span className="grow" dir="auto">{f.username}</span>
                {f.online && <i className="drive-chat-on" aria-label={t("Online")} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
