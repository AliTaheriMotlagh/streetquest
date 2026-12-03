// Our own TURN relay's credentials (lib/turnCreds.ts) must be exactly what coturn's use-auth-secret checks.
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { turnCreds, turnUrls } from "@/lib/turnCreds";

describe("TURN credentials", () => {
  it("username is expiry:who, password is base64 HMAC-SHA1 of it", async () => {
    const now = Date.parse("2026-12-03T00:00:00Z");
    const c = await turnCreds("s3cret", "user1", 3600, now);
    assert.equal(c.username, `${now / 1000 + 3600}:user1`);
    assert.equal(c.credential, createHmac("sha1", "s3cret").update(c.username).digest("base64"));
  });
  it("UDP and TCP on 3478, TLS only when asked", () => {
    assert.deepEqual(turnUrls("example.org"), ["turn:example.org:3478?transport=udp", "turn:example.org:3478?transport=tcp"]);
    assert.equal(turnUrls("example.org", true).length, 3);
  });
});
