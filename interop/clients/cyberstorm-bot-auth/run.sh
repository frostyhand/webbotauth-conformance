#!/usr/bin/env bash
# Client: cyberstormdotmu/bot-authentication, library src/bot_auth (BotAuth class),
# installed from the local clone at the pinned commit, with dependency versions
# constrained to the repo's own uv.lock. driver.py calls
# BotAuth([ed_jwk], signAgent=...).get_bot_signature_header(TARGET) and sends the
# returned headers with requests.get, the way the repo's examples use it.
# Key input: the suite Ed25519 JWK (read at runtime from keys/a.private.json).
# Signature-Agent input: the library sends the signAgent string verbatim, so the
# driver passes the draft's dictionary form keyed to the library's fixed label:
#   sig1="<url from keys/a.private.json>"
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/cyberstormdotmu_bot-authentication" && pwd)}"
PIN=5f345e4
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
(cd "$IMPL" && uv export -q --frozen --no-hashes --no-dev --no-emit-workspace --package bot-auth) > .venv/constraints.txt
uv pip install -q --python .venv/bin/python -c .venv/constraints.txt "$IMPL"
uv pip freeze --python .venv/bin/python | grep -iE '^(bot-auth|http-message-signatures|http-sfv|cryptography|requests)[=@ ]'
KEY="$HERE/../../../keys/a.private.json" \
TARGET="${TARGET:-http://127.0.0.1:9190/cyberstorm-bot-auth/resource?q=1}" \
  PYTHONDONTWRITEBYTECODE=1 .venv/bin/python "$HERE/driver.py"
