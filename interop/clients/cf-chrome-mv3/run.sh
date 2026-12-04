#!/usr/bin/env bash
# Drives Cloudflare's Web Bot Auth Chrome MV3 extension (cloudflare/web-bot-auth,
# examples/browser-extension): builds it per its README from the pinned commit, loads it
# unpacked into Chrome for Testing via Puppeteer (new headless), and navigates to the
# capture URL. The extension hardcodes its key (RFC 9421 B.1.4 test key) and Signature-Agent,
# so it runs with its own defaults. Then, separately and labelled "logic only", runs the
# same built background.mjs in Node with a stub chrome global (logic.mjs).
#   LOGIC=0 ./run.sh   skips the logic-only run.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/cloudflare_web-bot-auth" && pwd)}"
PIN=6762be2
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
TARGET="${TARGET:-http://127.0.0.1:9190/cf-chrome-mv3/resource?q=1}"
LOGIC_TARGET="${LOGIC_TARGET:-http://127.0.0.1:9190/cf-chrome-mv3-logic/resource?q=1}"
SRC="$HERE/vendor/src"
EXT="$SRC/examples/browser-extension"
export PUPPETEER_CACHE_DIR="$HERE/vendor/.cache/puppeteer"

if [ ! -f "$EXT/dist/mv3/chromium/manifest.json" ]; then
  rm -rf "$SRC" && mkdir -p "$SRC"
  git -C "$IMPL" archive "$PIN" | tar -x -C "$SRC"      # exact pinned tree, clone untouched
  (cd "$SRC" && npm ci --no-audit --no-fund --loglevel=error \
     -w packages/http-message-sig -w packages/jsonwebkey-thumbprint -w packages/web-bot-auth \
     -w examples/browser-extension --include-workspace-root \
   && npm run build >/dev/null)
  (cd "$EXT" && npm run bundle:chrome)                  # README: build:chrome + bundle (adds manifest.json)
fi
[ -d "$HERE/vendor/driver/node_modules/puppeteer" ] || \
  npm install --prefix "$HERE/vendor/driver" --no-audit --no-fund --loglevel=error puppeteer@24.21.0
# Host workaround (same as stytch-puppeteer): Puppeteer's installer leaves a partial Chrome
# extraction on this host; re-extract the intact zip with ditto.
for z in "$PUPPETEER_CACHE_DIR"/chrome/*-chrome-mac-*.zip; do
  [ -f "$z" ] || continue
  d="$PUPPETEER_CACHE_DIR/chrome/mac_arm-$(basename "$z" | cut -d- -f1)"
  ls "$d"/chrome-mac-*/*.app/Contents/Frameworks >/dev/null 2>&1 || { rm -rf "$d" && mkdir -p "$d" && ditto -x -k "$z" "$d"; }
done

echo "== extension in Chrome (unpacked, Puppeteer) =="
node "$HERE/drive.mjs" "$EXT/dist/mv3/chromium" "$TARGET"
if [ "${LOGIC:-1}" != 0 ]; then
  echo "== LOGIC ONLY, NOT THE EXTENSION =="
  node "$HERE/logic.mjs" "$EXT/dist/mv3/chromium/background.mjs" "$LOGIC_TARGET"
fi
