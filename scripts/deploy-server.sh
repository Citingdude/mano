#!/usr/bin/env bash
# Runs on the server (the GitHub deploy workflow calls it over SSH, after checking out the
# commit to deploy): installs the API's dependencies and (re)starts it with pm2.
# Safe to run by hand too: `bash scripts/deploy-server.sh` from the checkout.
set -euo pipefail

cd "$(dirname "$0")/.."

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

# Run the API with this Node, whichever Node pm2 itself runs on
export MANO_NODE="$(command -v node)"
"$PM2" startOrRestart api/ecosystem.config.cjs --update-env
"$PM2" save >/dev/null

# Wait until the API answers, so a broken deploy fails the workflow
# Read it the way Node's --env-file does: the last MANO_ADDR wins, and a trailing
# "# comment" and quotes are not part of the value
ADDR="$(grep -E '^[[:space:]]*MANO_ADDR=' api/.env 2>/dev/null | tail -n 1 | cut -d= -f2- \
  | sed -E 's/[[:space:]]+#.*$//' | tr -d '"'"'"' [:space:]' || true)"
ADDR="${ADDR:-127.0.0.1:3000}"
for _ in $(seq 1 15); do
  if curl -fsS -o /dev/null "http://$ADDR/api/health"; then
    echo "API is up on $ADDR"
    exit 0
  fi
  sleep 1
done
echo "API did not come up on $ADDR; recent logs:" >&2
"$PM2" logs mano-api --lines 40 --nostream >&2 || true
exit 1
