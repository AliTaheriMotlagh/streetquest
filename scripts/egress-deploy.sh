#!/usr/bin/env bash
# Deploys the egress hop abroad (relay/egress/worker.mjs) as the Cloudflare Worker "streetquest-egress" and
# prints the *_URL lines to put in the server's env (.env.server → GitHub secret SERVER_ENV, and the box's
# ~/streetquest/.env), for the sites that refuse the Arvan server's address.
#
#   npm run egress:deploy
#
# Needs `npx wrangler login` (or CLOUDFLARE_API_TOKEN). EGRESS_KEY comes from .env, made and saved there on
# the first run. Which hosts it may ask: EGRESS_HOSTS in relay/egress/wrangler.jsonc.
set -euo pipefail
cd "$(dirname "$0")/.."
env_of() { [ -f .env ] && grep -E "^$1=" .env | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true; }
EGRESS_KEY=${EGRESS_KEY:-$(env_of EGRESS_KEY)}
if [ -z "$EGRESS_KEY" ]; then
  EGRESS_KEY=$(openssl rand -hex 24)
  printf '\nEGRESS_KEY=%s\n' "$EGRESS_KEY" >> .env
  echo "Made EGRESS_KEY (saved in .env)."
fi
OUT=$(npx wrangler deploy -c relay/egress/wrangler.jsonc 2>&1 | tee /dev/stderr)
printf '%s' "$EGRESS_KEY" | npx wrangler secret put EGRESS_KEY -c relay/egress/wrangler.jsonc >/dev/null
BASE=$(printf '%s' "$OUT" | grep -oE 'https://streetquest-egress\.[a-z0-9-]+\.workers\.dev' | head -1)
[ -n "$BASE" ] || { echo "Deployed, but no workers.dev address in wrangler's output — is workers.dev enabled on the account?"; exit 1; }
sleep 5
echo "health: $(curl -s -m 20 "$BASE/health")"
echo "cinematicket through it: $(curl -s -o /dev/null -w '%{http_code}' -m 30 "$BASE/$EGRESS_KEY/https/cinematicket.org/api/v1/cinematicket/home/cinemas/?page_size=1")"
echo
echo "Add to the server's env (then redeploy, or edit ~/streetquest/.env on the box and 'docker compose up -d app cron'):"
echo "CINEMATICKET_URL=$BASE/<EGRESS_KEY>/https/cinematicket.org/api/v1"
