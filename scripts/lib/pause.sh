# StreetQuest rests: its own containers stop and stay stopped after a restart of the server. Its database, uploads and
# backups stay as they are. Caddy keeps running: it carries HTTPS for the other sites here too.
#   back again:  cd ~/streetquest && docker compose up -d
set -e
SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
cd ~/streetquest
echo "▸ volumes before: $($SUDO docker volume ls -q --filter label=com.docker.compose.project=streetquest | sort | tr '\n' ' ')"
$SUDO docker compose stop -t 60 app rt cron turn 2>&1 | grep -i stopped || true
$SUDO docker compose stop -t 120 backup db 2>&1 | grep -i stopped || true
echo "▸ volumes after: $($SUDO docker volume ls -q --filter label=com.docker.compose.project=streetquest | sort | tr '\n' ' ')"
$SUDO docker ps -a --format '{{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}: {{.State}}, {{.Status}}' | sort
$SUDO docker inspect -f '{{.Name}} restarts: {{.HostConfig.RestartPolicy.Name}}' $($SUDO docker ps -aq --filter label=com.docker.compose.project=streetquest)
sleep 8; free -m; grep some /proc/pressure/memory; echo "▸ load:$(uptime | sed 's/.*average//')"
echo end
