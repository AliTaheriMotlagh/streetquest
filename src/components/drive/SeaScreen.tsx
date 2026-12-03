"use client";
// The HUD over a Kish sea scene (sea3d.ts; rules lib/seaFun.ts): what you've got, height or air, hold-buttons for
// phones (keys on a keyboard), and the result with stars at the end. Drive draws the scene instead of the city
// while this is open (Drive `openSea`/`closeSea`), like a store's room.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { fmtNum, t } from "@/lib/i18n";
import { AIR, seaStars, type SeaInput } from "@/lib/seaFun";
import { sfx } from "../game/sfx";
import { Icon } from "./icons";
import type { Sea, SeaKind, SeaView } from "./sea3d";

export type SeaApi = { open: (kind: SeaKind, onEnd: (v: SeaView) => void) => Sea | null; close: () => void };

// Keyboard: arrows / WASD; Space rises, Shift (or C) sinks underwater.
const KEYS: Record<string, keyof SeaInput> = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right", " ": "rise", shift: "sink", c: "sink" };

export function SeaScreen({ kind, sea, onClose }: { kind: SeaKind; sea: SeaApi; onClose: () => void }) {
  const [round, setRound] = useState(0);
  const [view, setView] = useState<SeaView | null>(null);
  const [result, setResult] = useState<SeaView | null>(null);
  const ref = useRef<Sea | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    setResult(null);
    const s = sea.open(kind, (v) => {
      setResult(v);
      if (v.score > 0) sfx(seaStars(v.score, v.total) === 3 ? "win" : "reward");
    });
    if (!s) return void closeRef.current();
    ref.current = s;
    let got = 0;
    const id = setInterval(() => {
      const v = s.view();
      if (v.score > got) (got = v.score), sfx(kind === "dive" ? "gem" : "ring");
      setView(v);
    }, 150);
    return () => {
      clearInterval(id);
      ref.current = null;
      sea.close();
    };
  }, [kind, round, sea]);

  useEffect(() => {
    const on = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
      const k = e.key.toLowerCase();
      if (down && k === "escape") return e.preventDefault(), e.stopImmediatePropagation(), ref.current && !result ? ref.current.quit() : closeRef.current();
      const what = KEYS[k];
      if (!what || !ref.current) return;
      e.preventDefault();
      e.stopImmediatePropagation(); // the car under the sea scene doesn't hear these
      ref.current.input[what] = down;
    };
    const kd = on(true), ku = on(false);
    const off = () => ref.current && Object.keys(ref.current.input).forEach((k) => (ref.current!.input[k as keyof SeaInput] = false));
    addEventListener("keydown", kd, true);
    addEventListener("keyup", ku, true);
    addEventListener("blur", off);
    return () => (removeEventListener("keydown", kd, true), removeEventListener("keyup", ku, true), removeEventListener("blur", off));
  }, [result]);

  const hold = (what: keyof SeaInput, label: string, icon: ReactNode) => {
    const set = (v: boolean) => () => ref.current && (ref.current.input[what] = v);
    return (
      <button className="sea-btn" aria-label={label} title={label} onPointerDown={set(true)} onPointerUp={set(false)} onPointerCancel={set(false)} onPointerLeave={set(false)} onContextMenu={(e) => e.preventDefault()}>
        {icon}
      </button>
    );
  };
  const dive = kind === "dive";
  const v = view;
  const stars = result ? seaStars(result.score, result.total) : 0;
  return (
    <div className="sea" role="dialog" aria-label={dive ? t("Diving on the reef") : t("Parasailing off Kish")}>
      <header className="sea-top">
        <b className="sea-title">{dive ? `🤿 ${t("Dive")}` : `🪁 ${t("Parasail")}`}</b>
        {v && (
          <span className="sea-stat" aria-live="polite">
            {dive ? "🦪" : "💍"} {fmtNum(v.score)}/{fmtNum(v.total)}
          </span>
        )}
        {v && !dive && <span className="sea-stat">↑ {t("{n} m", { n: fmtNum(Math.round(v.alt)) })}</span>}
        {v && dive && <span className="sea-stat">↓ {t("{n} m", { n: fmtNum(Math.round(v.depth)) })}</span>}
        <button className="sea-x" onClick={() => (ref.current && !result ? ref.current.quit() : onClose())} aria-label={t("Stop")}>
          <Icon name="close" size={18} />
        </button>
      </header>
      {v && dive && (
        <div className={`sea-air ${v.air < 25 ? "low" : ""}`} aria-label={t("Air")}>
          <i style={{ width: `${Math.round((v.air / AIR.max) * 100)}%` }} />
          <span>{v.air < 25 ? t("Low on air — swim up (Space)") : t("Air")}</span>
        </div>
      )}
      {v && !result && v.t < 7 && (
        <p className="sea-hint">
          {dive
            ? t("Pick up the pearls on the sand: swim, turn, rise and sink with the buttons (arrows, Space and Shift on a keyboard). Air fills up at the surface.")
            : t("Fly through the gold rings: up lets out line to climb, down reels you in, left and right swing you to the sides.")}
        </p>
      )}
      {!result && (
        <div className="sea-pad">
          <div className="sea-pad-l">
            {hold("left", t("Left"), <Icon name="left" size={26} />)}
            {hold("right", t("Right"), <Icon name="right" size={26} />)}
          </div>
          <div className="sea-pad-r">
            {dive && hold("rise", t("Rise"), <span aria-hidden>⤒</span>)}
            {hold("up", dive ? t("Swim") : t("Higher"), <Icon name="up" size={26} />)}
            {hold("down", dive ? t("Back") : t("Lower"), <Icon name="down" size={26} />)}
            {dive && hold("sink", t("Sink"), <span aria-hidden>⤓</span>)}
          </div>
        </div>
      )}
      {result && (
        <div className="sea-end">
          <p className="sea-stars" aria-label={t("{n} of 3 stars", { n: stars })}>{"★".repeat(stars)}{"☆".repeat(3 - stars)}</p>
          <h2>{result.done === "air" ? t("Out of air — the boat pulled you up") : result.done === "all" ? t("Every pearl — well done!") : t("Back on the boat")}</h2>
          <p>{dive ? t("{n} of {m} pearls", { n: fmtNum(result.score), m: fmtNum(result.total) }) : t("{n} of {m} rings", { n: fmtNum(result.score), m: fmtNum(result.total) })}</p>
          <div className="sea-end-row">
            <button className="btn primary" onClick={() => setRound((r) => r + 1)}>{t("Again")}</button>
            <button className="btn" onClick={onClose}>{t("Back to the city")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
