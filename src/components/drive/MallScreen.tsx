"use client";
// The HUD over the 3D mall (scene: mall3d.ts; rules: lib/mall.ts). Kept simple:
//  intro — the mall's name, how many shops (and how many are real stores round here), two buttons: walk round, or
//          the Haft-sin hunt (find the seven things of the Nowruz table hidden round the mall, against the clock);
//  walk  — the floor you're on, a directory (tap a shop: you walk there), at a shop's door a card — a real store
//          can be walked into (its room in 3D, ShopScreen), the others only say their trade; the stick and drag to
//          look on phones, WASD / arrows on a keyboard, tap the floor or a shop to walk there;
//  hunt  — the seven as a row of slots that fill in, the clock, a hint button (three a hunt);
//  end   — stars, the time, your best, again / walk round / leave.
// Drive draws the mall instead of the city while this is open (Drive `openMall`/`closeMall`); a store's room opened
// from here draws over it and the mall waits underneath (`hidden`).
import { useEffect, useRef, useState } from "react";
import { fmtNum, getLocale, t } from "@/lib/i18n";
import { HAFTSIN, HUNT, huntBestKey, huntCount, huntStars, type Front, type HuntState, type MallShop } from "@/lib/mall";
import { sfx } from "../game/sfx";
import { Icon } from "./icons";
import { Stick, useOutingToasts } from "./Stick";
import type { Mall, MallInput, MallSpec, MallView } from "./mall3d";

export type MallApi = { open: (spec: Omit<MallSpec, "lite">) => Mall | null; close: () => void };

const clock = (s: number) => `${fmtNum(Math.floor(s / 60))}:${fmtNum(Math.floor(s % 60), getLocale(), { minimumIntegerDigits: 2 })}`;

function readBest(id: string): number | null {
  try {
    const v = Number(localStorage.getItem(huntBestKey(id)));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function MallScreen({ spec, mall, hidden, onClose, onEnter }: { spec: Omit<MallSpec, "lite">; mall: MallApi; hidden: boolean; onClose: () => void; onEnter: (shop: MallShop, f: Front) => void }) {
  const [phase, setPhase] = useState<"intro" | "walk" | "hunt" | "end">("intro");
  const [view, setView] = useState<MallView | null>(null);
  const [dir, setDir] = useState(false);
  useOutingToasts(!hidden && (phase === "walk" || phase === "hunt"));
  const [pop, setPop] = useState<{ i: number; n: number } | null>(null);
  const [result, setResult] = useState<{ h: HuntState; stars: number; best: boolean; prev: number | null } | null>(null);
  const ref = useRef<Mall | null>(null);
  const mark = useRef<HTMLDivElement>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const hiddenRef = useRef(hidden);
  hiddenRef.current = hidden;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const touch = typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;
  const huntN = useRef(0);

  useEffect(() => {
    const m = mall.open(spec);
    if (!m) return void closeRef.current();
    ref.current = m;
    let n = 0;
    m.onFound = (i) => (setPop({ i, n: ++n }), sfx("gem"));
    m.onHuntEnd = (h) => {
      const stars = huntStars(h), prev = readBest(spec.id), best = stars > 0 && (prev == null || stars > prev);
      if (best)
        try {
          localStorage.setItem(huntBestKey(spec.id), String(stars));
        } catch {
          /* private mode */
        }
      setResult({ h, stars, best, prev });
      setPhase("end");
      m.paused = true;
      sfx(stars === 3 ? "win" : stars ? "reward" : "lose");
    };
    const id = setInterval(() => setView(m.view()), 120);
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const el = mark.current, k = m.marker();
      if (!el) return;
      if (!k || hiddenRef.current || phaseRef.current === "intro" || phaseRef.current === "end") return void (el.style.display = "none");
      el.style.display = "";
      el.style.left = `${(k.x + 1) * 50}%`;
      el.style.top = `${(1 - k.y) * 50}%`;
      el.classList.toggle("edge", !k.on);
      el.classList.toggle("hint", k.hint);
      const arrow = el.querySelector<HTMLElement>("b"), dist = el.querySelector<HTMLElement>("span");
      if (arrow) arrow.style.transform = `rotate(${Math.atan2(-k.y, k.x)}rad)`;
      if (dist) dist.textContent = t("{n} m", { n: fmtNum(Math.round(k.dist)) });
    };
    raf = requestAnimationFrame(frame);
    return () => {
      clearInterval(id);
      cancelAnimationFrame(raf);
      ref.current = null;
      mall.close();
    };
  }, [spec.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // A store's room is open over the mall: the mall waits.
  useEffect(() => {
    const m = ref.current;
    if (m) m.paused = hidden || phase === "intro" || phase === "end";
  }, [hidden, phase]);

  const walk = () => {
    const m = ref.current;
    if (!m) return;
    m.stopHunt();
    m.start();
    setResult(null);
    setPhase("walk");
  };
  const hunt = () => {
    const m = ref.current;
    if (!m) return;
    m.startHunt(Date.now() % 100000 + ++huntN.current);
    m.start();
    setResult(null);
    setPop(null);
    setPhase("hunt");
    sfx("go");
  };
  const leave = () => {
    if (phaseRef.current === "hunt") {
      ref.current?.stopHunt();
      return setPhase("walk");
    }
    onClose();
  };
  const inShop = useRef<Front | null>(null);
  const enter = () => {
    const f = ref.current?.view().front;
    if (!f?.shop.real) return;
    inShop.current = f;
    onEnter(f.shop, f);
  };
  // Back out of a store's room: facing the walkway, not the shop's door.
  useEffect(() => {
    if (hidden || !inShop.current) return;
    ref.current?.faceOut(inShop.current);
    inShop.current = null;
  }, [hidden]);

  // Keyboard: WASD / arrows (A D step aside, ← → turn), Shift runs, E or B walks into the shop, H hint, M directory.
  useEffect(() => {
    const MAP: Record<string, keyof MallInput> = { w: "fwd", arrowup: "fwd", s: "back", arrowdown: "back", a: "left", d: "right", arrowleft: "turnL", arrowright: "turnR", shift: "run" };
    const on = (down: boolean) => (e: KeyboardEvent) => {
      if (hiddenRef.current || (e.target as HTMLElement | null)?.closest?.("input, textarea")) return;
      const k = e.key.toLowerCase(), m = ref.current;
      const eat = () => (e.preventDefault(), e.stopImmediatePropagation());
      if (down && k === "escape") return eat(), dirRef.current ? setDir(false) : leave();
      if (!m) return;
      if (phaseRef.current === "intro" && down && (k === "enter" || k === " ")) return eat(), walk();
      if (down && (k === "e" || k === "b")) return eat(), enter();
      if (down && k === "h") return eat(), m.hint() && sfx("beep");
      if (down && k === "m") return eat(), setDir((v) => !v);
      const what = MAP[k];
      if (!what) return;
      eat();
      (m.input as Record<string, unknown>)[what] = down;
    };
    const kd = on(true), ku = on(false);
    const off = () => ref.current && Object.assign(ref.current.input, { fwd: false, back: false, left: false, right: false, turnL: false, turnR: false, run: false, ax: 0, ay: 0 });
    addEventListener("keydown", kd, true);
    addEventListener("keyup", ku, true);
    addEventListener("blur", off);
    return () => (removeEventListener("keydown", kd, true), removeEventListener("keyup", ku, true), removeEventListener("blur", off));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dirRef = useRef(dir);
  dirRef.current = dir;

  // Drag to look; a short tap walks to what's under it.
  const drag = useRef<{ id: number; x: number; y: number; sx: number; sy: number; t: number } | null>(null);
  const v = view, h = v?.hunt ?? null, moving = phase === "walk" || phase === "hunt";
  const fronts = ref.current?.layout.fronts ?? [];
  const real = fronts.filter((f) => f.shop.real).length;
  const best = readBest(spec.id);

  return (
    <div className={`sea mall ${moving ? "playing" : ""} ${phase === "hunt" ? "hunting" : ""}`} role="dialog" aria-label={spec.name} style={hidden ? { display: "none" } : undefined}>
      <div
        className="sea-look"
        aria-hidden
        onPointerDown={(e) => ((drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() }), e.currentTarget.setPointerCapture(e.pointerId))}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId || !moving) return;
          ref.current?.look(e.clientX - d.x, e.clientY - d.y);
          (d.x = e.clientX), (d.y = e.clientY);
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || !moving || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 10 || performance.now() - d.t > 350) return;
          const r = e.currentTarget.getBoundingClientRect();
          const hit = ref.current?.tap(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
          if (hit) sfx("tap");
        }}
        onPointerCancel={() => (drag.current = null)}
      />
      <header className="sea-top">
        <b className="sea-title">
          <span aria-hidden>🛍️</span> {spec.name}
        </b>
        {moving && v && <span className="sea-stat">{v.floor ? t("First floor") : t("Ground floor")}</span>}
        {phase === "hunt" && h && (
          <span className={`sea-stat ${HUNT.time - h.t < 30 ? "low" : ""}`} aria-live="polite">
            ⏱ {clock(Math.max(0, HUNT.time - h.t))}
          </span>
        )}
        {phase === "hunt" && h && (
          <span className="mall-slots" aria-label={t("{n} of 7 found", { n: fmtNum(huntCount(h)) })}>
            {HAFTSIN.map((it, i) => (
              <span key={it.id} className={h.found[i] ? "on" : ""} title={h.found[i] ? t(it.label) : undefined}>
                {it.emoji}
              </span>
            ))}
          </span>
        )}
        <span className="sea-tools">
          {moving && (
            <button type="button" className="sea-x" onClick={() => setDir((d) => !d)} aria-label={t("Directory")} title={t("Directory")}>
              <Icon name="list" size={18} />
            </button>
          )}
          <button type="button" className="sea-x" onClick={leave} aria-label={phase === "hunt" ? t("Stop the hunt") : t("Leave the mall")} title={phase === "hunt" ? t("Stop the hunt") : t("Leave the mall")}>
            <Icon name="close" size={18} />
          </button>
        </span>
      </header>


      <div ref={mark} className="sea-mark mall-mark" style={{ display: "none" }} aria-hidden>
        <b>➤</b>
        <span />
      </div>

      {pop && phase === "hunt" && (
        <div key={`pop${pop.n}`} className="sea-pop" aria-live="assertive">
          {HAFTSIN[pop.i]!.emoji} {t(HAFTSIN[pop.i]!.label)}
        </div>
      )}

      {moving && v?.front && !dir && (
        <div className="mall-front">
          <span className="ic" aria-hidden style={{ background: v.front.shop.color }}>
            {v.front.shop.emoji}
          </span>
          <span className="grow">
            <b>{v.front.shop.real ? v.front.shop.name : t(v.front.shop.name)}</b>
            <small>{v.front.shop.real ? t("A real store round here") : t("Window shopping")}</small>
          </span>
          {v.front.shop.real && (
            <button type="button" className="btn primary small" onClick={enter}>
              {t("Walk in")}
            </button>
          )}
        </div>
      )}

      {moving && !dir && (
        <div className="sea-pad">
          {touch && <Stick className="sea-stick" onMove={(x, y) => ref.current && ((ref.current.input.ax = x), (ref.current.input.ay = y))} />}
          <div className="sea-pad-r">
            {phase === "hunt" && (
              <button type="button" className="sea-btn mall-hint" disabled={!v?.hints} onClick={() => ref.current?.hint() && sfx("beep")} aria-label={t("Hint")}>
                💡<small>{fmtNum(v?.hints ?? 0)}</small>
              </button>
            )}
            {!touch && <span className="sea-keys small">{t("WASD or arrows · drag to look · tap a shop to walk there · E walks in · M directory")}</span>}
          </div>
        </div>
      )}

      {dir && (
        <div className="sea-card mall-dir" role="dialog" aria-label={t("Directory")}>
          <div className="mall-dir-h">
            <b>{t("Directory")}</b>
            <button type="button" className="sea-x" onClick={() => setDir(false)} aria-label={t("Close")}>
              <Icon name="close" size={16} />
            </button>
          </div>
          {([0, 1] as const).map((fl) => (
            <div key={fl}>
              <p className="sea-kicker">{fl ? t("First floor") : t("Ground floor")}</p>
              <div className="mall-dir-list">
                {fronts
                  .filter((f) => f.floor === fl)
                  .map((f) => (
                    <button key={f.i} type="button" onClick={() => (ref.current?.goTo(f), setDir(false), sfx("tap"))}>
                      <span aria-hidden>{f.shop.emoji}</span>
                      <span className="grow">{f.shop.real ? f.shop.name : t(f.shop.name)}</span>
                      {f.shop.real && <span className="mall-real">{t("Real")}</span>}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {phase === "intro" && (
        <div className="sea-card sea-intro">
          <p className="sea-kicker">{t("{n} shops · {m} real stores from round here", { n: fmtNum(fronts.length), m: fmtNum(real) })}</p>
          <h2>
            <span aria-hidden>🛍️</span> {spec.name}
          </h2>
          <p>{t("Walk round two floors of shops — the real ones near you are lit up and you can walk in. Or hunt for the seven things of the Haft-sin table hidden round the mall.")}</p>
          <p className="small muted">{touch ? t("Stick to walk, drag to look round, tap a shop or the floor to walk there.") : t("WASD or arrows · drag to look · tap a shop to walk there · E walks in · M directory")}</p>
          <div className="sea-row">
            <button type="button" className="btn primary" onClick={walk} autoFocus>
              🚶 {t("Walk round")}
            </button>
            <button type="button" className="btn" onClick={hunt}>
              🌱 {t("Haft-sin hunt")}
              {best != null && <small> {"★".repeat(best)}</small>}
            </button>
          </div>
        </div>
      )}

      {phase === "end" && result && (
        <div className="sea-card sea-end">
          <p className="sea-stars" aria-label={t("{n} of 3 stars", { n: result.stars })}>
            {"★".repeat(result.stars)}
            <span>{"☆".repeat(3 - result.stars)}</span>
          </p>
          <h2>{result.h.done === "all" ? t("The Haft-sin table is laid!") : t("Time's up")}</h2>
          <p className="sea-points">{t("{n} of 7 found", { n: fmtNum(huntCount(result.h)) })}</p>
          {result.best ? <p className="sea-newbest">🏆 {t("New best!")}</p> : result.prev != null && <p className="small muted">{t("Your best: {n}", { n: "★".repeat(result.prev) })}</p>}
          <dl className="sea-lines">
            <div>
              <dt>{t("Time")}</dt>
              <dd>{clock(result.h.t)}</dd>
            </div>
            <div>
              <dt>{t("Three stars")}</dt>
              <dd>{t("all seven inside {t}", { t: clock(HUNT.three) })}</dd>
            </div>
          </dl>
          <div className="sea-row">
            <button type="button" className="btn primary" onClick={hunt} autoFocus>
              {t("Again")}
            </button>
            <button type="button" className="btn" onClick={walk}>
              {t("Walk round")}
            </button>
          </div>
          <div className="sea-row">
            <button type="button" className="link-btn" onClick={onClose}>
              {t("Leave the mall")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
