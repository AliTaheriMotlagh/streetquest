import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const caddyfile = readFileSync("docker/Caddyfile", "utf8");
const compose = readFileSync("docker/compose.yml", "utf8");

test("one-server Caddyfile has a snippet for every CADDY_TLS mode (auto default + cloudflare DNS)", () => {
  assert.match(caddyfile, /import tls-\{\$CADDY_TLS:auto\}/);
  assert.match(caddyfile, /^\(tls-auto\) \{/m);
  assert.match(caddyfile, /^\(tls-cloudflare\) \{[\s\S]*?dns cloudflare \{env\.CF_DNS_API_TOKEN\}/m);
});

test("one-server compose hands Caddy its TLS mode, DNS token and the plugin image", () => {
  assert.match(compose, /CADDY_TLS: \$\{CADDY_TLS:-auto\}/);
  assert.match(compose, /CF_DNS_API_TOKEN: \$\{CF_DNS_API_TOKEN:-\}/);
  assert.match(compose, /image: streetquest-caddy:\$\{CADDY_TAG:-latest\}/);
});

test("Caddy serves the other stacks on the box (Supermarket marketplace): site folder, shared network", () => {
  // The import comes after the TLS snippets, so the site files can use them.
  assert.ok(caddyfile.indexOf("import /etc/caddy/sites/*.caddy") > caddyfile.indexOf("(tls-cloudflare)"));
  assert.match(compose, /- \.\/sites:\/etc\/caddy\/sites:ro/);
  assert.match(compose, /networks: \[default, edge\]/);
  assert.match(compose, /edge:\n\s+name: edge\n\s+external: true/);
});

test("the marketplace stack reaches Caddy on the shared network under the name its site file uses", () => {
  const market = readFileSync("docker/market/compose.yml", "utf8");
  const install = readFileSync("docker/market/install.sh", "utf8");
  assert.match(market, /edge: \{ aliases: \[supermarket-market\] \}/);
  assert.match(install, /reverse_proxy supermarket-market:3400/);
  assert.match(install, /import tls-\{\\\$CADDY_TLS:auto\}/);
  assert.match(install, /header_up X-Real-IP \{remote_host\}/);
});
