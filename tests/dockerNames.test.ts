import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Caddy shares the "edge" network with other stacks: a short name like "app" there can be somebody else's container.
test("Caddy reaches the game only by names that are the game's own", () => {
  const compose = readFileSync("docker/compose.yml", "utf8");
  const upstreams = [...readFileSync("docker/Caddyfile", "utf8").matchAll(/^\s*reverse_proxy\s+([\w.-]+):\d+/gm)].map((m) => m[1]);
  assert.equal(upstreams.length, 2);
  for (const name of upstreams) {
    assert.match(name, /^streetquest-/);
    assert.ok(compose.includes(`aliases: [${name}]`), `${name} is an alias in compose.yml`);
  }
});
