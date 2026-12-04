#!/usr/bin/env bash
# Client: HumanSecurity/human-verified-ai-agent request signer (request_signer.py,
# agent_key_manager.py, request_orchestrator.py), imported unchanged from the local
# clone at the pinned commit (the repo is not a package). Only the dependencies those
# three modules import are installed, with the specifiers from its requirements.txt
# (python-a2a and google-generativeai are for the LLM showcases and are not needed).
# driver.py calls request_orchestrator.send_request(...) exactly as
# showcases/simple_success_showcase.py does, with:
#   - key_path = a sentinel path whose reads agent_key_manager's own JWK loader is
#     served from memory (the suite Ed25519 JWK from keys/a.private.json), so the
#     key is never written to a file (see driver.py);
#   - signature_agent = sig1="<url from keys/a.private.json>" (the signer copies this
#     string verbatim into Signature-Agent; sig1 is its fixed label).
# No LLM showcase is run.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/HumanSecurity_human-verified-ai-agent" && pwd)}"
PIN=810aae8
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
uv pip install -q --python .venv/bin/python "requests>=2.32.4" "cryptography>=44.0.1" "jwcrypto>=1.5.6" "http-sfv" "http-message-signatures>=0.7.0"
uv pip freeze --python .venv/bin/python | grep -iE '^(requests|cryptography|jwcrypto|http-sfv|http-message-signatures)=='
KEY="$HERE/../../../keys/a.private.json" \
IMPL="$IMPL" \
TARGET="${TARGET:-http://127.0.0.1:9190/human-verified-agent/resource?q=1}" \
  PYTHONDONTWRITEBYTECODE=1 .venv/bin/python "$HERE/driver.py"
