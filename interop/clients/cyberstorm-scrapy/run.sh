#!/usr/bin/env bash
# Client: cyberstormdotmu/bot-authentication examples/scrapy-spider (Scrapy downloader
# middleware scrapy_spider.WebBotAuthMiddleware over bot_auth.BotAuth), installed from
# the local clone at the pinned commit with versions constrained to the repo's uv.lock.
# driver.py loads the example's own spider class from examples/scrapy-spider/main.py
# unchanged and runs it with Scrapy's CrawlerProcess, which is what
# `scrapy runspider main.py` does. Configuration only:
#   - start_urls passed as a spider argument (= `-a`), pointing at the capture server;
#   - WEB_BOT_AUTH_SIGNING_KEY setting (the example's documented key input) set to the
#     suite Ed25519 JWK, read at runtime from keys/a.private.json.
# The example has no Signature-Agent input (it calls BotAuth([key]) without signAgent),
# so none is sent: that is the example's own default.
# LOG_LEVEL is WARNING because Scrapy logs overridden settings (the key) at INFO;
# driver.py prints the request headers itself.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/cyberstormdotmu_bot-authentication" && pwd)}"
PIN=5f345e4
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
(cd "$IMPL" && for p in bot-auth scrapy-spider; do uv export -q --frozen --no-hashes --no-dev --no-emit-workspace --package "$p"; done) | grep -v '^#' | sort -u > .venv/constraints.txt
# The example has no [build-system], so pip/setuptools builds it in-tree; build from a
# copy so nothing is written into the clone.
rm -rf .venv/src-scrapy-spider && cp -R "$IMPL/examples/scrapy-spider" .venv/src-scrapy-spider
uv pip install -q --python .venv/bin/python -c .venv/constraints.txt "$IMPL" .venv/src-scrapy-spider
uv pip freeze --python .venv/bin/python | grep -iE '^(bot-auth|scrapy|scrapy-spider|http-message-signatures|http-sfv|cryptography)[=@ ]'
KEY="$HERE/../../../keys/a.private.json" \
SPIDER="$IMPL/examples/scrapy-spider/main.py" \
TARGET="${TARGET:-http://127.0.0.1:9190/cyberstorm-scrapy/resource?q=1}" \
  PYTHONDONTWRITEBYTECODE=1 .venv/bin/python "$HERE/driver.py"
