// The egress hop abroad (relay/egress/worker.mjs): keyed, allow-listed, never an open proxy.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
// @ts-expect-error plain JS module without types
import worker, { hostAllowed, sameKey, targetOf, hostsOf } from "../relay/egress/worker.mjs";

const KEY = "k".repeat(24);

describe("egress worker", () => {
  it("only takes the exact key (16+ characters)", () => {
    assert.equal(sameKey(KEY, KEY), true);
    assert.equal(sameKey("k".repeat(23), KEY), false);
    assert.equal(sameKey("short", "short"), false);
  });
  it("only asks allowed hosts by name — no IPs, ports or look-alikes", () => {
    const hosts = ["cinematicket.org"];
    assert.equal(hostAllowed("cinematicket.org", hosts), true);
    assert.equal(hostAllowed("api.cinematicket.org", hosts), true);
    assert.equal(hostAllowed("evilcinematicket.org", hosts), false);
    assert.equal(hostAllowed("cinematicket.org:8080", hosts), false);
    assert.equal(hostAllowed("127.0.0.1", ["127.0.0.1"]), false);
  });
  it("builds the https target with path and query", () => {
    const u = targetOf(`/${KEY}/https/cinematicket.org/api/v1/cinematicket/home/cinemas/`, "?page_size=100", KEY, ["cinematicket.org"]);
    assert.equal(u?.href, "https://cinematicket.org/api/v1/cinematicket/home/cinemas/?page_size=100");
    assert.equal(targetOf(`/${KEY}/http/cinematicket.org/x`, "", KEY, ["cinematicket.org"]), null, "https only");
    assert.equal(targetOf(`/wrong-key-wrong-key-xx/https/cinematicket.org/x`, "", KEY, ["cinematicket.org"]), null);
    assert.equal(targetOf(`/${KEY}/https/example.com/x`, "", KEY, ["cinematicket.org"]), null);
  });
  it("defaults to cinematicket only", () => {
    assert.deepEqual(hostsOf({}), ["cinematicket.org"]);
    assert.deepEqual(hostsOf({ EGRESS_HOSTS: " a.ir , b.com" }), ["a.ir", "b.com"]);
  });
  it("answers 404 to a wrong key without asking anyone, and passes no cookies on", async () => {
    const real = globalThis.fetch;
    let asked: Request | null = null;
    globalThis.fetch = (async (u: URL, init: RequestInit) => {
      asked = new Request(u, init);
      return new Response("{}", { status: 200, headers: { "content-type": "application/json", "set-cookie": "a=b" } });
    }) as typeof fetch;
    try {
      const env = { EGRESS_KEY: KEY };
      const bad = await worker.fetch(new Request("https://w.dev/nope-nope-nope-nope/https/cinematicket.org/x"), env);
      assert.equal(bad.status, 404);
      assert.equal(asked, null);
      const ok = await worker.fetch(new Request(`https://w.dev/${KEY}/https/cinematicket.org/x?y=1`, { headers: { cookie: "s=1", authorization: "Bearer t", accept: "application/json" } }), env);
      assert.equal(ok.status, 200);
      assert.equal(ok.headers.get("set-cookie"), null);
      assert.equal(ok.headers.get("cache-control"), "no-store");
      assert.equal(asked!.headers.get("cookie"), null);
      assert.equal(asked!.headers.get("authorization"), null);
      assert.equal(asked!.headers.get("accept"), "application/json");
      const put = await worker.fetch(new Request(`https://w.dev/${KEY}/https/cinematicket.org/x`, { method: "PUT" }), env);
      assert.equal(put.status, 405);
    } finally {
      globalThis.fetch = real;
    }
  });
});
