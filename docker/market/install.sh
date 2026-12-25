#!/usr/bin/env bash
# Runs on the server in ~/market (scripts/market-deploy.sh copies it next to compose.yml, .env.deploy, REVISION and
# images.tar.gz). Keeps the marketplace's own settings in .env (made on the first run, never overwritten: the
# database password lives there), loads the image, starts the stack, waits until the marketplace answers, then
# gives StreetQuest's Caddy the site file for MARKET_DOMAIN and reloads it. A site file Caddy refuses is taken
# back at once, so StreetQuest's own site never goes down because of the marketplace.
set -euo pipefail
cd "$(dirname "$0")"
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
docker() { if [ -n "$SUDO" ]; then sudo docker "$@"; else command docker "$@"; fi; }
command -v docker >/dev/null 2>&1 || { echo "Docker is not installed: deploy StreetQuest first (it installs Docker)."; exit 1; }

val() { grep -E "^$1=" "$2" 2>/dev/null | tail -1 | cut -d= -f2- || true; }
rand() { head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }

# ── Settings ────────────────────────────────────────────────────────────────────────────────────────────────────
umask 077
if [ ! -f .env ]; then
  echo "▸ First run: making .env"
  admin=$(val MARKET_ADMIN_PASSWORD .env.deploy)
  admin=${admin:-$(val MARKET_ADMIN_PASSWORD_DEFAULT .env.deploy)}
  {
    echo "# The marketplace's settings (docker/market/install.sh). Kept between deploys; edit and redeploy."
    echo "POSTGRES_PASSWORD=$(rand 24)"
    echo "MARKET_ADMIN_PASSWORD=${admin:-$(rand 12)}"
  } > .env
fi
# Every other key the deploy sends replaces the one here. The database password never changes after the first run,
# and the default admin password only fills a missing one.
while IFS= read -r line; do
  case "$line" in ''|'#'*|POSTGRES_PASSWORD=*|HUB_KEY_SECRET=*|MARKET_ADMIN_PASSWORD_DEFAULT=*) continue ;; esac
  key=${line%%=*}
  [[ $key =~ ^[A-Z_][A-Z0-9_]*$ ]] || continue
  grep -vE "^$key=" .env > .env.tmp || true
  printf '%s\n' "$line" >> .env.tmp
  mv .env.tmp .env
done < .env.deploy
grep -q '^MARKET_ADMIN_PASSWORD=.' .env || echo "MARKET_ADMIN_PASSWORD=$(rand 12)" >> .env
# The seller site's /admin password: the marketplace operator's, until HUB_ADMIN_PASSWORD is sent.
grep -q '^HUB_ADMIN_PASSWORD=.' .env || echo "HUB_ADMIN_PASSWORD=$(val MARKET_ADMIN_PASSWORD .env)" >> .env
# Seals the key that signs the app's licences in the seller site's database. Made once and never changed: with
# another value the site cannot open its key (supermarket's docs/hub.md, restoring the key).
grep -q '^HUB_KEY_SECRET=.' .env || echo "HUB_KEY_SECRET=$(rand 32)" >> .env
chmod 600 .env
DOMAIN=$(val MARKET_DOMAIN .env)
: "${DOMAIN:?MARKET_DOMAIN is not set}"
HUB_DOMAIN=$(val HUB_DOMAIN .env)
umask 022

# The other apps on this server (every container that is not this stack's): compared at the end, so a deploy that
# disturbed one says so.
others() { docker ps --no-trunc --format '{{.Label "com.docker.compose.project"}} {{.ID}} {{.Names}}' | grep -v '^market ' | sort || true; }
before=$(others)

# ── Stack ───────────────────────────────────────────────────────────────────────────────────────────────────────
docker network inspect edge >/dev/null 2>&1 || docker network create edge >/dev/null 2>&1 || docker network inspect edge >/dev/null
mkdir -p backups releases
# The stores' internet backups, written by the seller site, which runs as the image's user node (1000). Made once
# and never emptied here: they are the stores' own data.
if [ ! -d stores ]; then
  mkdir stores
  $SUDO chown 1000:1000 stores
  $SUDO chmod 700 stores
fi
# New installers for the seller site (release.json and its files), when the deploy brought a newer version.
if [ -d releases.new ] && [ -f releases.new/release.json ]; then
  echo "▸ Installers for the seller site: $(grep -o '"version": *"[^"]*"' releases.new/release.json | head -1)"
  find releases -mindepth 1 -maxdepth 1 -type f -delete
  mv releases.new/* releases/ && rm -rf releases.new # with what a dropped copy left half-written
fi
old_image=$(docker image inspect -f '{{.Id}}' supermarket-market:latest 2>/dev/null || true)
if [ -f images.tar.gz ]; then
  echo "▸ Loading the image"
  gunzip -c images.tar.gz | docker load -q
  rm -f images.tar.gz
fi
echo "▸ Starting"
# The seller site's database ("hub") beside the marketplace's, made once.
docker compose up -d --wait db
docker compose exec -T db psql -U market -d market -tAc "SELECT 1 FROM pg_database WHERE datname = 'hub'" | grep -q 1 \
  || docker compose exec -T db createdb -U market hub
docker compose up -d --remove-orphans
# Only this stack's own replaced image: the other apps' images are theirs.
if [ -n "$old_image" ] && [ "$old_image" != "$(docker image inspect -f '{{.Id}}' supermarket-market:latest)" ]; then
  docker image rm "$old_image" >/dev/null 2>&1 || true
fi

echo -n "▸ Waiting for the marketplace"
ok=
for i in $(seq 1 60); do
  if docker compose exec -T market node -e "fetch('http://127.0.0.1:3400/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then
    ok=1; echo " — up"; break
  fi
  echo -n "."; sleep 3
done
[ -n "$ok" ] || { echo; docker compose logs --tail 60 market; exit 1; }
echo -n "▸ Waiting for the seller site"
ok=
for i in $(seq 1 60); do
  if docker compose exec -T hub node -e "fetch('http://127.0.0.1:3500/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then
    ok=1; echo " — up"; break
  fi
  echo -n "."; sleep 3
done
[ -n "$ok" ] || { echo; docker compose logs --tail 60 hub; exit 1; }
docker compose ps --format 'table {{.Service}}\t{{.Status}}'
gone=$(comm -23 <(printf '%s\n' "$before") <(others) | awk 'NF {print $NF}' | paste -sd' ' -)
if [ -n "$gone" ]; then echo "::warning::No longer running as before this deploy: $gone"
else echo "▸ The other apps' $(printf '%s\n' "$before" | grep -c .) containers run as before"; fi

# ── HTTPS through StreetQuest's Caddy ───────────────────────────────────────────────────────────────────────────
SQ=../streetquest
if [ ! -f "$SQ/compose.yml" ] || ! (cd "$SQ" && docker compose exec -T caddy test -d /etc/caddy/sites) 2>/dev/null; then
  echo "::warning::StreetQuest's Caddy doesn't read ~/streetquest/sites yet (deploy StreetQuest first): the marketplace runs but has no HTTPS address yet."
  exit 3
fi
site="$SQ/sites/market.caddy"
mkdir -p "$SQ/sites"
new=$(mktemp)
{
cat <<EOF
# The Supermarket marketplace (written by ~/market/install.sh on every marketplace deploy; edits are overwritten).
$DOMAIN {
	import tls-{\$CADDY_TLS:auto}
	encode zstd gzip
	reverse_proxy supermarket-market:3400 {
		# The marketplace trusts X-Real-IP for its login rate limits (MARKET_TRUST_PROXY): always Caddy's own.
		header_up X-Real-IP {remote_host}
		header_up -Cf-Connecting-Ip
	}
}
EOF
[ -z "$HUB_DOMAIN" ] || cat <<EOF

# The seller's site: buyers' downloads by phone number, the seller's /admin (supermarket's src/hub).
$HUB_DOMAIN {
	import tls-{\$CADDY_TLS:auto}
	encode zstd gzip
	reverse_proxy supermarket-hub:3500 {
		header_up X-Real-IP {remote_host}
		header_up -Cf-Connecting-Ip
	}
}
EOF
} > "$new"
if [ -f "$site" ] && cmp -s "$new" "$site"; then
  rm -f "$new"; echo "▸ Caddy already serves $DOMAIN"
else
  old=; [ -f "$site" ] && { old=$(mktemp); cp "$site" "$old"; }
  install -m 644 "$new" "$site"; rm -f "$new"
  echo "▸ Reloading Caddy for $DOMAIN"
  if ! (cd "$SQ" && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile); then
    echo "✘ Caddy refused the marketplace's site: putting the previous one back."
    if [ -n "$old" ]; then cp "$old" "$site"; else rm -f "$site"; fi
    (cd "$SQ" && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile) || true
    exit 1
  fi
  [ -z "$old" ] || rm -f "$old"
fi

# The certificate comes through Cloudflare DNS within a minute or two; checked here on the server itself.
echo -n "▸ HTTPS"
for i in $(seq 1 40); do
  if curl -fsS -m 10 -o /dev/null --resolve "$DOMAIN:443:127.0.0.1" "https://$DOMAIN/healthz"; then
    echo " — OK"; echo "✔ Live at https://$DOMAIN"
    # How the world sees it (shown as notes on the GitHub run): what public DNS answers for the name, and the real
    # address without --resolve, through the server's public IP.
    dns=$(getent ahostsv4 "$DOMAIN" 2>/dev/null | awk 'NR == 1 {print $1}' || true)
    code=$(curl -sS -m 15 -o /dev/null -w '%{http_code}' "https://$DOMAIN/" 2>/dev/null || true)
    echo "::notice::$DOMAIN → ${dns:-no DNS answer} (this server: $(val TURN_EXTERNAL_IP ../streetquest/.env)); https://$DOMAIN/ by its public address answered ${code:-nothing}"
    if [ -n "$HUB_DOMAIN" ]; then
      echo -n "▸ HTTPS for the seller site"
      for j in $(seq 1 40); do
        if curl -fsS -m 10 -o /dev/null --resolve "$HUB_DOMAIN:443:127.0.0.1" "https://$HUB_DOMAIN/healthz"; then
          echo " — OK"; echo "✔ Live at https://$HUB_DOMAIN"; exit 0
        fi
        echo -n "."; sleep 6
      done
      echo; echo "✘ No valid HTTPS at https://$HUB_DOMAIN yet."; exit 1
    fi
    exit 0
  fi
  echo -n "."; sleep 6
done
echo; (cd "$SQ" && docker compose logs --tail 20 caddy) || true
echo "✘ No valid HTTPS at https://$DOMAIN yet."
exit 1
