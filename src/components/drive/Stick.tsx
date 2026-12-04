"use client";
// A floating thumb stick for phones (the 3D outings; any screen that wants one): it rests faded in its corner,
// jumps to wherever the thumb lands inside its zone, and follows it — the knob is moved straight on the element
// each move (no React render), so it never lags. Output x right, y up, −1…1, with a small dead zone.
import { useEffect, useRef } from "react";

const R = 52, DEAD = 0.1;
const shape = (v: number) => (Math.abs(v) < DEAD ? 0 : (Math.sign(v) * (Math.abs(v) - DEAD)) / (1 - DEAD));

/**
 * While an outing or the mall is played: `html.in-outing` keeps toasts small, under the outing's header and
 * pass-through (app/drive-talk.css), so a notification never covers the stick or takes a thumb's touch.
 */
export function useOutingToasts(on: boolean) {
  useEffect(() => {
    if (!on) return;
    document.documentElement.classList.add("in-outing");
    return () => document.documentElement.classList.remove("in-outing");
  }, [on]);
}

export function Stick({ onMove, className = "" }: { onMove: (x: number, y: number) => void; className?: string }) {
  const zone = useRef<HTMLDivElement>(null), base = useRef<HTMLDivElement>(null), knob = useRef<HTMLElement>(null);
  const st = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const put = (dx: number, dy: number) => {
    if (knob.current) knob.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const end = () => {
    st.current = null;
    put(0, 0);
    base.current?.classList.remove("live");
    if (base.current) base.current.style.left = base.current.style.top = "";
    onMove(0, 0);
  };
  return (
    <div
      ref={zone}
      className={`stick-zone ${className}`}
      aria-hidden
      onPointerDown={(e) => {
        if (st.current) return;
        const z = zone.current!.getBoundingClientRect();
        st.current = { id: e.pointerId, cx: e.clientX, cy: e.clientY };
        zone.current!.setPointerCapture(e.pointerId);
        if (base.current) {
          base.current.style.left = `${e.clientX - z.left}px`;
          base.current.style.top = `${e.clientY - z.top}px`;
          base.current.classList.add("live");
        }
        e.preventDefault();
      }}
      onPointerMove={(e) => {
        const s = st.current;
        if (!s || s.id !== e.pointerId) return;
        let dx = e.clientX - s.cx, dy = e.clientY - s.cy;
        const l = Math.hypot(dx, dy);
        if (l > R) (dx *= R / l), (dy *= R / l);
        put(dx, dy);
        onMove(shape(dx / R), shape(-dy / R));
      }}
      onPointerUp={(e) => st.current?.id === e.pointerId && end()}
      onPointerCancel={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={base} className="stick-base">
        <i ref={knob} />
      </div>
    </div>
  );
}
