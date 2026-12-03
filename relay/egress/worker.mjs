// Egress hop abroad (a Cloudflare Worker) for the sites that refuse the server's own address.
// The one server is in an Iranian datacenter (Arvan); a few sites drop that range (cinematicket.org: no TCP
// at all from Arvan, fine from abroad). The app reaches them through this Worker instead:
//
//   CINEMATICKET_URL=https://streetquest-egress.<account>.workers.dev/<EGRESS_KEY>/https/cinematicket.org/api/v1
//
// Same address shape as relay/relay.mjs's generic route (/<key>/https/<host>/<path?query>), so any site's
// *_URL (or RELAY_URL + RELAY_FOR) can point here. Deploy: `npm run egress:deploy` (wrangler; it sets
// EGRESS_KEY from .env and prints the base URL to put in the server's env).
//
// What goes through: GET, HEAD and POST (body up to 1 MB) to the hosts in EGRESS_HOSTS (comma-separated
// suffixes) only — never an open proxy, a wrong key is a 404. Only User-Agent, Accept*, Content-Type and
// Referer/Origin go on; cookies, authorization and forwarded-for never do; answers are no-store and their
// cookies dropped. Redirects are passed back, not followed.

const METHODS = new Set(["GET", "HEAD", "POST"]);
const MAX_BODY = 1024 * 1024;
const PASS = ["user-agent", "accept", "accept-language", "accept-encoding", "content-type", "referer", "origin"];
const BACK = ["content-type", "content-encoding", "content-length", "location", "etag", "last-modified", "retry-after"];

/** Equal strings in time that doesn't depend on where they differ. */
export function sameKey(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || b.length < 16) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** A plain DNS name (no IP, no port) within the allowed host suffixes. */
export function hostAllowed(host, hosts) {
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host) || /^[\d.]+$/.test(host)) return false;
  const name = host.toLowerCase();
  return hosts.some((h) => name === h || name.endsWith(`.${h}`));
}

/** Where an egress address goes (an https URL), or null (→ 404). */
export function targetOf(pathname, search, key, hosts) {
  const [, k = "", scheme = "", host = "", ...path] = pathname.split("/");
  if (!sameKey(k, key) || scheme !== "https" || !hostAllowed(host, hosts)) return null;
  return new URL(`https://${host}/${path.join("/")}${search}`);
}

export const hostsOf = (env) => (env.EGRESS_HOSTS ?? "cinematicket.org").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/health") return json(200, { ok: true, egress: true });
    const to = targetOf(url.pathname, url.search, env.EGRESS_KEY ?? "", hostsOf(env));
    if (!to) return json(404, { error: "Not found" });
    if (!METHODS.has(req.method)) return json(405, { error: "Method not allowed" });
    const headers = new Headers();
    for (const h of PASS) if (req.headers.has(h)) headers.set(h, req.headers.get(h));
    let body;
    if (req.method === "POST") {
      body = await req.arrayBuffer();
      if (body.byteLength > MAX_BODY) return json(413, { error: "Too large" });
    }
    let res;
    try {
      res = await fetch(to, { method: req.method, headers, body, redirect: "manual", signal: AbortSignal.timeout(25_000) });
    } catch {
      return json(502, { error: "Upstream unreachable" });
    }
    const out = new Headers({ "cache-control": "no-store" });
    for (const h of BACK) if (res.headers.has(h)) out.set(h, res.headers.get(h));
    return new Response(res.body, { status: res.status, headers: out });
  },
};
