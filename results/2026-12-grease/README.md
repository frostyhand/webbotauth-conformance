# Greasing cases, 20 December 2026

The G cases test the greasing text proposed in webbotauth/draft-ietf-webbotauth-httpsig-protocol PR #175 (issue #169). Every case sends a request that a verifier following that text accepts. They are reported, not scored, until the text lands. S01 is the control: the same keys and request with no grease.

Reproduce: `node interop/run-verifiers.mjs --round 2026-12-grease --only S01,G01,G02,G03,G04,G07,G05,G06 cf-ts-0.2.0 cf-ts-0.3.0 cf-demo-live storeware-live`

| Case | Cloudflare live verifier | web-bot-auth 0.3.0 | web-bot-auth 0.2.0 | Storeware |
| --- | --- | --- | --- | --- |
| S01 control, one signature | verified | verified | verified | verified |
| G01 extra unreferenced Signature-Agent member, first | verified | verified | verified | verified |
| G02 extra unreferenced Signature-Agent member, last | verified | verified | verified | verified |
| G03 second signature, unknown keyid, same alg (ed25519), first | rejected | rejected | rejected | verified |
| G04 second signature, unknown keyid, same alg (ed25519), last | rejected | rejected | rejected | verified |
| G07 second signature, unknown keyid, other alg (rsa-pss-sha512), first | verified | verified | rejected | verified |
| G05 key set with an unknown kty JWK | not run | n/a | n/a | not run |
| G06 key set with an unknown alg JWK | not run | n/a | n/a | not run |

The rejections in G03 and G04 give the reason "An explicit label is required when multiple signatures share the highest-precedence algorithm" (0.3.0 and the live verifier) or "An explicit label is required for multiple or mismatched signatures" (0.2.0). With no label from the caller, the library picks a signature by algorithm precedence and stops when two share the top algorithm, even though only one of them can verify. A verifier cannot pass a label for a grease signature, because the label is random.

G05 and G06 need a key set with grease entries at a URL the live verifiers can fetch. The scripted directory serves them (`/grease-kty/<set>.json`, `/grease-alg/<set>.json`) for local runs. The library targets leave key lookup to the adapter, so the cases would test the adapter, not the library.

Storeware is the author's own verifier.
