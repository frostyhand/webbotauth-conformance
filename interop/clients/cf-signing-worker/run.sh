#!/usr/bin/env bash
# Client: Cloudflare signing Worker example (examples/signing-worker in cloudflare/web-bot-auth),
# run locally with wrangler dev from a clone at the pinned commit (npm ci at the repo root).
# Run 1 ("cf-signing-worker"): the example's shipped configuration (RFC 9421 test key,
#   SIGNATURE_AGENT as in wrangler.jsonc); only TARGET is pointed at the capture server.
# Run 2 ("cf-signing-worker-wellknown"): same, with SIGNATURE_AGENT set to the demo's
#   well-known directory URL, to check the signature itself.
set -euo pipefail
repo="$(cd "$(dirname "$0")/../../../../wba-impls/cloudflare_web-bot-auth" && pwd)"
git -C "$repo" rev-parse --short HEAD
run() {
  local id="$1"; shift
  (cd "$repo/examples/signing-worker" && "$repo/node_modules/.bin/wrangler" dev --port 8790 \
     --var "TARGET:http://127.0.0.1:9190/$id/resource?q=1" "$@" > "/tmp/wbac-$id.log" 2>&1) &
  local pid=$!
  for _ in $(seq 1 60); do curl -s -o /dev/null http://127.0.0.1:8790/ && break; sleep 1; done
  curl -s http://127.0.0.1:8790/ >/dev/null
  kill "$pid" 2>/dev/null; pkill -f "wrangler dev --port 8790" || true; sleep 1
}
run cf-signing-worker
run cf-signing-worker-wellknown --var "SIGNATURE_AGENT:https://http-message-signatures-example.research.cloudflare.com/.well-known/http-message-signatures-directory"
