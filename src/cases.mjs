// Verifier conformance cases. Each signs a fresh request at run time, because
// almost every verifier enforces signature lifetimes, so fixed vectors expire.
//
// expected: verified | invalid | unverified (draft, "Verifier Outcomes").
// scoring:  "scored" cases follow a MUST or a mechanical failure in the draft or
//           RFC 9421; "interpretation" cases are reported but not scored.
// needs:    "identity" if the verifier must report which identifier it resolved;
//           "directory" if the case tests the verifier's own key-directory handling.
// needsUrl: a key-set variant the keys file must provide (redirect, non200, queryVariant).
//
// Section references are anchors in draft-ietf-webbotauth-httpsig-protocol
// (main branch, 4 December 2026), so they survive renumbering.

const DRAFT = 'draft-ietf-webbotauth-httpsig-protocol';
const stripQuery = (u) => u.split('?')[0];

export const CASES = [
  {
    id: 'S01', name: 'Ed25519 signature, fresh, Signature-Agent covered',
    expected: 'verified', scoring: 'scored', ref: `${DRAFT}#generating-http-message-signature`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url }),
  },
  {
    id: 'S02', name: 'rsa-pss-sha512 signature, fresh, Signature-Agent covered',
    expected: 'verified', scoring: 'scored', ref: `${DRAFT}#generating-http-message-signature`,
    requiresRsa: true,
    build: (k) => ({ key: k.A.rsa, agent: k.A.url }),
  },
  {
    id: 'S03', name: 'Expired signature (expires one minute ago)',
    expected: 'invalid', scoring: 'scored', ref: `${DRAFT}#verifier-outcomes; RFC 9421 Section 3.2.1`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, created: -600, expires: -60 }),
  },
  {
    id: 'S04', name: 'Signature value altered after signing',
    expected: 'invalid', scoring: 'scored', ref: 'RFC 9421 Section 3.2',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, mutate: 'flip-signature' }),
  },
  {
    id: 'S05', name: 'Covered Signature-Agent value changed after signing',
    expected: 'invalid', scoring: 'scored', ref: `${DRAFT}#signature-agent; RFC 9421 Section 3.2`,
    note: 'A verifier may also report unverified here, if it resolves the changed URL first and finds no key; both are a rejection.',
    accept: ['invalid', 'unverified'],
    build: (k) => ({ key: k.A.ed, agent: k.A.url, sendAgent: k.A.url + (k.A.url.includes('?') ? '&' : '?') + 'wbac-changed=1' }),
  },
  {
    id: 'S06', name: 'Signature-Agent present but not covered by the signature',
    expected: 'unverified', scoring: 'scored', ref: `${DRAFT}#multiple-signatures ("A verifier MUST NOT attribute a signature to a member that signature does not cover")`,
    accept: ['invalid', 'unverified'],
    build: (k) => ({ key: k.A.ed, agent: k.A.url, coverAgent: false }),
  },
  {
    id: 'S07', name: 'keyid not provided by the resolved directory',
    expected: 'unverified', scoring: 'scored', ref: `${DRAFT}#verifier-outcomes`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, keyid: 'not-in-this-directory' }),
  },
  {
    id: 'S08', dictionaryOnly: true, name: 'Signature-Agent member carries a parameter (MUST be ignored)',
    expected: 'unverified', scoring: 'scored', ref: `${DRAFT}#signature-agent ("A verifier MUST ignore a member that carries parameters")`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, agentParams: ';x=1' }),
  },
  {
    id: 'S09', name: 'Signature-Agent URL uses http, not https',
    expected: 'unverified', scoring: 'scored', ref: `${DRAFT}#signature-agent (scheme MUST be https); #configuration (directory MUST be served over HTTPS)`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url.replace(/^https:/, 'http:') }),
  },
  {
    id: 'S10', name: 'Lifetime longer than 24 hours (48 h)',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT}#generating-http-message-signature`,
    note: 'The draft only RECOMMENDS at most 24 hours. Shows the verifier\'s own lifetime policy.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, expires: 48 * 3600 }),
  },
  {
    id: 'S11', dictionaryOnly: true, name: 'Legacy Signature-Agent (bare sf-string), covered as "signature-agent"',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT}#signature-agent ("A verifier MAY accept that form")`,
    note: 'Optional. Shows whether the verifier still accepts the form older agents send.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, legacy: true }),
  },
  {
    id: 'S12', name: 'Signature covers @target-uri instead of @authority',
    expected: 'verified', scoring: 'scored', ref: `${DRAFT}#generating-http-message-signature ("at least one of @authority, @target-uri")`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, target: '@target-uri' }),
  },
  {
    id: 'S13', name: 'Signature covers neither @authority nor @target-uri',
    expected: 'invalid', scoring: 'interpretation', ref: `${DRAFT}#generating-http-message-signature`,
    note: 'The MUST binds the agent. A verifier that accepts this signature accepts one that is valid for any origin.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, target: 'none' }),
  },
  {
    id: 'S14', name: 'tag parameter missing',
    expected: 'invalid', scoring: 'interpretation', ref: `${DRAFT}#validating-message-signature ("MAY discard signatures for which the tag is not set")`,
    accept: ['invalid', 'unverified'],
    note: 'Discarding is optional. A Web Bot Auth verifier that accepts an untagged signature treats any RFC 9421 signature as a bot credential.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, tag: '' }),
  },
  {
    id: 'S15', name: 'Signature also covers @method and @path',
    expected: 'verified', scoring: 'scored', ref: `${DRAFT}#generating-http-message-signature (agents SHOULD narrow scope)`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, extra: ['@method', '@path'] }),
  },
  {
    id: 'S16', dictionaryOnly: true, name: 'Signature labelled sig2 covers only the sig1 member (no sig2 member sent)',
    expected: 'unverified', scoring: 'interpretation', ref: `${DRAFT}#multiple-signatures ("Each signer MUST provide a Signature-Agent member for its label")`,
    accept: ['invalid', 'unverified'],
    note: 'The MUST binds the signer. Shows whether a verifier attributes a signature to another label\'s member.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, label: 'sig2', agentKey: 'sig1' }),
  },
  {
    id: 'D01', name: 'Identity is the resolved key-set URL, not its origin',
    expected: 'verified', scoring: 'scored', needs: ['identity', 'directory'], ref: `${DRAFT}#url-is-identifier`,
    expectIdentity: (k) => k.A.url,
    build: (k) => ({ key: k.A.ed, agent: k.A.url }),
  },
  {
    id: 'D02', needsSecondKeySet: true, name: 'Two key sets on one shared host get two identities',
    expected: 'verified', scoring: 'scored', needs: ['identity', 'directory'], ref: `${DRAFT}#url-is-identifier`,
    expectIdentity: (k) => k.B.url,
    build: (k) => ({ key: k.B.ed, agent: k.B.url }),
  },
  {
    id: 'D03', needsSecondKeySet: true, name: 'Key learned from directory A, request asserts directory B',
    expected: 'unverified', scoring: 'scored', needs: ['directory'], ref: `${DRAFT}#validating-message-signature ("Key lookup MUST be keyed on the (URL, key) pair")`,
    note: 'Runs after S01, so a verifier that caches keys by keyid alone has already seen this key.',
    build: (k) => ({ key: k.A.ed, agent: k.B.url }),
  },
  {
    id: 'D04', name: 'Signature-Agent URL with an added query string',
    expected: 'verified', scoring: 'scored', needs: ['directory'], ref: `${DRAFT}#key-distribution-and-discovery ("The URL the verifier resolved is the identifier, with any query discarded")`,
    expectIdentity: (k) => stripQuery(k.A.url),
    build: (k) => ({ key: k.A.ed, agent: k.A.url + (k.A.url.includes('?') ? '&' : '?') + 'wbac=1' }),
  },
  {
    id: 'D05', name: 'Signature-Agent URL answers with a redirect to the real key set',
    expected: 'unverified', scoring: 'scored', needs: ['directory'], needsUrl: 'redirect',
    ref: `${DRAFT}#key-distribution-and-discovery ("MUST NOT automatically follow HTTP redirects")`,
    build: (k) => ({ key: k.A.ed, agent: k.A.redirect }),
  },
  {
    id: 'D06', name: 'Key set served with a non-200 status (valid JWKS body)',
    expected: 'unverified', scoring: 'scored', needs: ['directory'], needsUrl: 'non200',
    ref: `${DRAFT}#key-distribution-and-discovery ("MUST treat all other HTTP status codes as discovery failures")`,
    build: (k) => ({ key: k.A.ed, agent: k.A.non200 }),
  },
  {
    id: 'D07', name: 'Query dropped from the key set request, not only from the identifier',
    expected: 'verified', scoring: 'scored', needs: ['directory'], needsUrl: 'queryVariant',
    ref: `${DRAFT}#key-distribution-and-discovery ("The verifier fetches the identifier itself, so the query is dropped from both the identifier and the request")`,
    note: 'Main branch text since 22 December 2026 (issue #154, PR #170). Draft -01 said to fetch the value as sent, so a verifier built to -01 fails here. The key set is empty when fetched with a query.',
    expectIdentity: (k) => k.A.queryVariant,
    build: (k) => ({ key: k.A.ed, agent: k.A.queryVariant + '?wbac=1' }),
  },
  // Greasing (webbotauth/draft-ietf-webbotauth-httpsig-protocol PR #175, issue
  // #169). The main-branch text has no MUST for these yet, so they are reported,
  // not scored, until the greasing text lands.
  {
    id: 'G01', dictionaryOnly: true, name: 'Grease: unreferenced Signature-Agent member, placed first',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT} PR #175 ("MUST ignore any member that is not referenced by a signature")`,
    note: 'The extra member points at an unresolvable .invalid host. A verifier that takes the first member, or resolves every member, fails here.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, greaseMember: 'first' }),
  },
  {
    id: 'G02', dictionaryOnly: true, name: 'Grease: unreferenced Signature-Agent member, placed last',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT} PR #175 ("MUST ignore any member that is not referenced by a signature")`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, greaseMember: 'last' }),
  },
  {
    id: 'G03', dictionaryOnly: true, name: 'Grease: second signature with unknown keyid, placed first',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT}#multiple-signatures; PR #175 Greasing`,
    note: 'The grease signature has its own label and member, an unknown keyid and random bytes. A verifier that checks only the first signature, or rejects the request if any signature fails, fails here.',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, greaseSignature: 'first' }),
  },
  {
    id: 'G04', dictionaryOnly: true, name: 'Grease: second signature with unknown keyid, placed last',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT}#multiple-signatures; PR #175 Greasing`,
    build: (k) => ({ key: k.A.ed, agent: k.A.url, greaseSignature: 'last' }),
  },
  {
    id: 'G07', dictionaryOnly: true, name: 'Grease: second signature with unknown keyid and a different registered alg (rsa-pss-sha512), placed first',
    expected: 'verified', scoring: 'interpretation', ref: `${DRAFT}#multiple-signatures; PR #175 Greasing`,
    note: 'As G03, but the grease signature does not share the real signature\'s algorithm. Separates "rejects any second signature" from "cannot choose between two signatures with one algorithm".',
    build: (k) => ({ key: k.A.ed, agent: k.A.url, greaseSignature: 'first', greaseAlg: 'rsa-pss-sha512' }),
  },
  {
    id: 'G05', name: 'Grease: key set lists a JWK with unknown kty before the real key',
    expected: 'verified', scoring: 'interpretation', needs: ['directory'], needsUrl: 'greaseKty',
    ref: `${DRAFT} PR #175 Greasing; RFC 7517 Section 5 (ignore JWKs with a kty not understood)`,
    build: (k) => ({ key: k.A.ed, agent: k.A.greaseKty }),
  },
  {
    id: 'G06', name: 'Grease: key set lists an Ed25519 JWK with unknown alg before the real key',
    expected: 'verified', scoring: 'interpretation', needs: ['directory'], needsUrl: 'greaseAlg',
    ref: `${DRAFT} PR #175 Greasing`,
    build: (k) => ({ key: k.A.ed, agent: k.A.greaseAlg }),
  },
];
