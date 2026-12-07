#!/usr/bin/env bash
# Drives nomadium/linzer: one signed GET to the capture server, signed the way
# spec/integration/cloudflare_example_research_spec.rb does at the pinned commit
# (v0.8.2: Linzer::HTTP client, covered component @authority, profile
# Linzer::Signature::Profile.web_bot_auth(agent:), which adds and covers
# Signature-Agent), but with the suite key and Signature-Agent URL.
# LINZER_MODE=agent-helper or faraday selects the other drivers in send.rb.
# Uses the local clone at the pinned commit via a Gemfile path: source.
# Round 2026-12 first ran at d0528ac (0.8.1); rerun at v0.8.2 (2f946a4, lib/
# identical to the published linzer-0.8.2.gem) after nomadium/linzer#38.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
IMPL="${IMPL:-$(cd "$HERE/../../../../wba-impls/nomadium_linzer" && pwd)}"
PIN="${PIN:-2f946a4}"
GOT="$(git -C "$IMPL" rev-parse --short HEAD)"
[ "$GOT" = "$PIN" ] || { echo "clone at $GOT, expected $PIN" >&2; exit 1; }
[ -z "$(git -C "$IMPL" status --porcelain)" ] || { echo "clone has local changes" >&2; exit 1; }
cd "$HERE"
cat > Gemfile <<GEM
source "https://rubygems.org"
gem "linzer", path: "$IMPL"
gem "jwt-eddsa", "~> 1.0"   # linzer/jws needs it (test group in linzer's own Gemfile)
gem "faraday", ">= 2.0"     # LINZER_MODE=faraday (test group in linzer's own Gemfile)
GEM
export BUNDLE_GEMFILE="$HERE/Gemfile" BUNDLE_APP_CONFIG="$HERE/.bundle"
bundle config set --local path "$HERE/vendor/bundle" >/dev/null
# Host workaround (not an implementation change): Homebrew Ruby 4.0's config.h sets
# HAVE_STDCKDINT_H, but Apple clang 16 has no <stdckdint.h>, so every native gem
# (cgi, ed25519) fails to compile. Provide the C23 header via compiler builtins.
if ! echo '#include <stdckdint.h>' | cc -E -x c - >/dev/null 2>&1; then
  mkdir -p "$HERE/vendor/cshim"
  printf '%s\n' '#pragma once' \
    '#define ckd_add(r, a, b) __builtin_add_overflow((a), (b), (r))' \
    '#define ckd_sub(r, a, b) __builtin_sub_overflow((a), (b), (r))' \
    '#define ckd_mul(r, a, b) __builtin_mul_overflow((a), (b), (r))' > "$HERE/vendor/cshim/stdckdint.h"
  export CPATH="$HERE/vendor/cshim${CPATH:+:$CPATH}"
fi
bundle check >/dev/null 2>&1 || bundle install --quiet
KEY="$HERE/../../../keys/a.private.json" \
TARGET="${TARGET:-http://127.0.0.1:9190/linzer/resource?q=1}" \
  bundle exec ruby "$HERE/send.rb"
