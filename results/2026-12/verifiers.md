### Cloudflare demo verifier (Workers, live) (run 2026-12-04)

Scored: 14 pass, 0 fail. Also 5 reported only, 3 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S03 Expired signature (expires one minute ago) | invalid | rejected (status only), HTTP 200 | pass | reason: invalid: Signature has expired |
| S04 Signature value altered after signing | invalid | rejected (status only), HTTP 200 | pass | reason: invalid: Signature verification failed |
| S05 Covered Signature-Agent value changed after signing | invalid | rejected (status only), HTTP 200 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. reason: invalid: Signature verification failed |
| S06 Signature-Agent present but not covered by the signature | unverified | rejected (status only), HTTP 200 | pass | reason: invalid: Verifier resolution failed: signature must cover its own signature-agent member |
| S07 keyid not provided by the resolved directory | unverified | rejected (status only), HTTP 200 | pass | reason: invalid: Verifier resolution failed: unknown key not-in-this-directory |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | rejected (status only), HTTP 200 | pass | reason: invalid: Verifier resolution failed: Signature-Agent has no supported member sig1 |
| S09 Signature-Agent URL uses http, not https | unverified | rejected (status only), HTTP 200 | pass | reason: invalid: Verifier resolution failed: failed to parse Signature-Agent header: Signature-Agent must use https; Parse error |
| S10 Lifetime longer than 24 hours (48 h) | verified | verified, HTTP 200 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | verified, HTTP 200 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | verified, HTTP 200 | pass |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | rejected (status only), HTTP 200 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. reason: invalid: Verifier resolution failed: signature must cover bare @authority or bare @target-uri |
| S14 tag parameter missing | invalid | rejected (status only), HTTP 200 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. reason: invalid: Required parameter tag is absent |
| S15 Signature also covers @method and @path | verified | verified, HTTP 200 | pass |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | verified, HTTP 200 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified | verified, HTTP 200 | n/a | verifier does not report identity |
| D02 Two key sets on one shared host get two identities | verified | verified, HTTP 200 | n/a | verifier does not report identity |
| D03 Key learned from directory A, request asserts directory B | unverified | rejected (status only), HTTP 200 | pass | Runs after S01, so a verifier that caches keys by keyid alone has already seen this key. reason: invalid: Verifier resolution failed: unknown key xQN8cnZSFb84rdb1jjoCoGNV63gMlPCm_Z_nFLNhUf8 |
| D04 Signature-Agent URL with an added query string | verified | verified, HTTP 200 | pass | outcome only; verifier does not report identity |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified | rejected (status only), HTTP 200 | pass | reason: invalid: Verifier resolution failed: discovery returned HTTP 301 |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | keys file has no "non200" URL |

### web-bot-auth TS library, main (run 2026-12-04)

Scored: 11 pass, 0 fail. Also 5 reported only, 6 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S03 Expired signature (expires one minute ago) | invalid | invalid, HTTP 401 | pass | reason: Signature has expired |
| S04 Signature value altered after signing | invalid | invalid, HTTP 401 | pass | reason: Signature verification failed |
| S05 Covered Signature-Agent value changed after signing | invalid | invalid, HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. reason: Signature verification failed |
| S06 Signature-Agent present but not covered by the signature | unverified | invalid, HTTP 401 | pass | reason: Verifier resolution failed |
| S07 keyid not provided by the resolved directory | unverified | unverified, HTTP 401 | pass | reason: Verifier resolution failed |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | invalid, HTTP 401 | pass | reported invalid; guidance suggests unverified reason: Verifier resolution failed |
| S09 Signature-Agent URL uses http, not https | unverified | invalid, HTTP 401 | pass | reported invalid; guidance suggests unverified reason: Verifier resolution failed |
| S10 Lifetime longer than 24 hours (48 h) | verified | verified, HTTP 200 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | verified, HTTP 200 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | verified, HTTP 200 | pass |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | invalid, HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. reason: Verifier resolution failed |
| S14 tag parameter missing | invalid | invalid, HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. reason: Required parameter tag is absent |
| S15 Signature also covers @method and @path | verified | verified, HTTP 200 | pass |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | verified, HTTP 200 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified |  | n/a | adapter supplies its own key lookup |
| D02 Two key sets on one shared host get two identities | verified |  | n/a | adapter supplies its own key lookup |
| D03 Key learned from directory A, request asserts directory B | unverified |  | n/a | adapter supplies its own key lookup |
| D04 Signature-Agent URL with an added query string | verified |  | n/a | adapter supplies its own key lookup |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified |  | n/a | adapter supplies its own key lookup |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | adapter supplies its own key lookup |

### web-bot-auth TS library, npm 0.2.0 (run 2026-12-04)

Scored: 10 pass, 1 fail. Also 5 reported only, 6 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S03 Expired signature (expires one minute ago) | invalid | invalid, HTTP 401 | pass | reason: Signature has expired |
| S04 Signature value altered after signing | invalid | invalid, HTTP 401 | pass | reason: Signature verification failed |
| S05 Covered Signature-Agent value changed after signing | invalid | invalid, HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. reason: Signature verification failed |
| S06 Signature-Agent present but not covered by the signature | unverified | invalid, HTTP 401 | pass | reason: Verifier resolution failed |
| S07 keyid not provided by the resolved directory | unverified | unverified, HTTP 401 | pass | reason: Verifier resolution failed |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | verified, HTTP 200 | fail |  |
| S09 Signature-Agent URL uses http, not https | unverified | unverified, HTTP 401 | pass | reason: Verifier resolution failed |
| S10 Lifetime longer than 24 hours (48 h) | verified | verified, HTTP 200 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | verified, HTTP 200 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | verified, HTTP 200 | pass |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | invalid, HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. reason: Verifier resolution failed |
| S14 tag parameter missing | invalid | invalid, HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. reason: Required parameter tag is absent |
| S15 Signature also covers @method and @path | verified | verified, HTTP 200 | pass |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | verified, HTTP 200 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified |  | n/a | adapter supplies its own key lookup |
| D02 Two key sets on one shared host get two identities | verified |  | n/a | adapter supplies its own key lookup |
| D03 Key learned from directory A, request asserts directory B | unverified |  | n/a | adapter supplies its own key lookup |
| D04 Signature-Agent URL with an added query string | verified |  | n/a | adapter supplies its own key lookup |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified |  | n/a | adapter supplies its own key lookup |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | adapter supplies its own key lookup |

### Cloudflare Caddy plugin example, main 6762be2 code (local) (run 2026-12-04)

Scored: 6 pass, 3 fail. Also 5 reported only, 8 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | rejected (status only), HTTP 401 | fail |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| S03 Expired signature (expires one minute ago) | invalid | rejected (status only), HTTP 401 | pass |  |
| S04 Signature value altered after signing | invalid | rejected (status only), HTTP 401 | pass |  |
| S05 Covered Signature-Agent value changed after signing | invalid | rejected (status only), HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. |
| S06 Signature-Agent present but not covered by the signature | unverified | rejected (status only), HTTP 401 | pass |  |
| S07 keyid not provided by the resolved directory | unverified | rejected (status only), HTTP 401 | pass |  |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | rejected (status only), HTTP 401 | pass |  |
| S09 Signature-Agent URL uses http, not https | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| S10 Lifetime longer than 24 hours (48 h) | verified | rejected (status only), HTTP 401 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | verified, HTTP 200 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | rejected (status only), HTTP 401 | fail |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | rejected (status only), HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. |
| S14 tag parameter missing | invalid | rejected (status only), HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. |
| S15 Signature also covers @method and @path | verified | rejected (status only), HTTP 401 | fail |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | rejected (status only), HTTP 401 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D02 Two key sets on one shared host get two identities | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D03 Key learned from directory A, request asserts directory B | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D04 Signature-Agent URL with an added query string | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |

### Caddy plugin example (legacy-form mode) (run 2026-12-04)

Scored: 7 pass, 1 fail. Also 3 reported only, 11 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| S03 Expired signature (expires one minute ago) | invalid | rejected (status only), HTTP 401 | pass |  |
| S04 Signature value altered after signing | invalid | rejected (status only), HTTP 401 | pass |  |
| S05 Covered Signature-Agent value changed after signing | invalid | rejected (status only), HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. |
| S06 Signature-Agent present but not covered by the signature | unverified | rejected (status only), HTTP 401 | pass |  |
| S07 keyid not provided by the resolved directory | unverified | rejected (status only), HTTP 401 | pass |  |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified |  | n/a | tests the dictionary form; skipped in legacy-form mode |
| S09 Signature-Agent URL uses http, not https | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| S10 Lifetime longer than 24 hours (48 h) | verified | verified, HTTP 200 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified |  | n/a | tests the dictionary form; skipped in legacy-form mode |
| S12 Signature covers @target-uri instead of @authority | verified | rejected (status only), HTTP 401 | fail |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | rejected (status only), HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. |
| S14 tag parameter missing | invalid | rejected (status only), HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. |
| S15 Signature also covers @method and @path | verified | verified, HTTP 200 | pass |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified |  | n/a | tests the dictionary form; skipped in legacy-form mode |
| D01 Identity is the resolved key-set URL, not its origin | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D02 Two key sets on one shared host get two identities | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D03 Key learned from directory A, request asserts directory B | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D04 Signature-Agent URL with an added query string | verified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | S02: Ed25519 only, as its README states. Others: Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft's "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply. |

### Apache module (demo) (run 2026-12-04)

Scored: 10 pass, 7 fail. Also 5 reported only, 0 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | rejected (status only), HTTP 401 | fail |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified | rejected (status only), HTTP 401 | fail |  |
| S03 Expired signature (expires one minute ago) | invalid | rejected (status only), HTTP 401 | pass |  |
| S04 Signature value altered after signing | invalid | rejected (status only), HTTP 401 | pass |  |
| S05 Covered Signature-Agent value changed after signing | invalid | rejected (status only), HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. |
| S06 Signature-Agent present but not covered by the signature | unverified | rejected (status only), HTTP 401 | pass |  |
| S07 keyid not provided by the resolved directory | unverified | rejected (status only), HTTP 401 | pass |  |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | rejected (status only), HTTP 401 | pass |  |
| S09 Signature-Agent URL uses http, not https | unverified | rejected (status only), HTTP 401 | pass |  |
| S10 Lifetime longer than 24 hours (48 h) | verified | rejected (status only), HTTP 401 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | rejected (status only), HTTP 401 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | rejected (status only), HTTP 401 | fail |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | rejected (status only), HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. |
| S14 tag parameter missing | invalid | rejected (status only), HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. |
| S15 Signature also covers @method and @path | verified | rejected (status only), HTTP 401 | fail |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | rejected (status only), HTTP 401 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified | rejected (status only), HTTP 401 | fail |  |
| D02 Two key sets on one shared host get two identities | verified | rejected (status only), HTTP 401 | fail |  |
| D03 Key learned from directory A, request asserts directory B | unverified | rejected (status only), HTTP 401 | pass | Runs after S01, so a verifier that caches keys by keyid alone has already seen this key. |
| D04 Signature-Agent URL with an added query string | verified | rejected (status only), HTTP 401 | fail |  |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified | rejected (status only), HTTP 401 | pass |  |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified | rejected (status only), HTTP 401 | pass |  |

### Storeware (production; author's own) (run 2026-12-04)

Scored: 16 pass, 0 fail. Also 5 reported only, 1 not applicable, 0 errors.

| Case | Expected | Observed | Result | Notes |
| --- | --- | --- | --- | --- |
| S01 Ed25519 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S02 rsa-pss-sha512 signature, fresh, Signature-Agent covered | verified | verified, HTTP 200 | pass |  |
| S03 Expired signature (expires one minute ago) | invalid | rejected (status only), HTTP 401 | pass |  |
| S04 Signature value altered after signing | invalid | rejected (status only), HTTP 401 | pass |  |
| S05 Covered Signature-Agent value changed after signing | invalid | rejected (status only), HTTP 401 | pass | A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection. |
| S06 Signature-Agent present but not covered by the signature | unverified | rejected (status only), HTTP 401 | pass |  |
| S07 keyid not provided by the resolved directory | unverified | rejected (status only), HTTP 401 | pass |  |
| S08 Signature-Agent member carries a parameter (MUST be ignored) | unverified | rejected (status only), HTTP 401 | pass |  |
| S09 Signature-Agent URL uses http, not https | unverified | rejected (status only), HTTP 401 | pass |  |
| S10 Lifetime longer than 24 hours (48 h) | verified | rejected (status only), HTTP 401 | info | The draft only RECOMMENDS at most 24 hours. Shows the verifier's own lifetime policy. |
| S11 Legacy Signature-Agent (bare sf-string), covered as "signature-agent" | verified | verified, HTTP 200 | info | Optional. Shows whether the verifier still accepts the form older agents send. |
| S12 Signature covers @target-uri instead of @authority | verified | verified, HTTP 200 | pass |  |
| S13 Signature covers neither @authority nor @target-uri | invalid | rejected (status only), HTTP 401 | info | The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin. |
| S14 tag parameter missing | invalid | rejected (status only), HTTP 401 | info | Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential. |
| S15 Signature also covers @method and @path | verified | verified, HTTP 200 | pass |  |
| S16 Signature labelled sig2 covers only the sig1 member (no sig2 member sent) | unverified | verified, HTTP 200 | info | The MUST binds the signer. Shows whether a verifier attributes a signature to another label's member. |
| D01 Identity is the resolved key-set URL, not its origin | verified | verified, HTTP 200 | pass |  |
| D02 Two key sets on one shared host get two identities | verified | verified, HTTP 200 | pass |  |
| D03 Key learned from directory A, request asserts directory B | unverified | rejected (status only), HTTP 401 | pass | Runs after S01, so a verifier that caches keys by keyid alone has already seen this key. |
| D04 Signature-Agent URL with an added query string | verified | verified, HTTP 200 | pass |  |
| D05 Signature-Agent URL answers with a redirect to the real key set | unverified | rejected (status only), HTTP 401 | pass |  |
| D06 Key set served with a non-200 status (valid JWKS body) | unverified |  | n/a | keys file has no "non200" URL |
