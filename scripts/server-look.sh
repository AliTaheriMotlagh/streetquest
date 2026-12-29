#!/usr/bin/env bash
# How the server is doing, in numbers only (this log is public). Reads, and changes nothing there.
set -euo pipefail
export RELAY_SSH_PASSWORD=$SERVER_SSH_PASSWORD
OPTS=(-o ConnectTimeout=20 -o ConnectionAttempts=3 -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=15)
if [ -n "${SERVER_SSH_KEY_FILE:-}" ]; then chmod 600 "$SERVER_SSH_KEY_FILE"; OPTS+=(-i "$SERVER_SSH_KEY_FILE" -o IdentitiesOnly=yes); fi
run() { if [ -n "$SERVER_SSH_PASSWORD" ]; then expect scripts/lib/ssh-pass.exp "$@"; else "$@"; fi; }
run ssh "${OPTS[@]}" "$SERVER_SSH" "$(cat scripts/lib/${WHAT:-look}.sh)" || echo "::warning::The server did not answer to the end"
for u in https://supermarket.remixt.app/healthz https://supermarket.remixt.app/ https://market.remixt.app/healthz https://streetquest.remixt.app/ https://remixt.app/; do
  printf '%s → ' "$u"; curl -sS -L -m 20 -o /dev/null -w '%{http_code} in %{time_total}s\n' "$u" 2>&1 || true
done
echo "seller's site says: $(curl -sS -m 20 https://supermarket.remixt.app/healthz | head -c 200)"
echo "it offers the apps: $(curl -sS -m 20 https://supermarket.remixt.app/update/latest.json | jq -c '{version, pub_date, for: (.platforms | keys)}' | head -c 300)"
echo "versions on the buyers' page: $(curl -sS -m 20 https://supermarket.remixt.app/ | grep -oE '(0|۰)[.٫](1|۱)[0-9۰-۹][.٫][0-9۰-۹]+' | sort | uniq -c | tr '\n' ' ')"
echo "GitHub's newest: $(curl -sSL -m 20 https://github.com/AliTaheriMotlagh/supermarket/releases/latest/download/latest.json | jq -r .version)"
