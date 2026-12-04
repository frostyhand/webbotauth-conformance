#!/usr/bin/env bash
# Drives olipayne/guzzle-web-bot-auth-middleware: one signed GET to the capture server.
# Uses the local clone at the pinned commit via a Composer path repository (copied, not symlinked).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$HERE/../../../../wba-impls/olipayne_guzzle-web-bot-auth-middleware}"
PIN=14853cb
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
cat > composer.json <<JSON
{
  "require": {
    "olipayne/guzzle-web-bot-auth-middleware": "2.0.0",
    "guzzlehttp/guzzle": "^7.0"
  },
  "repositories": [
    { "type": "path", "url": "$IMPL", "options": { "symlink": false, "versions": { "olipayne/guzzle-web-bot-auth-middleware": "2.0.0" } } }
  ],
  "config": { "vendor-dir": "vendor", "sort-packages": true }
}
JSON
[ -d vendor ] || composer install --no-interaction --no-progress --quiet
KEY="$HERE/../../../keys/a.private.json" \
TARGET="${TARGET:-http://127.0.0.1:9190/guzzle-middleware/resource?q=1}" \
  php "$HERE/send.php"
