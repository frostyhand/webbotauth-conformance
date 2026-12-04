#!/usr/bin/env bash
# Client: Cloudflare web-bot-auth Rust crate ("Rust binaries" in the draft's list).
# Builds a tiny driver against the local clone at the pinned commit, signs a GET
# for the capture server with the suite's Ed25519 key, and sends it with curl.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
keys="$here/../../../keys/a.private.json"
target="http://127.0.0.1:9190/cf-rust/resource?q=1"
git -C "$here/../../../../wba-impls/cloudflare_web-bot-auth" rev-parse --short HEAD
export WBA_AUTHORITY="127.0.0.1:9190"
export WBA_AGENT="$(node -p "require('$keys').url")"
export WBA_KID="$(node -p "require('$keys').ed.kid")"
export WBA_D="$(node -p "require('$keys').ed.d")"
export WBA_NONCE="$(node -p "require('crypto').randomBytes(48).toString('base64')")"
hdrs="$(cd "$here" && cargo +stable run -q 2>/dev/null)"
args=(); while IFS= read -r line; do args+=(-H "$line"); done <<< "$hdrs"
curl -s "${args[@]}" "$target"
