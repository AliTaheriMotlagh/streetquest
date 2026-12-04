// My tickets (/api/tickets, server/tickets.ts): save, list, the same trip added twice edits it, the calendar file,
// other players can't see them, and a due reminder reaches the inbox (the sync / list backstop sends it).
import { expect, test } from "@playwright/test";
import { Player } from "../helpers";

type Ticket = { id: string; title: string; at: number; remind: number[]; sent: number[]; code: string | null; source: string | null };

test("save, list, edit by source, calendar file, private", async ({ baseURL }) => {
  const [a, b] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  const at = Date.now() + 2 * 86_400_000;
  const saved = await a.post<{ ticket: Ticket }>("/api/tickets", { action: "save", kind: "flight", title: "Tehran → Kish", at, place: "Mehrabad", source: "flight:123:x", people: 2 });
  expect(saved.status).toBe(200);
  expect(saved.data.ticket).toMatchObject({ title: "Tehran → Kish", remind: [1440, 180], sent: [] });
  // The same trip again (same source) updates it, never a second ticket.
  const again = await a.post<{ ticket: Ticket }>("/api/tickets", { action: "save", kind: "flight", title: "Tehran → Kish", at, code: "QX7", source: "flight:123:x" });
  expect(again.data.ticket.id).toBe(saved.data.ticket.id);
  const list = await a.get<{ tickets: Ticket[] }>("/api/tickets");
  expect(list.data.tickets.filter((x) => x.source === "flight:123:x")).toHaveLength(1);
  expect(list.data.tickets[0].code).toBe("QX7");

  const ics = await a.ctx.get(`/api/tickets?ics=${saved.data.ticket.id}`);
  expect(ics.status()).toBe(200);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("TRIGGER:-PT180M");

  expect((await b.get(`/api/tickets?ics=${saved.data.ticket.id}`)).status).toBe(404);
  expect((await b.get<{ tickets: Ticket[] }>("/api/tickets")).data.tickets).toHaveLength(0);
  await b.post("/api/tickets", { action: "remove", id: saved.data.ticket.id });
  expect((await a.get<{ tickets: Ticket[] }>("/api/tickets")).data.tickets).toHaveLength(1);

  expect((await a.post("/api/tickets", { action: "save", kind: "cinema", title: " ", at })).status).toBe(400);
  expect((await a.post("/api/tickets", { action: "save", kind: "cinema", title: "Old", at: Date.now() - 5 * 86_400_000 })).status).toBe(400);
  await a.post("/api/tickets", { action: "remove", id: saved.data.ticket.id });
  expect((await a.get<{ tickets: Ticket[] }>("/api/tickets")).data.tickets).toHaveLength(0);
  await Promise.all([a.dispose(), b.dispose()]);
});

test("a due reminder lands in the inbox once", async ({ baseURL }) => {
  const p = await Player.create(baseURL!);
  // Its 10-minute reminder falls due in ~3 s.
  const at = Date.now() + 10 * 60_000 + 3_000;
  const saved = await p.post<{ ticket: Ticket }>("/api/tickets", { action: "save", kind: "cinema", title: "Film night", at, remind: [10], code: "C9" });
  expect(saved.data.ticket.sent).toEqual([]);
  await new Promise((r) => setTimeout(r, 4_000));
  await p.get("/api/tickets"); // the backstop: this player's due reminders
  let found: { title: string; body: string | null; link: string | null }[] = [];
  for (let i = 0; i < 20 && !found.length; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const n = await p.get<{ items: { title: string; body: string | null; link: string | null }[] }>("/api/notifications");
    found = (n.data.items ?? []).filter((x) => x.title.includes("Film night"));
  }
  expect(found).toHaveLength(1);
  expect(found[0].title).toMatch(/10/);
  expect(found[0].link).toBe("tickets");
  expect(found[0].body).toContain("C9");
  const after = await p.get<{ tickets: Ticket[] }>("/api/tickets");
  expect(after.data.tickets[0].sent).toEqual([10]);
  await p.dispose();
});
