#!/usr/bin/env bash
# Builds the self-contained server for Linux x64 (glibc) in ./release/app
set -euo pipefail
cd "$(dirname "$0")/.."

NEXT_TELEMETRY_DISABLED=1 npx next build
rm -rf release && mkdir -p release/app/scripts
cp -R .next/standalone/. release/app/
cp -R .next/static release/app/.next/static
[ -d public ] && cp -R public release/app/public
cp -R drizzle release/app/drizzle

# Local secrets and data must never travel with the build.
rm -rf release/app/.data release/app/.env* release/app/tests

# Each script as a single file: the traced node_modules only has what the app uses.
npx esbuild scripts/migrate.mjs scripts/invite.mjs --bundle --platform=node --format=esm --log-level=error \
  --banner:js='import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' \
  --outdir=release/app/scripts --out-extension:.js=.mjs

# sharp is compiled per platform: swap this machine's build for the Linux one.
SHARP="$(node -p 'JSON.parse(require("fs").readFileSync("node_modules/sharp/package.json")).version')"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
(cd "$TMP" && npm init -y >/dev/null && npm i "sharp@$SHARP" --os=linux --cpu=x64 --libc=glibc --no-audit --no-fund --silent)
rm -rf release/app/node_modules/@img
cp -R "$TMP/node_modules/@img" release/app/node_modules/@img

git rev-parse --short HEAD > release/app/REVISION
du -sh release/app | cut -f1
