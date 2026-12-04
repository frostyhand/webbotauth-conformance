#!/usr/bin/env bash
# Drives stytchauth/web-bot-auth-example sign-and-fetch.js (Puppeteer path) against the
# capture server. Its own key + serve-jwks.js is localhost-only (it needs a Pinggy
# tunnel), so it is run with the suite Ed25519 key and the suite Signature-Agent URL:
#  - Signature-Agent URL: passed as the script's documented CLI argument.
#  - Key: preload.mjs answers crypto-utils.js's reads of test-private-key.pem /
#    test-public-key.pem from memory (derived from keys/a.private.json); no PEM is written.
#  - Target: the hardcoded page.goto('https://isagent.dev') is replaced with the capture URL
#    in a working copy (the only source edit; printed below as a diff).
# STYTCH_PUBLIC_TOKEN is left unset, so the script skips its api.isagent.dev POST.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/stytchauth_web-bot-auth-example" && pwd)}"
PIN=3556c8b
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
TARGET="${TARGET:-http://127.0.0.1:9190/stytch-puppeteer/resource?q=1}"
CAP="$HERE/../../captures/$(echo "$TARGET" | sed -E 's#^https?://[^/]+/([^/?]+).*#\1#').jsonl"
APP="$HERE/vendor/app"
export PUPPETEER_CACHE_DIR="$HERE/vendor/.cache/puppeteer"
mkdir -p "$APP"
cp "$IMPL/package.json" "$IMPL/package-lock.json" "$IMPL/crypto-utils.js" "$APP/"
sed "s#page.goto('https://isagent.dev'#page.goto(process.env.TARGET#" "$IMPL/sign-and-fetch.js" > "$APP/sign-and-fetch.js"
diff -u "$IMPL/sign-and-fetch.js" "$APP/sign-and-fetch.js" | sed 's#^#  [diff] #' || true
[ -d "$APP/node_modules" ] || (cd "$APP" && npm ci --no-audit --no-fund --loglevel=error)
# Host workaround: on this host (Node 26) Puppeteer's installer downloads the Chrome zip
# but leaves a partial extraction (no Contents/Frameworks), so launch fails with a dlopen
# error. The zip itself is intact; re-extract it with macOS ditto when that happens.
for z in "$PUPPETEER_CACHE_DIR"/chrome/*-chrome-mac-*.zip; do
  [ -f "$z" ] || continue
  d="$PUPPETEER_CACHE_DIR/chrome/mac_arm-$(basename "$z" | cut -d- -f1)"
  if ! ls "$d"/chrome-mac-*/*.app/Contents/Frameworks >/dev/null 2>&1; then
    rm -rf "$d" && mkdir -p "$d" && ditto -x -k "$z" "$d"
  fi
done
KEYFILE="$HERE/../../../keys/a.private.json"
SA_URL="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).url)' "$KEYFILE")"
before=$( [ -f "$CAP" ] && wc -l < "$CAP" || echo 0 )
cd "$APP"
env -u STYTCH_PUBLIC_TOKEN KEY="$KEYFILE" TARGET="$TARGET" \
  node --import "$HERE/preload.mjs" sign-and-fetch.js "$SA_URL" &
PID=$!
# The script never exits by itself (it leaves the browser open and says "run Ctrl-C");
# after navigation it also tries page.click('button'), which fails on the capture page.
# Wait for the capture, then send SIGINT (Puppeteer closes Chrome on SIGINT).
for _ in $(seq 1 120); do
  now=$( [ -f "$CAP" ] && wc -l < "$CAP" || echo 0 )
  [ "$now" -gt "$before" ] && break
  kill -0 "$PID" 2>/dev/null || break
  sleep 0.5
done
sleep 3
kill -INT "$PID" 2>/dev/null || true
wait "$PID" 2>/dev/null || true
now=$( [ -f "$CAP" ] && wc -l < "$CAP" || echo 0 )
echo "captured $((now - before)) new request(s) in $CAP"
