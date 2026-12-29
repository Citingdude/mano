#!/usr/bin/env bash
# Runs on the server (the GitHub deploy workflow calls it over SSH, after checking out the
# commit to deploy): installs the API's dependencies and (re)starts it with pm2.
# Safe to run by hand too: `bash scripts/deploy-server.sh` from the checkout. For staging:
# `MANO_PM2_NAME=mano-api-staging bash scripts/deploy-server.sh`.
set -euo pipefail

cd "$(dirname "$0")/.."

# The pm2 process to (re)start: mano-api for production, mano-api-staging for staging
export MANO_PM2_NAME="${MANO_PM2_NAME:-mano-api}"
NAME="$MANO_PM2_NAME"

# Where the API listens. Read it the way Node's --env-file does: the last MANO_ADDR wins, and
# a trailing "# comment" and quotes are not part of the value
ADDR="$(grep -E '^[[:space:]]*MANO_ADDR=' api/.env 2>/dev/null | tail -n 1 | cut -d= -f2- \
  | sed -E 's/[[:space:]]+#.*$//' | tr -d '"'"'"' [:space:]' || true)"
if [ -z "$ADDR" ] && [ "$NAME" != mano-api ]; then
  # On the default port the health check below would get its answer from production
  echo "set MANO_ADDR in $PWD/api/.env: $NAME needs a port of its own" >&2
  exit 1
fi
ADDR="${ADDR:-127.0.0.1:3000}"

# A non-interactive SSH session doesn't read ~/.bashrc, so load nvm (if used) ourselves and
# switch to the Node version in .nvmrc
export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
if [ -s "$NVM_DIR/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$NVM_DIR/nvm.sh"
  nvm install >/dev/null # no-op when that version is already there
  nvm use >/dev/null
fi
echo "node $(node -v)"

# pnpm, in the version package.json's packageManager names
command -v pnpm >/dev/null || corepack enable
pnpm install --frozen-lockfile --prod --filter "api..."

# pm2 may be installed under another nvm Node version (the one the other apps use)
PM2="$(command -v pm2 || ls -1 "$NVM_DIR"/versions/node/*/bin/pm2 2>/dev/null | tail -n 1 || true)"
if [ -z "$PM2" ]; then
  echo "pm2 not found; install it or put it on the PATH" >&2
  exit 1
fi

# pm2 finds processes by name only: without this check, running this from the staging checkout
# with production's name would replace production
RUNNING_IN="$("$PM2" jlist 2>/dev/null | node -e '
  const line = require("node:fs").readFileSync(0, "utf8").split("\n").find((l) => l.startsWith("[{"))
  const app = JSON.parse(line ?? "[]").find((a) => a.name === process.env.MANO_PM2_NAME)
  if (app) console.log(app.pm2_env.pm_cwd)
')"
if [ -n "$RUNNING_IN" ] && [ -d "$RUNNING_IN" ] && [ ! "$RUNNING_IN" -ef api ]; then
  echo "$NAME already runs from $RUNNING_IN, not from $PWD/api; is MANO_PM2_NAME right?" >&2
  exit 1
fi

# Run the API with this Node, whichever Node pm2 itself runs on
export MANO_NODE="$(command -v node)"
"$PM2" startOrRestart api/ecosystem.config.cjs --update-env
"$PM2" save >/dev/null

# Wait until the API answers, so a broken deploy fails the workflow
for _ in $(seq 1 15); do
  if curl -fsS -o /dev/null "http://$ADDR/api/health"; then
    echo "$NAME is up on $ADDR"
    exit 0
  fi
  sleep 1
done
echo "$NAME did not come up on $ADDR; recent logs:" >&2
"$PM2" logs "$NAME" --lines 40 --nostream >&2 || true
exit 1
