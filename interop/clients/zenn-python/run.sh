#!/usr/bin/env bash
# Client: the "Python script" listed in the draft, from the Zenn article
# https://zenn.dev/oymk/articles/944069e5eddc27 (example.py). driver.py is that script
# verbatim with four edits, each marked "CHANGED (interop)":
#   1. local_key_store = the suite Ed25519 JWK, read at runtime from keys/a.private.json;
#   2. the JWK Set it fetches to pick a matching local key (kid and x) = the suite URL
#      instead of Cloudflare's demo directory (needed for edit 1 to work);
#   3. url = the capture server;
#   4. signature_agent = sig="<suite url>" (the script sends this string verbatim in the
#      Signature-Agent header and in the signature base; "sig" is the script's label).
# The article pins no versions; requests and cryptography are installed unpinned.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
uv pip install -q --python .venv/bin/python requests cryptography
uv pip freeze --python .venv/bin/python | grep -iE '^(requests|cryptography)=='
KEY="$HERE/../../../keys/a.private.json" \
TARGET="${TARGET:-http://127.0.0.1:9190/zenn-python/resource?q=1}" \
  PYTHONDONTWRITEBYTECODE=1 .venv/bin/python "$HERE/driver.py"
