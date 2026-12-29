SUDO=; [ "$(id -u)" = 0 ] || SUDO=sudo
echo "▸ up and load:$(uptime | sed 's/.* up/ up/')"
nproc | sed 's/$/ processors/'; free -m; df -Pm / | tail -1 | awk '{print $4 " MB of disk free"}'
grep -E 'some|full' /proc/pressure/memory /proc/pressure/io 2>/dev/null
echo "▸ containers"; $SUDO docker ps -a --format '{{.Label "com.docker.compose.project"}} {{.Label "com.docker.compose.service"}}: {{.State}}, {{.Status}}' | sort
$SUDO docker stats --no-stream --format '{{.MemUsage}}  {{.CPUPerc}} cpu  {{.Name}}' | sort -rh
echo "▸ the biggest programs"; ps -eo rss=,comm= --sort=-rss | head -12 | awk '{printf "%d MB %s\n", $1 / 1024, $2}'
for b in 0 -1; do log=$($SUDO journalctl -k -b $b --no-pager 2>/dev/null || true)
  echo "▸ start $b, the kernel's log: $(grep -ci 'out of memory' <<< "$log") × out of memory, $(grep -ciE 'i/o error|ext4-fs error|corrupt' <<< "$log") × disk error, $(grep -c 'blocked for more than' <<< "$log") × stuck; last line $(tail -1 <<< "$log" | cut -c1-15)"
  grep -oiE 'killed process [0-9]+ \([^)]*\)' <<< "$log" | sed 's/[0-9]\+ //' | sort | uniq -c; done
cd ~/market 2>/dev/null || exit 0
echo "▸ live: $(cut -c1-12 REVISION 2>/dev/null)…, waiting: $(cut -c1-12 REVISION.new 2>/dev/null)"
for d in releases releases.new; do [ -f $d/release.json ] || { echo "▸ $d: no release.json"; continue; }
  echo "▸ $d: $(grep -o '"version": *"[^"]*"' $d/release.json | head -1)"
  for f in $d/*; do n=${f##*/}; [ "$n" = release.json ] && continue
    sum=$(sha256sum "$f" | cut -d' ' -f1); grep -qF "$sum" $d/release.json && w=whole || w="NOT WHOLE"
    echo "  $n: $w, $(stat -c '%s bytes, %y' "$f" | cut -c1-40)"; done; done
echo end
