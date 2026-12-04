"use client";
// The HUD over a 3D outing (scene: sea3d.ts; games: outing/*.ts; which outing is what: lib/outings3d.ts).
//  intro  — the scene is already there behind (the camera circles it): what it is, how to play, what the real one
//           costs, your best, Start;
//  count  — 3, 2, 1, go;
//  play   — the score and what this game needs (height, air, speed with the next bend's safe speed, film, boost),
//           a marker on the next goal (an arrow at the screen's edge when it's off screen), pops for what just
//           happened, a floating stick on the left, the game's buttons on the right, drag anywhere else to look;
//  end    — stars, points (and a new best), the details, Again / other outings / back to the city / book it.
// Drive draws the scene instead of the city while this is open (Drive `openSea`/`closeSea`).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { dot, fmtNum, getLocale, msg, t } from "@/lib/i18n";
import { bestKey, isBest, type OutingGame, type Playable } from "@/lib/outings3d";
import type { SeaInput } from "@/lib/seaFun";
import { cityByKey } from "@/lib/travel";
import { activityUrl } from "@/lib/travel/activities";
import { sfx } from "../game/sfx";
import { Icon } from "./icons";
import { GAME_LABEL, readBest } from "./OutingPicker";
import { Stick, useOutingToasts } from "./Stick";
import type { OutingPick, Sea, SeaView } from "./sea3d";

export type SeaApi = { open: (pick: OutingPick, onEnd: (v: SeaView) => void) => Sea | null; close: () => void };

const HOW: Record<OutingGame, string> = {
  parasail: msg("The boat tows you round. Up lets out line to climb, down reels you in; left and right swing the canopy — it keeps swinging, so lean early. Fly through the gold rings: in a row they're worth more, through the middle is a «perfect»."),
  dive: msg("Swim with the stick, rise and sink with the buttons, pick up the pearls on the sand. Air runs out faster deep down and fills up again at the surface."),
  ride: msg("Up is throttle, down brakes, left and right steer. Go through the gates in order — the next one has the arch — and pick things up on the way. The sooner you finish, the more points."),
  cable: msg("The cabin climbs on its own. Look round (drag, or the stick) and take photos of the sights — the closer to the middle of the frame, the more points. You have 12 photos."),
  slope: msg("Gravity does the work: hold the brake before the bends. The HUD shows the next bend's safe speed — too fast and the safety brake grabs you. Riding close to the limit scores."),
  dunes: msg("Up is gas, down brakes and reverses, left and right steer. Reach every flag before time's up; fly off the crests for points."),
};
/** Paragliding behind a jeep (Yazd): the same game, towed over the desert. */
const HOW_TOW = msg("A jeep tows you round the clay pan. Up lets out line to climb, down reels you in; left and right swing the wing — it keeps swinging, so lean early. Fly through the gold rings: in a row they're worth more, through the middle is a «perfect».");
const KEYS: Record<OutingGame, string> = {
  parasail: msg("Arrows or WASD · V changes the camera · drag to look round"),
  dive: msg("Arrows or WASD swim · Space rises · Shift sinks · V camera"),
  ride: msg("Arrows or WASD · Space boosts a jet ski · V camera"),
  cable: msg("Drag or the arrows to look · Space or Enter takes a photo"),
  slope: msg("Down arrow or S brakes · V camera"),
  dunes: msg("Arrows or WASD · V camera"),
};
const POP: Record<string, string> = {
  ring: msg("Ring"),
  perfect: msg("Perfect!"),
  miss: msg("Missed a ring"),
  pearl: msg("Pearl"),
  gate: msg("Gate"),
  bonus: msg("Got it"),
  bump: msg("Bumped the bank"),
  crash: msg("Too fast — the safety brake grabbed you"),
  close: msg("Close to the limit!"),
  flag: msg("Flag"),
  jump: msg("Big air"),
  hit: msg("Hit a ridge"),
  land: msg("Hard landing"),
  shot: msg("Photo"),
  again: msg("No better than your last photo of it"),
};
const BAD = new Set(["miss", "bump", "crash", "hit", "land", "again"]);
const SOUND: Record<string, Parameters<typeof sfx>[0]> = { ring: "ring", perfect: "ring", gate: "ring", flag: "ring", bonus: "gem", pearl: "gem", shot: "photo", miss: "miss", again: "miss", bump: "hit", hit: "hit", crash: "alarm", land: "hit", jump: "whoosh", close: "beep" };

const clock = (s: number) => `${fmtNum(Math.floor(s / 60))}:${fmtNum(Math.floor(s % 60), getLocale(), { minimumIntegerDigits: 2 })}`;

function endTitle(v: SeaView): string {
  switch (v.done) {
    case "quit":
      return t("You stopped there");
    case "time":
      return t("Time's up");
    case "air":
      return t("Out of air — the boat pulled you up");
    case "all":
      return v.game === "dive" ? t("Every pearl — well done!") : t("Every flag — well done!");
    case "finish":
      return t("Finished!");
    default:
      return v.game === "cable" ? t("At the top") : t("Back on the boat");
  }
}

export function SeaScreen({ play, sea, onClose, onOther }: { play: Playable; sea: SeaApi; onClose: () => void; onOther: () => void }) {
  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<"intro" | "count" | "play" | "end">("intro");
  const [count, setCount] = useState(3);
  const [view, setView] = useState<SeaView | null>(null);
  const [result, setResult] = useState<{ v: SeaView; best: boolean; prev: number | null } | null>(null);
  const [pop, setPop] = useState<{ text: string; pts?: number; bad: boolean; n: number } | null>(null);
  const [flashWhite, setFlashWhite] = useState(0);
  const ref = useRef<Sea | null>(null);
  const mark = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const game = play.game;
  const touch = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  const city = cityByKey(play.city);
  const cityName = city ? (getLocale() === "fa" ? city.fa : city.en) : play.city;
  const prevBest = readBest(play.id);

  // Open the scene: on the intro the world already moves behind the card.
  useEffect(() => {
    setResult(null);
    setPop(null);
    setCount(3);
    setPhase(round ? "count" : "intro");
    const s = sea.open({ id: play.id, game: play.game, theme: play.theme, ...(play.variant ? { variant: play.variant } : {}) }, (v) => {
      const prev = readBest(play.id), best = v.done !== "quit" && isBest(v.points, prev);
      if (best)
        try {
          localStorage.setItem(bestKey(play.id), String(v.points));
        } catch {
          /* private mode: no best kept */
        }
      setResult({ v, best, prev });
      setPhase("end");
      if (v.done !== "quit") sfx(v.stars === 3 ? "win" : v.stars > 0 ? "reward" : "lose");
    });
    if (!s) return void closeRef.current();
    ref.current = s;
    let lastFlash = -1, n = 0;
    const id = setInterval(() => {
      const v = s.view();
      if (v.flash && v.flash.t !== lastFlash) {
        lastFlash = v.flash.t;
        const key = v.flash.key, text = key === "miss" && game === "cable" ? t("Nothing worth a photo there") : t(POP[key] ?? key);
        setPop({ text, ...(v.flash.pts ? { pts: v.flash.pts } : {}), bad: BAD.has(key), n: ++n });
        const snd = SOUND[key];
        if (snd) sfx(snd);
      }
      setView(v);
    }, 100);
    // The goal marker moves every frame, straight on the element.
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const el = mark.current, m = s.marker();
      if (!el) return;
      if (!m || phaseRef.current !== "play") return void (el.style.display = "none");
      el.style.display = "";
      el.style.left = `${(m.x + 1) * 50}%`;
      el.style.top = `${(1 - m.y) * 50}%`;
      el.classList.toggle("edge", !m.on);
      const arrow = el.querySelector<HTMLElement>("b"), dist = el.querySelector<HTMLElement>("span");
      if (arrow) arrow.style.transform = `rotate(${Math.atan2(-m.y, m.x)}rad)`;
      if (dist) dist.textContent = m.dist >= 1000 ? t("{n} km", { n: fmtNum(Math.round(m.dist / 100) / 10) }) : t("{n} m", { n: fmtNum(Math.round(m.dist)) });
    };
    raf = requestAnimationFrame(frame);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
      ref.current = null;
      sea.close();
    };
  }, [round, play.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 3, 2, 1, go.
  useEffect(() => {
    if (phase !== "count") return;
    if (count <= 0) {
      ref.current?.start();
      setPhase("play");
      sfx("go");
      return;
    }
    sfx("beep");
    const id = setTimeout(() => setCount((c) => c - 1), 650);
    return () => clearTimeout(id);
  }, [phase, count]);

  // Keyboard: arrows / WASD; Space rises (dive), boosts, or takes a photo; Shift / C sinks; V camera; Esc stops.
  useEffect(() => {
    const MAP: Record<string, keyof SeaInput> = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right", shift: "sink", c: "sink" };
    const on = (down: boolean) => (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
      const k = e.key.toLowerCase(), s = ref.current;
      const eat = () => (e.preventDefault(), e.stopImmediatePropagation()); // the car under the scene doesn't hear these
      if (down && k === "escape") return eat(), phaseRef.current === "play" && s ? s.quit() : closeRef.current();
      if (down && phaseRef.current === "intro" && (k === "enter" || k === " ")) return eat(), setPhase("count");
      if (!s) return;
      if (down && k === "v") return eat(), s.cycleCam();
      if (game === "cable" && (k === " " || k === "enter" || k === "e")) return eat(), down && !e.repeat && (s.act(), setFlashWhite((n) => n + 1));
      const what: keyof SeaInput | undefined = k === " " ? (game === "dive" ? "rise" : "act") : MAP[k];
      if (!what) return;
      eat();
      (s.input as Record<string, unknown>)[what] = down;
    };
    const kd = on(true), ku = on(false);
    const off = () => {
      const s = ref.current;
      if (s) Object.assign(s.input, { up: false, down: false, left: false, right: false, rise: false, sink: false, act: false, ax: 0, ay: 0 });
    };
    addEventListener("keydown", kd, true);
    addEventListener("keyup", ku, true);
    addEventListener("blur", off);
    return () => (removeEventListener("keydown", kd, true), removeEventListener("keyup", ku, true), removeEventListener("blur", off));
  }, [game]);

  const hold = (what: keyof SeaInput, label: string, icon: ReactNode, cls = "") => {
    const set = (v: boolean) => () => ref.current && ((ref.current.input as Record<string, unknown>)[what] = v);
    return (
      <button type="button" className={`sea-btn ${cls}`} aria-label={label} title={label} onPointerDown={set(true)} onPointerUp={set(false)} onPointerCancel={set(false)} onPointerLeave={set(false)} onContextMenu={(e) => e.preventDefault()}>
        {icon}
      </button>
    );
  };
  // Drag on the open screen to look round.
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const v = view;
  const playing = phase === "play";
  useOutingToasts(playing);
  const shutter = () => {
    ref.current?.act();
    setFlashWhite((n) => n + 1);
  };
  const r = result?.v;

  return (
    <div className={`sea sea-${game} ${playing ? "playing" : ""}`} role="dialog" aria-label={t(play.act.title)}>
      <div
        className="sea-look"
        aria-hidden
        onPointerDown={(e) => ((drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY }), e.currentTarget.setPointerCapture(e.pointerId))}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId) return;
          ref.current?.look(e.clientX - d.x, e.clientY - d.y);
          (d.x = e.clientX), (d.y = e.clientY);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      />
      <header className="sea-top">
        <b className="sea-title">
          <span aria-hidden>{play.act.emoji}</span> {t(play.act.title)}
        </b>
        {playing && v && (
          <>
            <span className="sea-stat main" aria-live="polite">
              {game === "slope" ? `${fmtNum(v.score)}%` : `${fmtNum(v.score)}/${fmtNum(v.total)}`}
            </span>
            <span className="sea-stat pts">{t("{n} pts", { n: fmtNum(Math.round(v.points)) })}</span>
            {v.timeLeft != null && <span className={`sea-stat ${v.timeLeft < 15 ? "low" : ""}`}>⏱ {clock(v.timeLeft)}</span>}
            {v.alt != null && game !== "cable" && <span className="sea-stat">↑ {t("{n} m", { n: fmtNum(Math.round(v.alt)) })}</span>}
            {v.depth != null && <span className="sea-stat">↓ {t("{n} m", { n: fmtNum(Math.round(v.depth)) })}</span>}
            {v.streak != null && v.streak > 1 && <span className="sea-stat streak">×{fmtNum(Math.min(3, 1 + 0.25 * (v.streak - 1)))}</span>}
          </>
        )}
        <span className="sea-tools">
          {(ref.current?.cams ?? 1) > 1 && phase !== "end" && (
            <button type="button" className="sea-x" onClick={() => ref.current?.cycleCam()} aria-label={t("Change the camera")} title={t("Change the camera")}>
              <Icon name="camera" size={18} />
            </button>
          )}
          <button type="button" className="sea-x" onClick={() => (playing && ref.current ? ref.current.quit() : onClose())} aria-label={playing ? t("Stop") : t("Back to the city")}>
            <Icon name="close" size={18} />
          </button>
        </span>
      </header>

      {playing && v && v.air != null && (
        <div className={`sea-bar air ${v.air < 25 ? "low" : ""}`} aria-label={t("Air")}>
          <i style={{ width: `${Math.round(v.air)}%` }} />
          <span>{v.air < 25 ? t("Low on air — swim up") : t("Air")}</span>
        </div>
      )}
      {playing && v && v.boost != null && (
        <div className="sea-bar boost" aria-label={t("Boost")}>
          <i style={{ width: `${Math.round(v.boost * 100)}%` }} />
          <span>{t("Boost")}</span>
        </div>
      )}
      {playing && v && v.speed != null && (
        <div className={`sea-speed ${v.safe != null && v.speed > v.safe ? "over" : ""}`}>
          <b>{fmtNum(Math.round(Math.abs(v.speed) * 3.6))}</b>
          <small>{t("km/h")}</small>
          {v.safe != null && <span className="sea-safe">{t("Bend ahead: {n} km/h", { n: fmtNum(Math.round(v.safe * 3.6)) })}</span>}
          {v.latG != null && v.latMax != null && (
            <span className="sea-g" aria-label={t("Sideways pull")}>
              <i style={{ width: `${Math.min(100, Math.round((v.latG / v.latMax) * 100))}%` }} className={v.latG > v.latMax * 0.8 ? "hot" : ""} />
            </span>
          )}
        </div>
      )}
      {playing && game === "cable" && (
        <>
          <div className="sea-finder" aria-hidden>
            <i />
            <i />
            <i />
            <i />
          </div>
          {v?.film != null && <span className="sea-film">🎞 {fmtNum(v.film)}</span>}
        </>
      )}
      <div ref={mark} className="sea-mark" style={{ display: "none" }} aria-hidden>
        <b>➤</b>
        <span />
      </div>
      {pop && playing && (
        <div key={`pop${pop.n}`} className={`sea-pop ${pop.bad ? "bad" : ""}`} aria-live="assertive">
          {pop.text}
          {pop.pts ? <small> +{fmtNum(pop.pts)}</small> : null}
        </div>
      )}
      {flashWhite > 0 && <div key={`flash${flashWhite}`} className="sea-flash" aria-hidden />}

      {playing && (
        <div className="sea-pad">
          {touch && <Stick className="sea-stick" onMove={(x, y) => ref.current && ((ref.current.input.ax = x), (ref.current.input.ay = y))} />}
          <div className="sea-pad-r">
            {game === "dive" && hold("rise", t("Rise"), <span aria-hidden>⤒</span>)}
            {game === "dive" && hold("sink", t("Sink"), <span aria-hidden>⤓</span>)}
            {game === "ride" && play.variant === "jetski" && hold("act", t("Boost"), <Icon name="nitro" size={26} />, "boost")}
            {game === "slope" && hold("down", t("Brake"), <b>{t("Brake")}</b>, "brake")}
            {game === "cable" && (
              <button type="button" className="sea-btn shutter" aria-label={t("Take a photo")} onClick={shutter}>
                <Icon name="camera" size={30} />
              </button>
            )}
            {!touch && game !== "cable" && game !== "dive" && game !== "slope" && <span className="sea-keys small">{t(KEYS[game])}</span>}
          </div>
        </div>
      )}

      {phase === "intro" && (
        <div className="sea-card sea-intro">
          <p className="sea-kicker">
            {cityName}
            {dot()}
            {t(GAME_LABEL[game])}
          </p>
          <h2>
            <span aria-hidden>{play.act.emoji}</span> {t(play.act.title)}
          </h2>
          <p>{t(play.variant === "tow" ? HOW_TOW : HOW[game])}</p>
          <p className="small muted">{touch ? t("Stick on the left, buttons on the right, drag anywhere else to look round.") : t(KEYS[game])}</p>
          <p className="small">
            {play.act.price ? t("The real one: about {price} a person, {h} h", { price: t("{n} toman", { n: fmtNum(play.act.price) }), h: fmtNum(play.act.hours) }) : t("The real one is free")}
            {prevBest != null && <>{dot()}🏆 {t("Your best: {n}", { n: fmtNum(prevBest) })}</>}
          </p>
          <div className="sea-row">
            <button type="button" className="btn primary" onClick={() => setPhase("count")} autoFocus>
              ▶ {t("Start")}
            </button>
            <a className="btn ghost" href={activityUrl(play.act)} target="_blank" rel="noopener noreferrer">
              {t("Book the real one ↗")}
            </a>
          </div>
        </div>
      )}
      {phase === "count" && (
        <div key={`count${count}`} className="sea-count" aria-live="assertive">
          {count > 0 ? fmtNum(count) : t("Go!")}
        </div>
      )}
      {phase === "end" && r && (
        <div className="sea-card sea-end">
          <p className="sea-stars" aria-label={t("{n} of 3 stars", { n: r.stars })}>
            {"★".repeat(r.stars)}
            <span>{"☆".repeat(3 - r.stars)}</span>
          </p>
          <h2>{endTitle(r)}</h2>
          <p className="sea-points">{t("{n} pts", { n: fmtNum(Math.round(r.points)) })}</p>
          {result.best ? <p className="sea-newbest">🏆 {t("New best!")}</p> : result.prev != null && <p className="small muted">{t("Your best: {n}", { n: fmtNum(result.prev) })}</p>}
          <dl className="sea-lines">
            {r.lines.map(([k, val]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{typeof val === "number" ? fmtNum(val) : val}</dd>
              </div>
            ))}
          </dl>
          <div className="sea-row">
            <button type="button" className="btn primary" onClick={() => setRound((n) => n + 1)} autoFocus>
              {t("Again")}
            </button>
            <button type="button" className="btn" onClick={onOther}>
              {t("Other outings")}
            </button>
          </div>
          <div className="sea-row">
            <button type="button" className="link-btn" onClick={onClose}>
              {t("Back to the city")}
            </button>
            <a className="link-btn" href={activityUrl(play.act)} target="_blank" rel="noopener noreferrer">
              {t("Book the real one ↗")}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
