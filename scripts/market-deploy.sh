#!/usr/bin/env bash
# Puts the Supermarket marketplace (github.com/AliTaheriMotlagh/supermarket, src/market: the shops, cart, orders and
# the customers' online receipts) on the same server as StreetQuest, in ~/market beside ~/streetquest
# (README → "Supermarket marketplace"). Builds the image here, copies it over SSH like scripts/server-deploy.sh and
# runs docker/market/install.sh there. Skips the work when that revision is already live (FORCE=1 to redo it).
#
#   MARKET_SRC=../supermarket bash scripts/market-deploy.sh
#
# Uses the same SERVER_SSH (+ SERVER_SSH_KEY_FILE or SERVER_SSH_PASSWORD) as the game, from the environment or .env.
#   MARKET_SRC                  a checkout of the supermarket repository (required)
#   MARKET_DOMAIN               the marketplace's address (default market.remixt.app)
#   MARKET_ADMIN_PASSWORD       the operator's password for /admin (else kept from the server; on the very first
#                               deploy MARKET_ADMIN_PASSWORD_DEFAULT, which CI fills with the game's ADMIN_KEY)
#   MARKET_ENV                  more lines for the marketplace's .env (MARKET_NAME, KAVENEGAR_API_KEY, …)
#   HUB_DOMAIN                  the seller site's address (default supermarket.remixt.app; empty for none)
#   HUB_RELEASES                a folder with supermarket's release.json; the installers and updates it names are
#                               downloaded (gh), opened and copied only when the server has another version
#   RELEASE_KEY                 the key those files are sealed for: the programs are for buyers, and the release
#                               they come from is public (supermarket's docs/adr/0018)
#   HUB_ADMIN_PASSWORD          the seller's /admin password (else the marketplace operator's)
set -euo pipefail
cd "$(dirname "$0")/.."
env_of() { [ -f "${2:-.env}" ] && grep -E "^$1=" "${2:-.env}" | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' || true; }
SERVER_SSH=${SERVER_SSH:-$(env_of SERVER_SSH)}
export SERVER_SSH_PASSWORD=${SERVER_SSH_PASSWORD:-$(env_of SERVER_SSH_PASSWORD)}
export RELAY_SSH_PASSWORD=$SERVER_SSH_PASSWORD   # scripts/lib/ssh-pass.exp types this one
KEY=${SERVER_SSH_KEY_FILE:-$(env_of SERVER_SSH_KEY_FILE)}; KEY=${KEY/#\~/$HOME}
: "${SERVER_SSH:?Set SERVER_SSH=root@<server-ip> in .env}"
: "${MARKET_SRC:?Set MARKET_SRC to a checkout of github.com/AliTaheriMotlagh/supermarket}"
[ -f "$MARKET_SRC/src/market/main.ts" ] || { echo "$MARKET_SRC has no src/market/main.ts"; exit 1; }
HOST=${SERVER_SSH#*@}
DOMAIN=${MARKET_DOMAIN:-market.remixt.app}
# The seller site's address (empty: no seller site) and a folder with release.json and the installers it names.
HUB_DOMAIN=${HUB_DOMAIN-supermarket.remixt.app}
HUB_RELEASES=${HUB_RELEASES:-}
DIR=market

OPTS=(-o ConnectTimeout=20 -o ConnectionAttempts=6 -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30)
if [ -n "$KEY" ]; then chmod 600 "$KEY"; OPTS+=(-i "$KEY" -o IdentitiesOnly=yes); fi
run() { if [ -n "$SERVER_SSH_PASSWORD" ]; then expect scripts/lib/ssh-pass.exp "$@"; else "$@"; fi; }
# Copies files to a folder there. The line to the server drops in the middle of large files: tried again a few
# times, and with rsync on both sides it goes on from what has arrived.
send() { # <folder> <file…>
  local to=$1 try; shift
  for try in 1 2 3 4 5 6; do
    if [ -z "${RSYNC:-}" ]; then
      RSYNC=no
      command -v rsync >/dev/null && run ssh "${OPTS[@]}" "$SERVER_SSH" "command -v rsync" | grep -q rsync && RSYNC=yes
    fi
    if [ "$RSYNC" = yes ]; then
      run rsync --partial --timeout=60 -e "ssh ${OPTS[*]}" "$@" "$SERVER_SSH:$to/" && return 0
    else
      run scp "${OPTS[@]}" -q "$@" "$SERVER_SSH:$to/" && return 0
    fi
    echo "  the line dropped (try $try)"; sleep $((try * 10))
  done
  return 1
}

# The revision: the marketplace's commit + these deploy files + the domain.
SRC_SHA=$(git -C "$MARKET_SRC" rev-parse HEAD)
RELEASE=; [ -n "$HUB_RELEASES" ] && [ -f "$HUB_RELEASES/release.json" ] && RELEASE=$(jq -r .version "$HUB_RELEASES/release.json")
REV="$SRC_SHA $(cat docker/market/Dockerfile docker/market/compose.yml docker/market/install.sh | git hash-object --stdin | cut -c1-12) $DOMAIN $HUB_DOMAIN ${RELEASE:-no-release}"
live=$(run ssh "${OPTS[@]}" "$SERVER_SSH" "cat $DIR/REVISION 2>/dev/null || true" | tr -d '\r' | tail -1)
if [ "$live" = "$REV" ] && [ -z "${FORCE:-}" ]; then
  echo "✔ The marketplace at ${SRC_SHA:0:12} is already live at https://$DOMAIN — nothing to do."
  exit 0
fi

out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT

# Docker Hub answers 403 from Iran (and sometimes elsewhere): the same official image from a mirror.
NODE_IMAGE=node:24-bookworm-slim
for src in "$NODE_IMAGE" "public.ecr.aws/docker/library/$NODE_IMAGE" "docker.arvancloud.ir/$NODE_IMAGE"; do
  docker buildx imagetools inspect "$src" >/dev/null 2>&1 && { NODE_IMAGE=$src; break; }
done
echo "▸ Building the marketplace ${SRC_SHA:0:12} for linux/amd64"
docker buildx build --platform linux/amd64 --load -t supermarket-market:latest \
  --build-arg NODE_IMAGE="$NODE_IMAGE" --build-arg BUILD_SHA="${SRC_SHA:0:12}" \
  -f docker/market/Dockerfile "$MARKET_SRC"
images=(supermarket-market:latest)
# Postgres is already there for the game; sent only if it isn't.
img=postgres:16-alpine
if ! run ssh "${OPTS[@]}" "$SERVER_SSH" "docker image inspect $img >/dev/null 2>&1"; then
  for src in "$img" "public.ecr.aws/docker/library/$img" "docker.arvancloud.ir/$img"; do
    docker pull -q --platform linux/amd64 "$src" >/dev/null 2>&1 && docker tag "$src" "$img" && { images+=("$img"); break; }
  done
  [[ " ${images[*]} " == *" $img "* ]] || { echo "Couldn't download $img from any mirror."; exit 1; }
fi
echo "▸ Packing ${images[*]}"
docker save "${images[@]}" | gzip -1 > "$out/images.tar.gz"
cp docker/market/compose.yml docker/market/install.sh "$out/"
printf '%s\n' "$REV" > "$out/REVISION.new"
(umask 077
  {
    echo "MARKET_DOMAIN=$DOMAIN"
    echo "MARKET_URL=https://$DOMAIN"
    [ -z "$HUB_DOMAIN" ] || { echo "HUB_DOMAIN=$HUB_DOMAIN"; echo "HUB_URL=https://$HUB_DOMAIN"; }
    [ -z "${HUB_ADMIN_PASSWORD:-}" ] || echo "HUB_ADMIN_PASSWORD=$HUB_ADMIN_PASSWORD"
    [ -z "${MARKET_ADMIN_PASSWORD:-}" ] || echo "MARKET_ADMIN_PASSWORD=$MARKET_ADMIN_PASSWORD"
    [ -z "${MARKET_ADMIN_PASSWORD_DEFAULT:-}" ] || echo "MARKET_ADMIN_PASSWORD_DEFAULT=$MARKET_ADMIN_PASSWORD_DEFAULT"
    [ -z "${MARKET_ENV:-}" ] || printf '%s\n' "$MARKET_ENV"
  } > "$out/.env.deploy")

echo "▸ Copying to $HOST ($(du -h "$out/images.tar.gz" | cut -f1))"
run ssh "${OPTS[@]}" "$SERVER_SSH" "mkdir -p $DIR && chmod 700 $DIR"
# A full disk would stop the other apps there too: stop here instead.
free=$(run ssh "${OPTS[@]}" "$SERVER_SSH" "df -Pm $DIR | awk 'NR == 2 {print \$4}'" | tr -d '\r' | tail -1)
[ "${free:-0}" -ge 3000 ] || { echo "✘ Only ${free:-?} MB free on the server; nothing was changed."; exit 1; }
echo "  ${free} MB free there"
send "$DIR" "$out/images.tar.gz" "$out/compose.yml" "$out/install.sh" "$out/.env.deploy" "$out/REVISION.new"
# The installers, only when the server has another version (or none).
if [ -n "$RELEASE" ]; then
  have=$(run ssh "${OPTS[@]}" "$SERVER_SSH" "grep -o '\"version\": *\"[^\"]*\"' $DIR/releases/release.json 2>/dev/null | head -1 | cut -d\\\" -f4" | tr -d '\r' | tail -1)
  if [ "$have" != "$RELEASE" ]; then
    if jq -e .updates "$HUB_RELEASES/release.json" >/dev/null; then
      node "$MARKET_SRC/scripts/release-files.ts" "$HUB_RELEASES"
    else # 0.14.0 and older were published open
      for f in $(jq -r '.files[].name' "$HUB_RELEASES/release.json"); do
        [ -f "$HUB_RELEASES/$f" ] || gh release download --repo AliTaheriMotlagh/supermarket "v$RELEASE" --pattern "$f" --dir "$HUB_RELEASES"
      done
    fi
    echo "▸ Copying the $RELEASE installers ($(du -sh "$HUB_RELEASES" | cut -f1))"
    run ssh "${OPTS[@]}" "$SERVER_SSH" "mkdir -p $DIR/releases.new"
    send "$DIR/releases.new" "$HUB_RELEASES"/*
  fi
fi
run ssh "${OPTS[@]}" "$SERVER_SSH" "cd $DIR && bash install.sh; code=\$?; rm -f .env.deploy; [ \$code = 0 ] && mv REVISION.new REVISION; [ \$code = 3 ] && exit 0; exit \$code"
