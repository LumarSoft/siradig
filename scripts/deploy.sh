#!/usr/bin/env bash
# Publishes the current commit on the server.
#
#   DEPLOY_HOST=<ssh name> npm run deploy
#
# The server needs, once: the folder with its .env, the database, the pm2 entry
# and the web address. The previous version stays in app.previous.
set -euo pipefail
cd "$(dirname "$0")/.."
HOST="${DEPLOY_HOST:?set DEPLOY_HOST to the ssh name of the server}"
DIR="${DEPLOY_DIR:-/srv/siradig}"

[ -z "$(git status --porcelain)" ] || { echo "There are uncommitted changes"; exit 1; }
# One per line: `set -e` does not stop on a failure in the middle of an && list.
npm run -s typecheck
npm run -s lint
npm test --silent
bash scripts/package.sh

rsync -rtl --delete -e "ssh -o BatchMode=yes" release/app/ "$HOST:$DIR/app.next/"
ssh -o BatchMode=yes "$HOST" DIR="$DIR" bash -s <<'REMOTE'
set -euo pipefail
cd "$DIR"
run() { runuser -u siradig -- "$DIR/bin/node" --env-file="$DIR/.env" "$@"; }
run app.next/scripts/migrate.mjs
rm -rf app.previous
[ -d app ] && mv app app.previous
mv app.next app
healthy() { for _ in $(seq 1 30); do curl -fs -m 3 -o /dev/null http://127.0.0.1:3013/entrar && return 0; sleep 1; done; return 1; }
pm2 startOrRestart ecosystem.config.cjs >/dev/null
if healthy; then echo "online: $(cat app/REVISION)"; else
  echo "the new version does not answer: going back"
  [ -d app.previous ] && rm -rf app && mv app.previous app && pm2 startOrRestart ecosystem.config.cjs >/dev/null
  exit 1
fi
REMOTE
