#!/bin/sh
# JobTracker setup: asks whether you want to customise the configuration, then writes .env
# for docker compose. Plain POSIX sh: runs on macOS, Linux, Git Bash and in the `setup` container.
#
#   sh setup/wizard.sh            ask first, then write .env
#   sh setup/wizard.sh --defaults write .env with defaults (and fresh secrets) without asking
set -eu

cd "$(dirname "$0")/.."
ENV_FILE=".env"
NONINTERACTIVE=0
[ "${1:-}" = "--defaults" ] && NONINTERACTIVE=1

if [ -t 1 ]; then B="$(printf '\033[1m')"; D="$(printf '\033[2m')"; A="$(printf '\033[38;5;202m')"; R="$(printf '\033[0m')"
else B=""; D=""; A=""; R=""; fi

say()  { printf '%s\n' "$*"; }
rand() { LC_ALL=C tr -dc 'A-Za-z0-9' </dev/urandom 2>/dev/null | head -c "${1:-32}"; }

# Current value: from the existing .env, else the default.
current() {
  v=""
  [ -f "$ENV_FILE" ] && v="$(sed -n "s/^$1=//p" "$ENV_FILE" | tail -n 1 | sed "s/^'\(.*\)'\$/\1/")"
  [ -n "$v" ] && printf '%s' "$v" || printf '%s' "${2:-}"
}

# ask VAR "Question" default
ask() {
  printf '  %s %s[%s]%s: ' "$2" "$D" "$3" "$R"
  read -r ans || ans=""
  [ -z "$ans" ] && ans="$3"
  eval "$1=\$ans"
}

# ask_yn VAR "Question" y|n
ask_yn() {
  while :; do
    if [ "$3" = "y" ]; then hint="Y/n"; else hint="y/N"; fi
    printf '  %s %s[%s]%s: ' "$2" "$D" "$hint" "$R"
    read -r ans || ans=""
    [ -z "$ans" ] && ans="$3"
    case "$ans" in
      y|Y|yes|YES) eval "$1=true"; return ;;
      n|N|no|NO)   eval "$1=false"; return ;;
    esac
    say "  Please answer y or n."
  done
}

# ask_secret VAR "Question"  (hidden input; empty keeps the current value)
ask_secret() {
  printf '  %s %s[hidden, Enter to keep]%s: ' "$2" "$D" "$R"
  if [ -t 0 ]; then stty -echo; read -r ans || ans=""; stty echo; printf '\n'; else read -r ans || ans=""; fi
  [ -n "$ans" ] && eval "$1=\$ans"
  return 0
}

ask_port() {
  while :; do
    ask "$1" "$2" "$3"
    eval "p=\$$1"
    case "$p" in ''|*[!0-9]*) ;; *) [ "$p" -ge 1 ] && [ "$p" -le 65535 ] && return ;; esac
    say "  A port is a number from 1 to 65535."
  done
}

# Values written to .env must not contain quotes, spaces or $ (compose would mangle them).
ask_plain() {
  while :; do
    ask "$1" "$2" "$3"
    eval "v=\$$1"
    case "$v" in *[\'\"\ \$\`\\]*) say "  Please avoid quotes, spaces, \$ and backslashes." ;; *) return ;; esac
  done
}

mask() { n=$(printf '%s' "$1" | wc -c | tr -d ' '); [ "$n" -eq 0 ] && printf '(none)' || printf '%s' "$(printf '%s' "$1" | cut -c1-3)…($n chars)"; }

# ---------------------------------------------------------------- defaults / current values
WEB_PORT="$(current WEB_PORT 3000)"
WEB_BIND="$(current WEB_BIND 0.0.0.0)"
POSTGRES_USER="$(current POSTGRES_USER jobtracker)"
POSTGRES_DB="$(current POSTGRES_DB jobtracker)"
# A database made by an earlier plain `docker compose up` already uses the default password (only set on creation).
if [ "${JOBTRACKER_DB_EXISTS:-0}" = 1 ]; then PG_DEFAULT=jobtracker; else PG_DEFAULT="$(rand 24)"; fi
POSTGRES_PASSWORD="$(current POSTGRES_PASSWORD "$PG_DEFAULT")"
JWT_SECRET="$(current JWT_SECRET "$(rand 48)")"
ALLOW_SIGNUP="$(current ALLOW_SIGNUP true)"
INSTALL_BROWSER="$(current INSTALL_BROWSER false)"
JOBSCRAPER_AGENT_ENABLED="$(current JOBSCRAPER_AGENT_ENABLED false)"
JOBSCRAPER_LLM_PROVIDER="$(current JOBSCRAPER_LLM_PROVIDER "")"
JOBSCRAPER_LLM_MODEL="$(current JOBSCRAPER_LLM_MODEL "")"
JOBSCRAPER_LLM_BASE_URL="$(current JOBSCRAPER_LLM_BASE_URL "")"
JOBSCRAPER_LLM_API_KEY="$(current JOBSCRAPER_LLM_API_KEY "")"
INSTALL_AGENT_SDK="$(current INSTALL_AGENT_SDK false)"
GOOGLE_CLIENT_ID="$(current GOOGLE_CLIENT_ID "")"
TZ_VALUE="$(current TZ "${TZ:-UTC}")"
HAD_ENV=0; [ -f "$ENV_FILE" ] && HAD_ENV=1
OLD_PG_PASSWORD="$POSTGRES_PASSWORD"

say ""
say "${B}${A}■${R} ${B}JobTracker setup${R}"
say "${D}  Web app, API and PostgreSQL, all on this machine.${R}"
say ""

CUSTOMISE=false
if [ "$NONINTERACTIVE" = 0 ]; then
  if [ "$HAD_ENV" = 1 ]; then
    say "  Found your saved settings in .env (web app on port $WEB_PORT)."
    ask_yn CUSTOMISE "Do you want to make changes to the configuration?" n
  else
    say "  No settings yet. Defaults: web app on port 3000, sign-ups open, search agent off,"
    say "  and a random database password and login secret."
    ask_yn CUSTOMISE "Do you want to make custom changes to the configuration?" n
  fi
fi

if [ "$CUSTOMISE" = true ]; then
  say ""
  say "${B}Web${R}"
  ask_port WEB_PORT "Port for the web app (http://localhost:<port>)" "$WEB_PORT"
  ask_yn LAN "Let other devices on your network open it? (needed to sync your phone or laptop)" "$( [ "$WEB_BIND" = 127.0.0.1 ] && echo n || echo y )"
  [ "$LAN" = true ] && WEB_BIND=0.0.0.0 || WEB_BIND=127.0.0.1
  ask_yn ALLOW_SIGNUP "Let new people create accounts? (the first account is always allowed)" "$( [ "$ALLOW_SIGNUP" = false ] && echo n || echo y )"

  say ""
  say "${B}Database (PostgreSQL)${R}"
  ask_plain POSTGRES_USER "Database user" "$POSTGRES_USER"
  ask_plain POSTGRES_DB "Database name" "$POSTGRES_DB"
  ask_yn NEWPW "Generate a new random database password?" "$( [ "$HAD_ENV" = 1 ] || [ "${JOBTRACKER_DB_EXISTS:-0}" = 1 ] && echo n || echo y )"
  if [ "$NEWPW" = true ]; then POSTGRES_PASSWORD="$(rand 24)"; else
    while :; do
      ask_secret POSTGRES_PASSWORD "Database password"
      case "$POSTGRES_PASSWORD" in *[\'\"\ \$\`\\]*) say "  Please avoid quotes, spaces, \$ and backslashes."; POSTGRES_PASSWORD="$OLD_PG_PASSWORD" ;; *) break ;; esac
    done
  fi
  if [ "$HAD_ENV" = 1 ] && [ "$POSTGRES_PASSWORD" != "$OLD_PG_PASSWORD" ]; then
    say "  ${A}Note:${R} an existing database keeps its old password. The new one applies only to a fresh"
    say "  database (after ./jobtracker.sh reset, which deletes your data)."
  fi
  ask_yn NEWJWT "Generate a new login secret? (signs everyone out)" n
  [ "$NEWJWT" = true ] && JWT_SECRET="$(rand 48)"

  say ""
  say "${B}Job search${R}"
  ask_yn INSTALL_BROWSER "Install a headless browser for JavaScript-only career sites? (+~400 MB)" "$( [ "$INSTALL_BROWSER" = true ] && echo y || echo n )"
  ask_yn JOBSCRAPER_AGENT_ENABLED "Turn on the search agent? (needs a model you run, or an API key)" "$( [ "$JOBSCRAPER_AGENT_ENABLED" = true ] && echo y || echo n )"
  if [ "$JOBSCRAPER_AGENT_ENABLED" = true ]; then
    while :; do
      ask JOBSCRAPER_LLM_PROVIDER "Provider: ollama, openai_compatible or anthropic" "${JOBSCRAPER_LLM_PROVIDER:-ollama}"
      case "$JOBSCRAPER_LLM_PROVIDER" in ollama|openai_compatible|anthropic) break ;; esac
      say "  Choose ollama, openai_compatible or anthropic."
    done
    case "$JOBSCRAPER_LLM_PROVIDER" in
      ollama)            dm="llama3.1"; du="http://host.docker.internal:11434" ;;
      openai_compatible) dm="";         du="http://host.docker.internal:8000/v1" ;;
      anthropic)         dm="claude-opus-5-5"; du="" ;;
    esac
    ask_plain JOBSCRAPER_LLM_MODEL "Model" "${JOBSCRAPER_LLM_MODEL:-$dm}"
    if [ "$JOBSCRAPER_LLM_PROVIDER" != anthropic ]; then
      ask_plain JOBSCRAPER_LLM_BASE_URL "Base URL (host.docker.internal = this machine)" "${JOBSCRAPER_LLM_BASE_URL:-$du}"
    else
      JOBSCRAPER_LLM_BASE_URL=""
    fi
    if [ "$JOBSCRAPER_LLM_PROVIDER" != ollama ]; then
      OLD_KEY="$JOBSCRAPER_LLM_API_KEY"
      while :; do
        ask_secret JOBSCRAPER_LLM_API_KEY "API key"
        case "$JOBSCRAPER_LLM_API_KEY" in *[\'\"\ \$\`\\]*) say "  That doesn't look like an API key (quotes, spaces or \$)."; JOBSCRAPER_LLM_API_KEY="$OLD_KEY" ;; *) break ;; esac
      done
    fi
    [ "$JOBSCRAPER_LLM_PROVIDER" = anthropic ] && INSTALL_AGENT_SDK=true || INSTALL_AGENT_SDK=false
  fi

  say ""
  say "${B}Email sync (optional)${R}"
  say "  ${D}A Google OAuth client ID lets everyone using this copy connect Gmail without pasting one."
  say "  Make a Web client in Google Cloud with http://localhost:$WEB_PORT as an authorized JavaScript origin.${R}"
  GCID_WAS="$GOOGLE_CLIENT_ID"
  while :; do
    ask_plain GOOGLE_CLIENT_ID "Google client ID (Enter to keep, - for none)" "${GCID_WAS:-none}"
    case "$GOOGLE_CLIENT_ID" in -|none) GOOGLE_CLIENT_ID=""; break ;; *.apps.googleusercontent.com) break ;; esac
    say "  A client ID ends in .apps.googleusercontent.com."
  done

  say ""
  say "${B}Other${R}"
  ask_plain TZ_VALUE "Time zone (e.g. Asia/Kolkata)" "$TZ_VALUE"
fi

if [ "$CUSTOMISE" = false ] && [ "$HAD_ENV" = 1 ] && [ "$NONINTERACTIVE" = 0 ]; then
  say "  Keeping your current settings."
  exit 0
fi

# ---------------------------------------------------------------- write .env
umask 077
TMP="$ENV_FILE.tmp.$$"
cat >"$TMP" <<EOF
# JobTracker settings, written by setup/wizard.sh on $(date -u +%Y-%m-%dT%H:%M:%SZ).
# Change them with ./jobtracker.sh config (or .\\jobtracker.ps1 config). Keep this file private.
JOBTRACKER_CONFIGURED=1
WEB_PORT=$WEB_PORT
WEB_BIND=$WEB_BIND
POSTGRES_USER=$POSTGRES_USER
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
POSTGRES_DB=$POSTGRES_DB
JWT_SECRET=$JWT_SECRET
ALLOW_SIGNUP=$ALLOW_SIGNUP
INSTALL_BROWSER=$INSTALL_BROWSER
JOBSCRAPER_AGENT_ENABLED=$JOBSCRAPER_AGENT_ENABLED
JOBSCRAPER_LLM_PROVIDER=$JOBSCRAPER_LLM_PROVIDER
JOBSCRAPER_LLM_MODEL=$JOBSCRAPER_LLM_MODEL
JOBSCRAPER_LLM_BASE_URL=$JOBSCRAPER_LLM_BASE_URL
JOBSCRAPER_LLM_API_KEY=$JOBSCRAPER_LLM_API_KEY
INSTALL_AGENT_SDK=$INSTALL_AGENT_SDK
GOOGLE_CLIENT_ID=$GOOGLE_CLIENT_ID
TZ=$TZ_VALUE
EOF
mv "$TMP" "$ENV_FILE"
chmod 600 "$ENV_FILE" 2>/dev/null || true

say ""
say "${B}Saved to .env${R}"
say "  Web app        http://localhost:$WEB_PORT  ($( [ "$WEB_BIND" = 127.0.0.1 ] && echo 'this machine only' || echo 'also reachable from your network' ))"
say "  Sign-ups       $( [ "$ALLOW_SIGNUP" = true ] && echo open || echo 'closed (first account only)' )"
say "  Database       $POSTGRES_USER@$POSTGRES_DB, password $(mask "$POSTGRES_PASSWORD")"
say "  Login secret   $(mask "$JWT_SECRET")"
say "  Browser        $INSTALL_BROWSER"
if [ "$JOBSCRAPER_AGENT_ENABLED" = true ]; then
  say "  Search agent   on: $JOBSCRAPER_LLM_PROVIDER / ${JOBSCRAPER_LLM_MODEL:-default model}, key $(mask "$JOBSCRAPER_LLM_API_KEY")"
else
  say "  Search agent   off"
fi
say "  Email sync     $( [ -n "$GOOGLE_CLIENT_ID" ] && echo "client ID set" || echo 'each person pastes their own client ID' )"
say ""
