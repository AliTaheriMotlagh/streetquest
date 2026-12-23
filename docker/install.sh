#!/usr/bin/env bash
# Runs on the server (scripts/server-deploy.sh copies it next to compose.yml, Caddyfile, .env, images.tar.gz).
# First time: installs Docker from the Ubuntu/Debian mirror (download.docker.com refuses Iran) and adds swap on
# small boxes. Every time: loads the images, starts or updates the stack, checks the app answers.
set -euo pipefail
cd "$(dirname "$0")"
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo

if ! command -v docker >/dev/null 2>&1; then
  echo "▸ Installing Docker"
  $SUDO apt-get update -qq
  $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker.io >/dev/null
  $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-v2 >/dev/null 2>&1 \
    || $SUDO env DEBIAN_FRONTEND=noninteractive apt-get install -y -qq docker-compose-plugin >/dev/null
  $SUDO systemctl enable --now docker
fi
docker() { if [ -n "$SUDO" ]; then sudo docker "$@"; else command docker "$@"; fi; }

# Under 3 GB of memory: 2 GB of swap so a busy moment doesn't kill Postgres or the app.
if [ "$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)" -lt 3000 ] && ! $SUDO swapon --show | grep -q .; then
  echo "▸ Adding 2 GB swap"
  $SUDO fallocate -l 2G /swapfile && $SUDO chmod 600 /swapfile && $SUDO mkswap /swapfile >/dev/null && $SUDO swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | $SUDO tee -a /etc/fstab >/dev/null
fi

# The TURN relay (compose "turn") announces the box's public address: behind a cloud NAT the interface only
# has a private one, so look it up once. And let its ports through ufw when ufw is on.
if ! grep -q '^TURN_EXTERNAL_IP=' .env; then
  ip4=$(ip -4 route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')
  case "$ip4" in
    10.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*|192.168.*|100.6[4-9].*|100.[7-9][0-9].*|100.1[01][0-9].*|100.12[0-7].*|"")
      ip4=$(curl -fsS -m 6 https://api.ipify.org 2>/dev/null || curl -fsS -m 6 https://icanhazip.com 2>/dev/null || true) ;;
    *) ip4= ;;
  esac
  if [ -n "$ip4" ]; then echo "TURN_EXTERNAL_IP=$ip4" >> .env; fi
fi
if command -v ufw >/dev/null 2>&1 && $SUDO ufw status 2>/dev/null | grep -q "Status: active"; then
  $SUDO ufw allow 3478/udp >/dev/null; $SUDO ufw allow 3478/tcp >/dev/null; $SUDO ufw allow 49160:49260/udp >/dev/null
fi

echo "▸ Loading images"
gunzip -c images.tar.gz | docker load -q
rm -f images.tar.gz
mkdir -p backups
chmod 600 .env

# The network and site folder Caddy shares with the other stacks on this box (compose "caddy", the Caddyfile's import).
docker network inspect edge >/dev/null 2>&1 || docker network create edge >/dev/null 2>&1 || docker network inspect edge >/dev/null
mkdir -p sites

echo "▸ Starting"
docker compose up -d --remove-orphans
docker image prune -f >/dev/null

echo -n "▸ Waiting for the app"
for i in $(seq 1 60); do
  if docker compose exec -T app node -e "fetch('http://localhost:3000/robots.txt').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" 2>/dev/null; then
    echo " — up"; docker compose ps --format 'table {{.Service}}\t{{.Status}}'
    # The Caddyfile is mounted, so a changed one isn't read until Caddy is told (a just-started Caddy needs a moment).
    for _ in 1 2 3 4 5; do
      docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile && exit 0
      sleep 3
    done
    echo "✘ Caddy refused the new Caddyfile"; exit 1
  fi
  echo -n "."; sleep 3
done
echo; docker compose logs --tail 60 app; exit 1
