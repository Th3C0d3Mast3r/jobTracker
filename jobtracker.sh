#!/bin/sh
# JobTracker (Docker) launcher for macOS / Linux.
#   ./jobtracker.sh            ask about settings, then build and start everything
#   ./jobtracker.sh config     change settings only
#   ./jobtracker.sh down | logs [service] | status | psql | backup | reset | help
set -eu
cd "$(dirname "$0")"

need_docker() {
  command -v docker >/dev/null 2>&1 || { echo "Docker isn't installed. Get Docker Desktop (or Docker Engine) first: https://docs.docker.com/get-docker/"; exit 1; }
  docker compose version >/dev/null 2>&1 || { echo "This needs Docker Compose v2 (the 'docker compose' command)."; exit 1; }
  docker info >/dev/null 2>&1 || { echo "Docker is installed but not running. Start Docker Desktop and try again."; exit 1; }
}
db_exists() { docker volume inspect jobtracker_pgdata >/dev/null 2>&1 && echo 1 || echo 0; }
web_port() { p="$(sed -n 's/^WEB_PORT=//p' .env 2>/dev/null | tail -n 1)"; echo "${p:-3000}"; }

cmd="${1:-up}"; [ $# -gt 0 ] && shift
case "$cmd" in
  up|start)
    need_docker
    JOBTRACKER_DB_EXISTS="$(db_exists)" sh setup/wizard.sh
    echo "Building and starting (the first build takes a few minutes)…"
    docker compose up -d --build
    url="http://localhost:$(web_port)"
    printf 'Waiting for %s ' "$url"
    i=0
    while [ $i -lt 90 ]; do
      if command -v curl >/dev/null 2>&1 && curl -fsS "$url/api/runtime" >/dev/null 2>&1; then
        echo; echo "JobTracker is running at $url  (stop it with ./jobtracker.sh down)"; exit 0
      fi
      printf '.'; sleep 2; i=$((i + 1))
    done
    echo; echo "Still starting. Check progress with ./jobtracker.sh logs, then open $url"
    ;;
  config|setup)
    need_docker
    JOBTRACKER_DB_EXISTS="$(db_exists)" sh setup/wizard.sh
    echo "Apply the new settings with ./jobtracker.sh up"
    ;;
  down|stop)  need_docker; docker compose down ;;
  logs)       need_docker; docker compose logs -f --tail=100 "$@" ;;
  status|ps)  need_docker; docker compose ps ;;
  psql)       need_docker; docker compose exec db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' ;;
  backup)
    need_docker
    f="jobtracker-backup-$(date +%Y%m%d-%H%M%S).sql"
    docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' >"$f"
    echo "Database saved to $f"
    ;;
  reset)
    need_docker
    printf 'This deletes the database and every account and application in it. Type DELETE to continue: '
    read -r answer
    [ "$answer" = "DELETE" ] || { echo "Cancelled."; exit 1; }
    docker compose down -v
    echo "Removed. Run ./jobtracker.sh to start fresh."
    ;;
  help|-h|--help)
    sed -n '2,5p' "$0" | sed 's/^# \{0,1\}//'
    ;;
  *) echo "Unknown command: $cmd  (try ./jobtracker.sh help)"; exit 1 ;;
esac
