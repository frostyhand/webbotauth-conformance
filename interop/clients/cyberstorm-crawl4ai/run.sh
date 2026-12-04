#!/usr/bin/env bash
# Client: cyberstormdotmu/bot-authentication examples/crawl4ai-hook (crawl4ai
# before_goto hook that calls bot_auth.BotAuth and sets the result with Playwright's
# page.set_extra_http_headers), installed from the local clone at the pinned commit
# with versions constrained to the repo's uv.lock, Playwright Chromium installed
# into .venv. The example's main.py is run unchanged from the clone, exactly as its
# README says (`main.py <url>`), with the capture URL as the argument.
# Defaults: main.py hardcodes the RFC 9421 Appendix B.1.4 Ed25519 test key and calls
# BotAuth without signAgent, so there is no key or Signature-Agent input; neither
# the suite key nor a Signature-Agent is used.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/cyberstormdotmu_bot-authentication" && pwd)}"
PIN=5f345e4
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
(cd "$IMPL" && for p in bot-auth crawl4ai-hook; do uv export -q --frozen --no-hashes --no-dev --no-emit-workspace --package "$p"; done) | grep -v '^#' | sort -u > .venv/constraints.txt
# crawl4ai-hook has no package code of its own (main.py is run as a script), so only
# its declared dependencies are installed, plus the library from the clone.
uv pip install -q --python .venv/bin/python -c .venv/constraints.txt "$IMPL" "crawl4ai>=0.7.1" "playwright>=1.53.0"
uv pip freeze --python .venv/bin/python | grep -iE '^(bot-auth|crawl4ai|playwright|http-message-signatures|cryptography)[=@ ]'
export PLAYWRIGHT_BROWSERS_PATH="$HERE/.venv/ms-playwright"
export CRAWL4_AI_BASE_DIRECTORY="$HERE/.venv/crawl4ai-home"
mkdir -p "$CRAWL4_AI_BASE_DIRECTORY"
.venv/bin/python -m playwright install chromium
cd "$HERE/.venv"   # keep any files crawl4ai writes to the cwd out of the clone
PYTHONDONTWRITEBYTECODE=1 "$HERE/.venv/bin/python" "$IMPL/examples/crawl4ai-hook/main.py" \
  "${TARGET:-http://127.0.0.1:9190/cyberstorm-crawl4ai/resource?q=1}"
