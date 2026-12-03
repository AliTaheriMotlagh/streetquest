"use client";
// Swipe-to-dismiss for a card (rules: lib/swipe.ts). The card's transform is written straight to the element once
// per frame — no React render and no CSS transition while the finger is down, so it tracks the finger without lag;
// when let go it springs back or flies out, then `onOut` runs. A press that never became a drag is a tap (`onTap`).
import { useRef } from "react";
import { isDrag, swipeEnd, swipeOffset, velocity, type SwipeAxis } from "@/lib/swipe";

type Opts = { axis: SwipeAxis; onOut: () => void; onTap?: () => void; onHold?: (held: boolean) => void };

export function useSwipe<T extends HTMLElement>({ axis, onOut, onTap, onHold }: Opts) {
  const el = useRef<T>(null);
  const st = useRef<{ id: number; x0: number; y0: number; dx: number; dy: number; drag: boolean; samples: { x: number; y: number; t: number }[]; raf: number } | null>(null);
  const cb = useRef({ onOut, onTap, onHold });
  cb.current = { onOut, onTap, onHold };

  const paint = () => {
    const s = st.current, e = el.current;
    if (!s || !e) return;
    s.raf = 0;
    const o = swipeOffset(s.dx, s.dy, axis, e.offsetWidth);
    e.style.transform = `translate3d(${o.x}px, ${o.y}px, 0)`;
    e.style.opacity = String(o.opacity);
  };
  const settle = (out: false | "left" | "right" | "up") => {
    const e = el.current;
    if (!e) return;
    e.classList.remove("swiping");
    e.style.transition = "transform 0.22s cubic-bezier(.2,.8,.2,1), opacity 0.22s";
    if (out) {
      const w = e.offsetWidth + 40;
      e.style.transform = out === "up" ? "translate3d(0, -140%, 0)" : `translate3d(${out === "left" ? -w : w}px, 0, 0)`;
      e.style.opacity = "0";
      e.style.pointerEvents = "none";
      setTimeout(() => cb.current.onOut(), 200);
    } else {
      e.style.transform = "";
      e.style.opacity = "";
      setTimeout(() => e && (e.style.transition = ""), 240);
    }
  };

  const handlers = {
    onPointerDown: (ev: React.PointerEvent<T>) => {
      if (ev.button > 0 || st.current) return;
      // A button inside the card (the inbox row's ✕) does its own thing.
      const inner = (ev.target as HTMLElement).closest?.("button, a, input");
      if (inner && inner !== ev.currentTarget) return;
      st.current = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, dx: 0, dy: 0, drag: false, samples: [{ x: ev.clientX, y: ev.clientY, t: ev.timeStamp }], raf: 0 };
      cb.current.onHold?.(true);
    },
    onPointerMove: (ev: React.PointerEvent<T>) => {
      const s = st.current;
      if (!s || s.id !== ev.pointerId) return;
      s.dx = ev.clientX - s.x0;
      s.dy = ev.clientY - s.y0;
      s.samples.push({ x: ev.clientX, y: ev.clientY, t: ev.timeStamp });
      if (s.samples.length > 8) s.samples.shift();
      if (!s.drag) {
        if (!isDrag(s.dx, s.dy, axis)) return;
        s.drag = true;
        el.current?.setPointerCapture(ev.pointerId);
        el.current?.classList.add("swiping", "held");
        if (el.current) el.current.style.transition = "none";
      }
      if (!s.raf) s.raf = requestAnimationFrame(paint);
    },
    onPointerUp: (ev: React.PointerEvent<T>) => {
      const s = st.current;
      if (!s || s.id !== ev.pointerId) return;
      st.current = null;
      if (s.raf) cancelAnimationFrame(s.raf);
      cb.current.onHold?.(false);
      if (!s.drag) return void cb.current.onTap?.();
      const { vx, vy } = velocity(s.samples);
      const end = swipeEnd(s.dx, s.dy, vx, vy, axis, el.current?.offsetWidth ?? 300);
      settle(end.out ? end.dir : false);
    },
    onPointerCancel: () => {
      const s = st.current;
      st.current = null;
      if (s?.raf) cancelAnimationFrame(s.raf);
      cb.current.onHold?.(false);
      if (s?.drag) settle(false);
    },
  };
  return { ref: el, handlers };
}
