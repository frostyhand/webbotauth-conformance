# Interop round

Tests every implementation listed in the draft's Implementations appendix that can be run or reached, against the current draft text. Results for each round are in `results/<round>/`, summarised in `results/<round>/MATRIX.md`.

## Verifiers

```bash
npm install
node bin/wbac.mjs keygen --out keys/a.private.json > a.jwks.json   # host a.jwks.json, set "url"
node bin/wbac.mjs keygen --no-rsa --out keys/b.private.json > b.jwks.json   # same host, second path
```

Add to `keys/a.private.json` a `redirect` URL that answers 301 to the key set (on GitHub gists, the `gist.github.com/<user>/<id>/raw/<file>` form does).

Local targets (Caddy plugin, Apache module) run in Docker next to a scripted key directory:

```bash
interop/setup-pki.sh                      # local test CA and a certificate for dir.wbac.test

docker compose -f interop/compose.yaml up -d --build
```

`keys/local-a.private.json` and `keys/local-b.private.json` are the same keys with URLs on `https://dir.wbac.test/` (`/a.json`, `/b.json`, `/redirect/a.json`, `/status/203/a.json`, and `/query-variant/a.json` as `queryVariant`). Then:

```bash
node interop/run-verifiers.mjs            # all targets in interop/targets.mjs
node interop/matrix.mjs
```

The scripted directory (`interop/directory/server.mjs`) logs every fetch at `https://127.0.0.1:9443/_log`, which shows what a verifier fetched, not only what it answered.

## Clients

```bash
node interop/capture.mjs &                # capture origin on http://127.0.0.1:9190/<client-id>/
interop/clients/<client-id>/run.sh        # each client sends one signed GET
node interop/check-clients.mjs            # grades the latest capture of each client
node interop/matrix.mjs
```

`src/client-check.mjs` grades a captured request against the draft's requirements on signers. It parses the fields itself (`src/sf.mjs`), rebuilds the RFC 9421 signature base, resolves the `Signature-Agent` member as a verifier would, and verifies with `node:crypto`. `node --test test/` checks it against the published vectors.

## Ground rules

- Implementations are built from pinned commits. Any change needed to run one at all is the smallest possible, stated in its Dockerfile or `run.sh`, and in the report.
- Cases cite the draft section they test. SHOULDs, MAYs and open readings are reported as "info" and not scored.
- Outcomes are scored at accept-or-reject level, because the draft's three outcomes (verified, invalid, unverified) are in its non-normative Deployment Guidance appendix.
- Defects with security impact go to maintainers privately first.
