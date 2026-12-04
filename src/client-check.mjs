// Grades one captured signed request against the draft's requirements on
// signers (agents). Independent of every implementation under test: it parses
// the fields with src/sf.mjs, rebuilds the RFC 9421 signature base itself,
// resolves the Signature-Agent member the way the draft says a verifier does,
// and verifies with node:crypto.
//
// A capture is { method, url, headers: [[name, value], ...] } where url is the
// full target URI the client requested.
import { createPublicKey, verify as cryptoVerify, createHash, constants } from 'node:crypto';
import { parseDictionary, parseItem, serializeItem, serializeInnerList, serializeParams, serializeBare } from './sf.mjs';

const DRAFT = 'draft-ietf-webbotauth-httpsig-protocol';
const MAX_LIFETIME = 24 * 3600;
// Ed25519 test key from RFC 9421 Appendix B.1.4 (its JWK thumbprint) and the
// RSA-PSS test key from B.1.2, both widely copied into examples.
const KNOWN_TEST_KEYS = new Set([
  'poqkLGiymh_W0uP6PZFw-dvez3QJT5SolqXBCW38r0U',
  'oD0HwocPBSfpNy5W3bpJeyFGY_IQ_YpqxSjQ3Yd-CLA',
]);

export const CLIENT_CASES = [
  ['C01', 'Signature, Signature-Input and Signature-Agent are all sent', `${DRAFT}#sending-request`, 'scored'],
  ['C02', 'Signature-Agent is a Dictionary (not the legacy String)', `${DRAFT}#signature-agent ("Signers MUST send the dictionary form")`, 'scored'],
  ['C03', 'Each Signature-Agent member is a String holding an absolute https URI, without parameters', `${DRAFT}#signature-agent`, 'scored'],
  ['C04', 'The Signature-Agent member keyed to the signature label is covered', `${DRAFT}#signature-agent ("MUST be signed as a component")`, 'scored'],
  ['C05', 'Covers @authority or @target-uri', `${DRAFT}#generating-http-message-signature`, 'scored'],
  ['C06', 'created and expires are present', `${DRAFT}#generating-http-message-signature`, 'scored'],
  ['C07', 'tag is "web-bot-auth"', `${DRAFT}#generating-http-message-signature`, 'scored'],
  ['C08', 'The Signature-Agent URL resolves to a JWK Set with HTTP 200, no redirect', `${DRAFT}#key-distribution-and-discovery`, 'scored'],
  ['C09', 'keyid is the JWK SHA-256 thumbprint of a key that URL provides', `${DRAFT}#generating-http-message-signature`, 'scored'],
  ['C10', 'The signature verifies with that key over the rebuilt signature base', 'RFC 9421 Section 3.2', 'scored'],
  ['C11', 'Well-known directory served with the registered media type', `${DRAFT}#configuration`, 'scored'],
  ['I01', 'expires is at most 24 hours after created', `${DRAFT}#generating-http-message-signature (RECOMMENDED)`, 'info'],
  ['I02', 'Signature narrowed with @method, @path, @target-uri or @query-param', `${DRAFT}#generating-http-message-signature (SHOULD)`, 'info'],
  ['I03', 'Key is not a published test key (RFC 9421 examples)', `${DRAFT}#test-and-demonstration-keys (test keys MUST NOT be used in production)`, 'info'],
  ['I04', 'Signature is fresh when received (created not in the future, expires not past)', 'RFC 9421 Section 3.2.1', 'info'],
];

const b64u = (b) => Buffer.from(b).toString('base64url');
function thumbprint(jwk) {
  const req = jwk.kty === 'OKP' ? { crv: jwk.crv, kty: jwk.kty, x: jwk.x }
    : jwk.kty === 'RSA' ? { e: jwk.e, kty: jwk.kty, n: jwk.n }
    : jwk.kty === 'EC' ? { crv: jwk.crv, kty: jwk.kty, x: jwk.x, y: jwk.y } : null;
  return req && b64u(createHash('sha256').update(JSON.stringify(req)).digest());
}

function headerValues(headers, name) {
  return headers.filter(([k]) => k.toLowerCase() === name).map(([, v]) => v.trim());
}
const combined = (headers, name) => { const v = headerValues(headers, name); return v.length ? v.join(', ') : undefined; };

function authority(url) {
  const u = new URL(url);
  const def = (u.protocol === 'https:' && (u.port === '' || u.port === '443')) || (u.protocol === 'http:' && (u.port === '' || u.port === '80'));
  return (def ? u.hostname : `${u.hostname}:${u.port}`).toLowerCase();
}

// Value of one covered component, per RFC 9421 Section 2.
function componentValue(item, cap) {
  const name = item.value;
  const p = item.params;
  const u = new URL(cap.url);
  switch (name) {
    case '@authority': return authority(cap.url);
    case '@target-uri': return u.href;
    case '@method': return cap.method.toUpperCase();
    case '@path': return u.pathname || '/';
    case '@query': return u.search || '?';
    case '@scheme': return u.protocol.slice(0, -1);
    case '@request-target': return (u.pathname || '/') + u.search;
    case '@query-param': {
      const want = p.get('name');
      const vals = [...u.searchParams].filter(([k]) => k === want).map(([, v]) => encodeURIComponent(v));
      if (vals.length !== 1) throw new Error(`@query-param ${want} not single-valued`);
      return vals[0];
    }
  }
  if (name.startsWith('@')) throw new Error(`unsupported derived component ${name}`);
  const raw = combined(cap.headers, name);
  if (raw === undefined) throw new Error(`covered field ${name} not present`);
  if (p.has('key')) {
    const member = parseDictionary(raw).get(p.get('key'));
    if (!member) throw new Error(`no member ${p.get('key')} in ${name}`);
    return member.inner ? serializeInnerList(member) : serializeItem(member);
  }
  if (p.has('sf')) return serializeItem(parseItem(raw));
  return raw;
}

async function fetchDirectory(url, fetchImpl) {
  const res = await fetchImpl(url, { redirect: 'manual', headers: { accept: 'application/http-message-signatures-directory+json, application/json' }, signal: AbortSignal.timeout(8000) });
  const body = await res.text();
  let jwks;
  try { jwks = JSON.parse(body); } catch {}
  return { status: res.status, contentType: res.headers.get('content-type') ?? '', jwks, location: res.headers.get('location') };
}

function verifyWith(jwk, alg, data, sig) {
  const key = createPublicKey({ key: jwk, format: 'jwk' });
  const a = alg ?? (jwk.kty === 'OKP' ? 'ed25519' : jwk.kty === 'RSA' ? 'rsa-pss-sha512' : jwk.kty === 'EC' ? 'ecdsa-p256-sha256' : undefined);
  if (a === 'ed25519') return cryptoVerify(null, data, key, sig);
  if (a === 'rsa-pss-sha512') return cryptoVerify('sha512', data, { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 64 }, sig);
  if (a === 'rsa-v1_5-sha256') return cryptoVerify('sha256', data, key, sig);
  if (a === 'ecdsa-p256-sha256') return cryptoVerify('sha256', data, { key, dsaEncoding: 'ieee-p1363' }, sig);
  throw new Error(`unsupported alg ${a}`);
}

// Returns { results: [{id, name, ref, scoring, result, detail}], signatures: n }.
// fallbackJwk: key to verify with when no Signature-Agent can be resolved (vector checks only).
export async function checkCapture(cap, { fetchImpl = fetch, now = Date.now() / 1000, fallbackJwk } = {}) {
  const res = new Map();
  const set = (id, result, detail) => { if (!res.has(id) || res.get(id).result === 'pass') res.set(id, { result, detail }); };

  const sigField = combined(cap.headers, 'signature');
  const inputField = combined(cap.headers, 'signature-input');
  const agentField = combined(cap.headers, 'signature-agent');
  set('C01', sigField && inputField && agentField ? 'pass' : 'fail',
    [!sigField && 'no Signature', !inputField && 'no Signature-Input', !agentField && 'no Signature-Agent'].filter(Boolean).join(', '));

  let agentDict, agentLegacy;
  if (agentField) {
    try { agentDict = parseDictionary(agentField); } catch {}
    if (!agentDict) { try { agentLegacy = parseItem(agentField); } catch {} }
    if (agentDict) set('C02', 'pass');
    else set('C02', 'fail', agentLegacy ? 'legacy String form' : `unparseable: ${agentField.slice(0, 80)}`);
    const members = agentDict ? [...agentDict.values()] : agentLegacy ? [agentLegacy] : [];
    const bad = members.filter((m) => typeof m.value !== 'string' || !/^https:\/\/[^/]/.test(m.value) || m.params.size > 0);
    set('C03', members.length && !bad.length ? 'pass' : 'fail', bad.length ? `bad member: ${bad.map((m) => serializeItem(m)).join(', ').slice(0, 120)}` : members.length ? '' : 'no members');
  }

  let inputs, sigs;
  try { inputs = parseDictionary(inputField ?? ''); sigs = parseDictionary(sigField ?? ''); } catch (e) { set('C10', 'fail', `cannot parse signature fields: ${e.message}`); }
  const wba = inputs ? [...inputs].filter(([, v]) => v.inner) : [];
  if (!wba.length) for (const id of ['C04', 'C05', 'C06', 'C07', 'C08', 'C09', 'C10']) set(id, 'fail', 'no signature found');

  for (const [label, il] of wba) {
    const p = il.params;
    const covered = il.inner;
    const names = covered.map((c) => c.value);
    // C04: the member keyed to its label, or (legacy) the whole field.
    const coversOwn = covered.some((c) => c.value === 'signature-agent' && c.params.get('key') === label);
    const coversLegacy = agentLegacy && covered.some((c) => c.value === 'signature-agent' && c.params.size === 0);
    set('C04', coversOwn ? 'pass' : 'fail', coversOwn ? '' : coversLegacy ? 'covers the legacy String, not a member' : `covers: ${covered.map(serializeItem).join(' ')}`);
    set('C05', names.includes('@authority') || names.includes('@target-uri') ? 'pass' : 'fail', `covers: ${names.join(' ')}`);
    set('C06', typeof p.get('created') === 'number' && typeof p.get('expires') === 'number' ? 'pass' : 'fail',
      `created=${p.get('created') ?? 'absent'} expires=${p.get('expires') ?? 'absent'}`);
    set('C07', p.get('tag') === 'web-bot-auth' ? 'pass' : 'fail', `tag=${p.has('tag') ? serializeBare(p.get('tag')) : 'absent'}`);
    if (typeof p.get('created') === 'number' && typeof p.get('expires') === 'number') {
      const life = p.get('expires') - p.get('created');
      set('I01', life <= MAX_LIFETIME ? 'pass' : 'fail', `lifetime ${life} s`);
      set('I04', p.get('created') <= now + 60 && p.get('expires') > now - 5 ? 'pass' : 'fail', `created ${Math.round(p.get('created') - now)} s, expires ${Math.round(p.get('expires') - now)} s from receipt`);
    }
    set('I02', names.some((n) => ['@method', '@path', '@target-uri', '@query-param', '@query'].includes(n)) ? 'pass' : 'fail', `covers: ${names.join(' ')}`);

    // Resolve the member this signature covers (falling back to its label, then the legacy value).
    const memberKey = covered.find((c) => c.value === 'signature-agent' && c.params.has('key'))?.params.get('key') ?? label;
    const agentUrl = agentDict?.get(memberKey)?.value ?? agentLegacy?.value;
    const keyid = p.get('keyid');
    let jwk;
    if (typeof agentUrl !== 'string') set('C08', 'fail', 'no Signature-Agent URL to resolve');
    else {
      try {
        const d = await fetchDirectory(agentUrl, fetchImpl);
        const ok = d.status === 200 && Array.isArray(d.jwks?.keys);
        set('C08', ok ? 'pass' : 'fail', `${agentUrl} -> HTTP ${d.status}${d.location ? ` (Location: ${d.location})` : ''}${ok ? '' : d.jwks ? ', not a JWK Set' : ', not JSON'}`);
        if (new URL(agentUrl).pathname === '/.well-known/http-message-signatures-directory') {
          const mt = d.contentType.split(';')[0].trim().toLowerCase();
          set('C11', mt === 'application/http-message-signatures-directory+json' ? 'pass' : 'fail', `Content-Type: ${d.contentType || 'absent'}`);
        }
        if (ok) {
          jwk = d.jwks.keys.find((k) => thumbprint(k) === keyid);
          const byKid = d.jwks.keys.find((k) => k.kid === keyid);
          set('C09', jwk ? 'pass' : 'fail', jwk ? '' : byKid ? `keyid matches a kid, but that key's thumbprint is ${thumbprint(byKid)}` : `keyid ${keyid} not provided by ${agentUrl}`);
          jwk ??= byKid;
        } else set('C09', 'fail', 'directory not resolved');
      } catch (e) { set('C08', 'fail', `${agentUrl}: ${e.message}`); set('C09', 'fail', 'directory not resolved'); }
    }
    if (jwk) set('I03', KNOWN_TEST_KEYS.has(thumbprint(jwk)) ? 'fail' : 'pass', KNOWN_TEST_KEYS.has(thumbprint(jwk)) ? `RFC 9421 test key ${thumbprint(jwk)}` : '');

    jwk ??= fallbackJwk;
    // C10: rebuild the base and verify.
    try {
      const lines = covered.map((c) => `${serializeItem(c)}: ${componentValue(c, cap)}`);
      lines.push(`"@signature-params": ${serializeInnerList(il)}`);
      const sig = sigs?.get(label)?.value?.bytes;
      if (!sig) set('C10', 'fail', `no Signature member ${label}`);
      else if (!jwk) set('C10', 'fail', 'no key to verify with');
      else {
        const alg = typeof p.get('alg') === 'string' ? p.get('alg') : undefined;
        const ok = verifyWith(jwk, alg, Buffer.from(lines.join('\n')), sig);
        set('C10', ok ? 'pass' : 'fail', ok ? '' : 'signature does not verify over the RFC 9421 base');
      }
    } catch (e) { set('C10', 'fail', e.message); }
  }

  const results = CLIENT_CASES.map(([id, name, ref, scoring]) => {
    const r = res.get(id);
    const result = !r ? 'n/a' : scoring === 'info' ? (r.result === 'pass' ? 'yes' : 'no') : r.result;
    return { id, name, ref, scoring, result, detail: r?.detail ?? '' };
  });
  return { results, signatures: wba.length };
}
