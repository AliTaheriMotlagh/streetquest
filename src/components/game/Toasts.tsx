"use client";
// Banners at the top of the screen. Each one has an icon (the message's own leading
// emoji, or its category's), a title, an optional line under it and a thin bar showing
// how long it stays. Tap opens what it's about (a notification's link) or dismisses it;
// swipe it up or sideways to dismiss (it follows the finger, a flick is enough; held, it doesn't time out). The newest sits on top, at most three at once.
import { t } from "@/lib/i18n";
import type { Toast } from "./ui";
import { useSwipe } from "./useSwipe";

/** Toasts a finger is on: they don't time out until let go (Game's timer looks here). */
export const heldToasts = new Set<number>();

/** How long a toast stays, by kind (errors stay a little longer). */
export const toastLife = (n: Toast) => (n.kind === "error" ? 4500 : n.body ? 4200 : 3400);

export const KIND_ICON: Record<string, string> = { reward: "🎁", social: "💬", delivery: "📦", event: "⚔️", info: "📣", error: "⚠️" };
const LEAD = /^((?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2})(?:️|⃣|‍(?:\p{Extended_Pictographic}|️))*)\s*/u;

/** "🔫 Ana shot you" → ["🔫", "Ana shot you"]; plain text gets its category icon. */
export function splitIcon(title: string, kind?: string): [string, string] {
  const m = LEAD.exec(title);
  return m && m[0].length < title.length ? [m[1], title.slice(m[0].length)] : [KIND_ICON[kind ?? "info"] ?? "📣", title];
}

export function Toasts({ toasts, onDismiss, onOpen }: { toasts: (Toast & { out?: boolean })[]; onDismiss: (id: number | undefined) => void; onOpen: (link: string) => void }) {
  const shown = toasts.slice(-3).reverse();
  return (
    <div className="toasts" aria-live="polite">
      {shown.map((x, i) => (
        <ToastCard key={x.id} x={x} depth={i} onDismiss={() => onDismiss(x.id)} onOpen={x.link ? () => (onOpen(x.link!), onDismiss(x.id)) : undefined} />
      ))}
    </div>
  );
}

function ToastCard({ x, depth, onDismiss, onOpen }: { x: Toast & { out?: boolean }; depth: number; onDismiss: () => void; onOpen?: () => void }) {
  const [icon, title] = splitIcon(x.title, x.kind);
  const { ref, handlers } = useSwipe<HTMLDivElement>({
    axis: "up",
    onOut: onDismiss,
    onTap: () => (onOpen ?? onDismiss)(),
    onHold: (held) => x.id !== undefined && (held ? heldToasts.add(x.id) : heldToasts.delete(x.id)),
  });
  return (
    <div
      ref={ref}
      className={`toast ${x.kind ?? "info"} ${x.out ? "out" : ""} ${onOpen ? "linked" : ""}`}
      style={{ ["--life" as string]: `${toastLife(x)}ms`, ["--depth" as string]: depth }}
      role={x.kind === "error" ? "alert" : "status"}
      title={onOpen ? t("Tap to open") : t("Tap to dismiss")}
      {...handlers}
    >
      <span className="toast-ic">{icon}</span>
      <div className="toast-txt">
        <b>{title}</b>
        {x.body && <span>{x.body}</span>}
      </div>
      {onOpen && <span className="toast-go" aria-hidden="true">›</span>}
      <i className="toast-life" />
    </div>
  );
}
