#!/usr/bin/env bash
# Client: Cloudflare HTTPie plugin, examples/httpie-web-bot-auth in cloudflare/web-bot-auth,
# installed with httpie into .venv from the local clone at the pinned commit (built
# from a copy), with versions constrained to the example's own uv.lock (which pins
# bot-auth 0.3.1 and http-message-signatures 1.0.0 from PyPI). Run as its README
# describes: HTTPIE_WBA_KEY=<path to JWK> http 'http+wba://...'.
# Configuration only:
#   - HTTPIE_WBA_KEY is a bash process substitution (/dev/fd/N pipe) that emits the
#     suite Ed25519 JWK read from keys/a.private.json, so the key is never written to
#     a file;
#   - the plugin takes Signature-Agent from the request's own Signature-Agent header
#     and hands it to bot_auth verbatim, so the request carries
#     Signature-Agent: sig1="<url from keys/a.private.json>" (sig1 is bot_auth's label);
#   - HTTPIE_CONFIG_DIR points into .venv so nothing is written to ~/.config.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/cloudflare_web-bot-auth" && pwd)}"
PIN=6762be2
EX="$IMPL/examples/httpie-web-bot-auth"
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
(cd "$EX" && uv export -q --frozen --no-hashes --no-dev --no-emit-project) | grep -v '^#' > .venv/constraints.txt
rm -rf .venv/src-plugin && cp -R "$EX" .venv/src-plugin
uv pip install -q --python .venv/bin/python -c .venv/constraints.txt httpie .venv/src-plugin
uv pip freeze --python .venv/bin/python | grep -iE '^(httpie|httpie-web-bot-auth|bot-auth|http-message-signatures|http-sfv|cryptography|requests)[=@ ]'
KEYFILE="$HERE/../../../keys/a.private.json"
SA="$(.venv/bin/python -c 'import json,sys; print(json.load(open(sys.argv[1]))["url"])' "$KEYFILE")"
TARGET="${TARGET:-http://127.0.0.1:9190/cf-httpie/resource?q=1}"
export HTTPIE_CONFIG_DIR="$HERE/.venv/httpie-config"
HTTPIE_WBA_KEY=<(.venv/bin/python -c 'import json,sys; print(json.dumps(json.load(open(sys.argv[1]))["ed"]))' "$KEYFILE") \
  .venv/bin/http --ignore-stdin --print=HhBb GET "${TARGET/http:/http+wba:}" "Signature-Agent:sig1=\"$SA\""
