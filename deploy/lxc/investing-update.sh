#!/usr/bin/env bash
# Holt das neueste Image und startet investing nur neu, wenn es sich geändert hat.
# Übernimmt dabei die Betriebsdateien aus dem Image (compose.yaml, systemd-Units, dieses Skript).
# Kommt die neue Version nicht gesund hoch, läuft wieder die vorherige samt ihren Betriebsdateien; das gescheiterte Image steht
# in failed-image und wird nicht noch einmal versucht (Datei löschen, um es doch zu tun). Läuft per systemd-Timer.
set -euo pipefail
cd /opt/investing
image="ghcr.io/schowave/investing:latest"
failed_file="/opt/investing/failed-image"
log() { echo "investing-update: $*"; }

before="$(docker image inspect --format '{{.Id}}' "$image" 2>/dev/null || true)"
docker compose pull --quiet
after="$(docker image inspect --format '{{.Id}}' "$image")"
# Dieses Image kam schon einmal nicht hoch: sonst hielte jeder Lauf die Anwendung für zwei Minuten an, bis ein neues erscheint.
if [ -n "$before" ] && [ "$before" != "$after" ] && [ "$after" = "$(cat "$failed_file" 2>/dev/null || true)" ]; then
  docker tag "$before" "$image"
  after="$before"
fi
# Fehlt die Überwachung, läuft dieses Skript zum ersten Mal: Das alte hat es mit seinem letzten Image übernommen, kannte die neuen
# Units aber nicht. Dann geht es weiter, obwohl das Image dasselbe ist; "docker compose up" lässt laufende Container stehen.
if [ "$before" = "$after" ] && [ -f /etc/systemd/system/investing-watch.timer ] &&
  [ "$(docker compose ps --status running --quiet | wc -l)" -ge 2 ]; then
  exit 0 # nichts Neues, Oberfläche und Worker laufen
fi

# Betriebsdateien aus dem Image übernehmen, damit Änderungen daran ohne Handgriff im LXC ankommen. Nach einem Fehlstart holt
# derselbe Schritt die der vorherigen Version zurück. Bash hat dieses Skript schon gelesen; das Ersetzen wirkt ab dem
# nächsten Lauf.
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
adopt_files() {
  local cid f units_changed=0
  rm -rf "${tmp:?}"/*
  cid="$(docker create "$image")"
  docker cp "$cid:/app/deploy/lxc/." "$tmp/"
  docker rm "$cid" >/dev/null
  for f in compose.yaml investing-update.sh; do
    if ! cmp -s "$tmp/$f" "/opt/investing/$f"; then
      install -m "$([ "$f" = investing-update.sh ] && echo 755 || echo 644)" "$tmp/$f" "/opt/investing/$f"
      log "$f aus dem Image übernommen"
    fi
  done
  for f in investing-update.service investing-update.timer investing-sync.service investing-sync.timer \
    investing-watch.service investing-watch.timer; do
    # Ein Image von vor dieser Unit enthält sie nicht (Rückkehr zur vorherigen Version).
    [ -f "$tmp/$f" ] || continue
    if ! cmp -s "$tmp/$f" "/etc/systemd/system/$f"; then
      install -m 644 "$tmp/$f" "/etc/systemd/system/$f"
      units_changed=1
      log "$f aus dem Image übernommen"
    fi
  done
  if [ "$units_changed" = 1 ]; then systemctl daemon-reload; fi
}
adopt_files

# Die Timer für Abgleich und Überwachung kamen nach der Erstinstallation dazu; nur install.sh schaltete sie ein. Ein kopierter, aber
# nicht eingeschalteter Timer läuft nie (so stand der Abgleich vom 20. bis 25.11.2026). An und aus geht über die Seite
# „Abgleich“: Der Timer stellt den Lauf nur ein, wenn der nächtliche Abgleich dort an ist.
for timer in investing-sync.timer investing-watch.timer; do
  if [ -f "/etc/systemd/system/$timer" ] && ! systemctl is-enabled --quiet "$timer"; then
    systemctl enable --now "$timer"
    log "$timer eingeschaltet"
  fi
done

version="$(docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.version"}}' "$image")"
log "neue Version $version wird gestartet"
# Scheitert schon das Anlegen der Container, geht es unten zurück wie bei einer Version, die nicht gesund wird.
docker compose up -d --remove-orphans || log "docker compose up gescheitert"

# Beim ersten Start einer neuen Datenbankversion laufen die Migrationen; das darf dauern.
for _ in $(seq 1 60); do
  if grep -q "\"version\":\"$version\"" <<<"$(curl -sf http://localhost:3000/healthz)"; then
    log "Version $version läuft"
    rm -f "$failed_file"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done

log "Version $version startet nicht – zurück auf die vorherige"
docker compose logs --tail 30 investing || true
if [ -n "$before" ] && [ "$before" != "$after" ]; then
  echo "$after" >"$failed_file"
  docker tag "$before" "$image"
  adopt_files
  docker compose up -d --remove-orphans
fi
exit 1
