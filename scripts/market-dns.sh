#!/usr/bin/env bash
# Points the marketplace's address (MARKET_DOMAIN, default market.remixt.app) at the server through Cloudflare's API:
# one A record, DNS only (grey cloud — Cloudflare's proxy can't reach a server in Iran). It only ever adds: when the
# name already has another A, AAAA or CNAME record it stops and changes nothing, so no other site's record is touched.
#
#   CF_DNS_API_TOKEN=… SERVER_SSH=root@<ip> bash scripts/market-dns.sh     (token: Zone → DNS → Edit + Zone → Read)
set -euo pipefail
cd "$(dirname "$0")/.."
env_of() { [ -f "${2:-.env}" ] && grep -E "^$1=" "${2:-.env}" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true; }
TOKEN=${CF_DNS_API_TOKEN:-$(env_of CF_DNS_API_TOKEN .env.server)}
TOKEN=$(printf '%s' "${TOKEN:-}" | tr -d '[:space:]'); TOKEN=${TOKEN#Bearer}
: "${TOKEN:?Set CF_DNS_API_TOKEN (env or .env.server)}"
DOMAIN=${MARKET_DOMAIN:-market.remixt.app}
SERVER_SSH=${SERVER_SSH:-$(env_of SERVER_SSH)}
IP=${SERVER_IP:-${SERVER_SSH#*@}}
: "${IP:?Set SERVER_SSH=root@<ip>}"

cf() { # method path [json] → body; stops on an API error
  local out; out=$(curl -sS -m 30 -X "$1" "https://api.cloudflare.com/client/v4$2" -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" ${3:+--data "$3"})
  jq -e '.success' >/dev/null <<<"$out" || { echo "Cloudflare API $1 $2: $(jq -c '.errors' <<<"$out" 2>/dev/null || echo "$out")" >&2; return 1; }
  printf '%s' "$out"
}

zone= name=$DOMAIN
while [[ $name == *.* ]]; do
  z=$(cf GET "/zones?name=$name")
  if [ "$(jq '.result | length' <<<"$z")" -gt 0 ]; then zone=$(jq -r '.result[0].id' <<<"$z"); break; fi
  name=${name#*.}
done
[ -n "$zone" ] || { echo "No Cloudflare zone for $DOMAIN that this token can see."; exit 1; }

recs=$(cf GET "/zones/$zone/dns_records?name=$DOMAIN&per_page=100")
if [ "$(jq --arg ip "$IP" '[.result[] | select(.type == "A" and .content == $ip and .proxied == false)] | length' <<<"$recs")" -gt 0 ]; then
  echo "✔ $DOMAIN → $IP (DNS only) already"; exit 0
fi
taken=$(jq -r '.result[] | select(.type == "A" or .type == "AAAA" or .type == "CNAME") | "\(.type) \(.content) proxied=\(.proxied)"' <<<"$recs")
if [ -n "$taken" ]; then
  echo "✘ $DOMAIN already has a record that isn't this server's, so nothing was changed:"; echo "$taken"
  echo "  Pick another name (repository variable MARKET_DOMAIN) or fix that record in Cloudflare by hand."
  exit 1
fi
cf POST "/zones/$zone/dns_records" "{\"type\":\"A\",\"name\":\"$DOMAIN\",\"content\":\"$IP\",\"proxied\":false,\"ttl\":300,\"comment\":\"Supermarket marketplace on the StreetQuest server (scripts/market-dns.sh)\"}" >/dev/null
echo "✔ Added $DOMAIN → $IP (A, DNS only)"
