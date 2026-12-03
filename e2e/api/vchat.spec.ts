// Random video chat (/api/vchat, server/vchat.ts): two people looking are matched as one call (no ring),
// Next ends it and never pairs the same two again right away, "near me" keeps far people apart, reports
// block and enough of them keep someone out. The tests share one queue: run serially, leave at the end.
import { expect, test } from "@playwright/test";
import { Player } from "../helpers";

test.describe.configure({ mode: "serial" });

type State = { state: "waiting" | "idle"; waiting: number } | { state: "matched"; callId: string; role: "caller" | "callee"; peer: { id: string; username: string; near: string | null }; iceServers: unknown[] };
const join = (p: Player, near = false) => p.post<State>("/api/vchat", { action: "join", near, lang: "fa" });
const poll = (p: Player) => p.get<State>("/api/vchat");
const leave = (...ps: Player[]) => Promise.all(ps.map((p) => p.post("/api/vchat", { action: "leave" })));
const matched = (s: State) => (s.state === "matched" ? s : null);

test("two people looking are matched into one call, no ringing", async ({ baseURL }) => {
  const [a, b] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!)]);
  const [aId, bId] = [(await a.me()).id, (await b.me()).id];
  expect((await join(a)).data.state).toBe("waiting");
  const m = matched((await join(b)).data)!;
  expect(m).toBeTruthy();
  expect(m.role).toBe("caller");
  expect(m.peer.id).toBe(aId);
  expect(m.iceServers.length).toBeGreaterThan(0);

  // The one waiting finds out on its next poll, as the callee of the same call.
  const n = matched((await poll(a)).data)!;
  expect(n).toMatchObject({ callId: m.callId, role: "callee", peer: { id: bId } });

  // It's an ordinary live call: signals flow, nothing rings, a friend calling either gets "busy".
  const call = await a.get<{ status: string }>(`/api/calls?id=${m.callId}`);
  expect(call.data.status).toBe("ACTIVE");
  await b.post("/api/calls", { action: "signal", callId: m.callId, signals: [{ kind: "offer", data: "v=0" }] });
  expect((await a.get<{ signals: { kind: string }[] }>(`/api/calls?id=${m.callId}`)).data.signals.map((s) => s.kind)).toEqual(["offer"]);
  expect((await a.get<{ call: unknown }>(`/api/sync?since=${Date.now()}`)).data.call).toBeNull();

  // Next: the call ends with "skip" for the other side.
  await b.post("/api/calls", { action: "end", callId: m.callId, reason: "skip" });
  expect((await a.get<{ status: string; endReason: string }>(`/api/calls?id=${m.callId}`)).data).toMatchObject({ status: "ENDED", endReason: "skip" });

  // Both look again: not paired with each other again so soon.
  expect((await join(a)).data.state).toBe("waiting");
  expect((await join(b)).data.state).toBe("waiting");
  // Someone new is.
  const c = await Player.create(baseURL!);
  const mc = matched((await join(c)).data)!;
  expect([aId, bId]).toContain(mc.peer.id);
  await leave(a, b, c);
});

test("near me: only people within about 50 km", async ({ baseURL }) => {
  const [a, b, c] = await Promise.all([Player.create(baseURL!), Player.create(baseURL!), Player.create(baseURL!)]);
  await a.goTo({ lat: 35.7, lng: 51.4 }); // Tehran
  await b.goTo({ lat: 29.6, lng: 52.5 }); // Shiraz
  await c.goTo({ lat: 35.83, lng: 50.99 }); // Karaj
  expect((await join(a, true)).data.state).toBe("waiting");
  expect((await join(b)).data.state).toBe("waiting");
  const m = matched((await join(c)).data)!;
  expect(m.peer.id).toBe((await a.me()).id);
  expect(m.peer.near).toBe("near");
  await leave(a, b, c);
});

test("reports block, and enough of them keep someone out", async ({ baseURL }) => {
  const bad = await Player.create(baseURL!);
  for (let i = 0; i < 3; i++) {
    const r = await Player.create(baseURL!);
    expect((await join(bad)).data.state).toBe("waiting");
    const m = matched((await join(r)).data)!;
    expect(m.peer.id).toBe((await bad.me()).id);
    expect((await r.post("/api/vchat", { action: "block", callId: m.callId, reason: "abuse" })).status).toBe(200);
    expect((await bad.get<{ status: string; endReason: string }>(`/api/calls?id=${m.callId}`)).data).toMatchObject({ status: "ENDED", endReason: "report" });
    // A reporter never meets them again.
    await join(r);
    await leave(r);
  }
  const shut = await join(bad);
  expect(shut.status).toBe(403);
  // Only the two sides of a random chat can block through it.
  expect((await bad.post("/api/vchat", { action: "block", callId: "nope" })).status).toBe(404);
  await leave(bad);
});
