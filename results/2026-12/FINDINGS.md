# Web Bot Auth interop round, December 2026

Draft tested: draft-ietf-webbotauth-httpsig-protocol, main branch as of 4 December 2026 (after -01).
Implementations: every entry in the draft's Implementations appendix (11 clients, 4 servers), plus the `web-bot-auth` TypeScript library that the Cloudflare Workers entries are built on.
Runs: 4 December 2026; Linzer rerun 7 December 2026 after its 0.8.2 release (see the Linzer row). Per-case results are in [MATRIX.md](MATRIX.md); raw JSON is next to it. How to reproduce: [interop/README.md](../../interop/README.md).

Disclosure: Storeware, one of the listed servers, is operated by me. It is included because it is listed, and I report it the same way as the others.

## Summary

- **Verifiers.** The Cloudflare research demo (live), the `web-bot-auth` TypeScript library on main, and Storeware pass every scored case. The two other listed servers are demos that do not build as published: the Caddy plugin example compiles only with older dependency pins, and the Apache module needs a header-order fix. Once built, the Caddy plugin rejects every request in the current dictionary form (already tracked as cloudflare/web-bot-auth#189) and rejects signatures that cover `@target-uri`. The Apache module verifies nothing.
- **Clients.** Two of the 11 listed clients produced a request that meets every requirement the draft places on signers: Cloudflare's Rust crate, and Linzer through its own Web Bot Auth helper. Cloudflare's signing Worker does after a one-line configuration change. Since the round, Linzer 0.8.2 (7 December) fixed the issue reported here, and all three of its signing paths now pass.
- **Four client implementations sign requests that Cloudflare's live verifier rejects.** Three of them (the Python `bot_auth` library, HUMAN's signer, and the Python script listed from Zenn) cover the whole `Signature-Agent` field instead of the member keyed to their label. The fourth (the Guzzle middleware) adds a `;type=` parameter that the current draft says verifiers must ignore. `bot_auth` is also what Cloudflare's HTTPie plugin and the scrapy and crawl4ai examples use.
- **Cloudflare's Chrome extension does not start.** Chrome refuses its service worker because of top-level `await`, so it sends no signatures.

## Verifier findings

| Implementation | Finding | Evidence | Status |
| --- | --- | --- | --- |
| Cloudflare research demo (Workers) | No scored failures. Accepts a signature labelled `sig2` that covers only the `sig1` member (S16, see W1). | `cf-demo-live.json` | n/a |
| `web-bot-auth` TS library | Main passes. The latest npm release, 0.2.0 (31 August 2026), does not ignore a `Signature-Agent` member with parameters (S08); main does, along with the rest of the protocol-01 alignment, but none of it is released. | `cf-ts-0.2.0.json`, `cf-ts-main.json` | Fixed on main, unreleased |
| Caddy plugin example | Does not compile on main: the examples dependency bump in `ce5e54f` (14 November) moved quic-go and go.step.sm/crypto past what Caddy v2.11.9 builds with. CI has no Go job. | `go build ./...` in `examples/caddy-plugin` | Fix proposed: cloudflare/web-bot-auth#221 |
| Caddy plugin example | Rejects every dictionary-form request, because httpsig-go v1.2.2 builds the wrong base for the `key` parameter. | S01 to S15 in `caddy-local.json` | Known: cloudflare/web-bot-auth#189, remitly-oss/httpsig-go#39 (open since April; interop evidence added there) |
| Caddy plugin example | Rejects signatures that cover `@target-uri` instead of `@authority` (the draft allows either), because the verify profile requires `@authority`. | S12 in `caddy-local-legacy.json` | Fix proposed: cloudflare/web-bot-auth#222 (`caddy-local-legacy-patched.json` passes 8 of 8) |
| Caddy plugin example | Indexes keys by `keyid` alone and passes the request on with its unverified `Signature-Agent` header. Allowed under "When No URL Is Available", since the plugin never attributes to the URL, but a backend that logs `Signature-Agent` would attribute to an unverified value. | `handler.go`, `httpsig.go` | Design note |
| Apache module (demo, last commit September 2025) | Does not compile against Apache 2.4 headers (`http_config.h` is included before `httpd.h`). | build log | Reported privately with the row below |
| Apache module | Passes the raw `Signature-Agent` field to libcurl as a URL, so neither the dictionary nor the String form ever resolves, and every request is rejected. | `apache-local.json`, error log | Reported privately with the row below |
| Apache module | Security-relevant behaviour in how it fetches key directories. Reported to the maintainer privately; details will be added here after they have had time to respond. | held back | Reported privately |

## Client findings

| Implementation | Finding | Evidence | Status |
| --- | --- | --- | --- |
| Python `bot_auth` (cyberstormdotmu/bot-authentication, PyPI `bot-auth` 0.3.1) | Covers the whole `Signature-Agent` field (`"signature-agent"`) instead of `"signature-agent";key="sig1"`. With the dictionary form the draft requires, Cloudflare's live verifier answers "signature must cover its own signature-agent member", and Storeware rejects it too. The pinned `http-message-signatures` 0.7.0 cannot select a dictionary member; 3.1.0 can. | `cyberstorm-bot-auth.json`; live checks | Reported: cyberstormdotmu/Bot-Authentication#9 |
| Cloudflare HTTPie plugin | Uses `bot_auth`, so the same failure. | `cf-httpie.json` | Same root cause as Bot-Authentication#9 |
| scrapy and crawl4ai examples (same repository) | Send no `Signature-Agent` at all. The crawl4ai example hardcodes the RFC 9421 test key. The signatures themselves verify with the right key. | `cyberstorm-scrapy.json`, `cyberstorm-crawl4ai.json` | Reported in Bot-Authentication#9 |
| HUMAN Verified AI Agents | Covers the whole field, as `bot_auth` does; Cloudflare's live verifier rejects it. Its library version (3.1.0) already supports `key`, so the fix is the component string. The README's example value is a bare domain, not a URL. | `human-verified-agent.json`; live check | Reported: HumanSecurity/human-verified-ai-agent#5 |
| Python script (Zenn article) | Covers the whole field; rejected live. Uses a bare host as the value and copies `keyid` from `kid`. | `zenn-python.json`; live check | Article, not a repository |
| Guzzle middleware v2.0.0 | Sends `sig1="…";type=jwks_uri` (typed members from draft-meunier-02). The current draft says members MUST NOT carry parameters and verifiers MUST ignore them; Cloudflare's live verifier answers "Signature-Agent has no supported member". Its default `directory` mode sends only the origin. | `guzzle-middleware.json`; live check | Reported: olipayne/guzzle-web-bot-auth-middleware#17 |
| Linzer 0.8.1 | The library's Web Bot Auth helper passes everything. The integration spec the draft links to sends the legacy String form. `Linzer::HTTP.get` with `agent:` signs over a `Signature-Agent` header it never sends (`lib/linzer/http.rb`). | `linzer.json`, `linzer-agent-helper.json` | Reported: nomadium/linzer#37 |
| Linzer 0.8.2 (rerun 7 December) | Fixed. `Linzer::HTTP` and the Faraday middleware now send the `Signature-Agent` header that `web_bot_auth(agent:)` adds and signs, and the integration spec now signs through that profile. All three paths (the spec's `Linzer::HTTP` client, `Linzer.sign!`, the Faraday middleware) pass every scored check. The same drivers run against 0.8.1 send no `Signature-Agent` and fail C01, C08 and C10. | `linzer-082.json`, `linzer-082-agent-helper.json`, `linzer-082-faraday.json`; 0.8.1 controls in `controls/` | Fixed in nomadium/linzer#38, released in 0.8.2 |
| Stytch Puppeteer example (last commit September 2025) | Sends the legacy String form. Signs `@authority` without the port, so it fails on any non-default port. Replaces Chrome's request headers with a literal `oldHeaders` header. | `stytch-puppeteer.json` | New |
| Cloudflare signing Worker | Ships with `SIGNATURE_AGENT` set to the bare origin, which answers HTML. The draft resolves the member value directly as a JWK Set; only the demo verifier's own fallback (try the well-known path when the path is `/`) makes it work. With the well-known URL it passes everything. | `cf-signing-worker.json`, `cf-signing-worker-wellknown.json` | Reported in cloudflare/web-bot-auth#223 (related: #220) |
| Cloudflare Chrome extension | The service worker does not start: "Top-level await is disallowed in service workers" (`src/background.ts` lines 12 to 17). Run outside Chrome, its signing logic produces a valid signature, but with the same bare-origin `Signature-Agent` as the Worker. | `cf-chrome-mv3.json`, `cf-chrome-mv3-logic.json` | Reported: cloudflare/web-bot-auth#223 |
| Cloudflare Rust crate | Passes everything. The example binary signs for a placeholder directory with the RFC 9421 test key, as documented. | `cf-rust.json` | n/a |

## Questions for the draft

- **W1. A signature covering another label's member.** The draft says the member "keyed to the signature label MUST be signed", which binds the signer. It does not say what a verifier does with a `sig2` signature that covers only `sig1`'s member. Cloudflare's demo, its library and Storeware accept it; the Caddy plugin rejects it. The JSON vectors the draft links to (`web_bot_auth_architecture_v2.json`) contain exactly this shape: label `sig2`, member `agent2`. Either the vectors or the text should change.
- **W2. Covering the whole field.** Four of the eleven clients cover `"signature-agent"` while sending a dictionary. Verifiers already reject it, so the text is consistent, but it is the most common signer error in this round. A sentence and a negative vector would help: covering the whole field does not cover a member.
- **W3. Origin-only `Signature-Agent` values.** The draft resolves the member value directly. The Cloudflare demo verifier also tries `/.well-known/http-message-signatures-directory` when the path is `/`, and two of the draft's listed clients depend on that. Either the draft describes this fallback for older agents, or the examples move to full URLs.
- **W4. Go verifiers.** Any Go verifier built on httpsig-go cannot verify the dictionary form until remitly-oss/httpsig-go#39 lands.

## Method notes

- Verifier cases are scored at accept-or-reject level, because the three outcomes (verified, invalid, unverified) are in the non-normative Deployment Guidance appendix. Where a verifier reports a different rejection class than the guidance suggests, the matrix notes it.
- The suite signs with its own RFC 9421 signer (`src/signing.mjs`) and grades clients with its own parser and verifier (`src/client-check.mjs`), both independent of the implementations tested. The checker verifies all four published Web Bot Auth vectors (`node --test test/`).
- Implementations were built from pinned commits. The only code changes made to run any of them: the Caddy plugin's `go.mod`/`go.sum` taken from `fea84bf`, the Apache module's include order, and the Stytch example's hardcoded target URL. Each is stated in the run scripts.
