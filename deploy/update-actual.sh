#!/usr/bin/env bash
# Update the actual-custom container to the newest image, with a backup first
# and an automatic rollback when the new version does not become healthy.
#
# It only ever touches the actual-custom compose project and the folder this
# script is in. Run it as root from its installed location:
#
#   sudo /opt/actual-custom/update-actual.sh
#
# To try an image that was rejected before, delete its line from failed-images.
set -euo pipefail

REPO=${ACTUAL_REPO:-ghcr.io/eccentricbot/actual-server}
HEALTH_TIMEOUT=${ACTUAL_HEALTH_TIMEOUT:-180}
KEEP_BACKUPS=10

cd "$(dirname "$(readlink -f "$0")")"
umask 077

exec 9>.update.lock
flock -n 9 || { echo "Another update is already running." >&2; exit 1; }

log() { echo "$(date '+%F %T') $*"; }
compose() { docker compose --project-name actual-custom --file docker-compose.yml "$@"; }

# .env keeps the running image, plus any setting added by hand (such as the port).
set_image() {
  { grep -v '^ACTUAL_IMAGE=' .env 2>/dev/null || true; echo "ACTUAL_IMAGE=$1"; } > .env.new
  mv .env.new .env
}

wait_until_healthy() {
  local deadline=$((SECONDS + HEALTH_TIMEOUT)) status
  while [ "$SECONDS" -lt "$deadline" ]; do
    status=$(docker inspect --format '{{.State.Health.Status}}' actual-custom 2>/dev/null || true)
    case "$status" in
      healthy) return 0 ;;
      unhealthy) return 1 ;;
    esac
    sleep 2
  done
  return 1
}

if [ ! -d data ]; then
  echo "No data folder in $PWD. Copy your data there first (see FORK.md)." >&2
  exit 1
fi

docker pull --quiet "$REPO:latest" >/dev/null
new=$(docker image inspect --format '{{range .RepoDigests}}{{println .}}{{end}}' "$REPO:latest" |
  grep -F -m1 "$REPO@sha256:")
current=$(sed -n 's/^ACTUAL_IMAGE=//p' .env 2>/dev/null || true)

if [ "$new" = "$current" ]; then
  log "Already up to date."
  exit 0
fi
if grep -qxF "$new" failed-images 2>/dev/null; then
  log "Skipping $new: it failed before."
  exit 0
fi

log "Updating to $new"
mkdir -p backups
backup="backups/data-$(date +%Y%m%d-%H%M%S).tar.gz"

if [ -n "$current" ]; then
  compose stop
fi
if ! tar --numeric-owner -czf "$backup.partial" data; then
  rm -f "$backup.partial"
  log "Backup failed; keeping the current version." >&2
  if [ -n "$current" ]; then
    compose start
  fi
  exit 1
fi
mv "$backup.partial" "$backup"
log "Backed up the data to $PWD/$backup"

set_image "$new"
if compose up --detach && wait_until_healthy; then
  log "Healthy. Update finished."
  find backups -maxdepth 1 -name 'data-*.tar.gz' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) |
    while IFS= read -r old; do rm -f -- "$old"; done
  exit 0
fi

log "The new version did not become healthy; rolling back." >&2
echo "$new" >> failed-images
compose logs --tail 50 >&2 || true
compose down || true

# Unpack before removing anything, so a failed restore loses nothing.
rm -rf restore
mkdir restore
tar --numeric-owner -xpzf "$backup" -C restore
rm -rf data.failed
mv data data.failed
mv restore/data data
rmdir restore

if [ -z "$current" ]; then
  sed -i '/^ACTUAL_IMAGE=/d' .env
  log "This was the first start, so there is no earlier version to return to." >&2
  exit 1
fi

set_image "$current"
if compose up --detach && wait_until_healthy; then
  log "Rolled back to $current. Data from the failed start is in $PWD/data.failed" >&2
else
  log "ROLLBACK FAILED: $current is not healthy either. Backup: $PWD/$backup" >&2
fi
exit 1
