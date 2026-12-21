// Builds and signs one request for a case.
//
// The suite carries its own small RFC 9421 signer (node:crypto only) so that it
// does not depend on any implementation it grades. Positive cases are
// cross-checked against Cloudflare's published verifier in test/signer.test.mjs.
//
// Spec fields (all optional except key and agent):
//   key          private JWK with kid (and alg: 'PS512' for RSA-PSS)
//   agent        Signature-Agent member value (URL string)
//   label        signature label (default sig1)
//   agentKey     dictionary key for the Signature-Agent member (default: label)
//   agentParams  raw text appended after the member value, e.g. ';x=1'
//   legacy       send Signature-Agent as a bare sf-string and cover "signature-agent" without key
//   coverAgent   false: send Signature-Agent but do not cover it
//   target       '@authority' (default) | '@target-uri' | 'none'
//   extra        extra component identifiers, e.g. ['@method', '@path']
//   created/expires  seconds relative to now (defaults 0 and +120)
//   keyid        override the keyid parameter
//   tag          override tag ('' to omit)
//   alg          override alg parameter ('' to omit)
//   mutate       'flip-signature'
//   sendAgent    replace the Signature-Agent member value after signing
//   greaseMember     'first' | 'last': add a Signature-Agent member under a random
//                    key that no signature references (draft PR #175, Greasing)
//   greaseSignature  'first' | 'last': add a second Web Bot Auth signature under a
//                    random label, with its own member, an unknown keyid and random
//                    signature bytes, so no verifier can verify it
//   greaseAlg        alg for the grease signature (default: the real signature's)
import { createPrivateKey, sign as cryptoSign, constants, randomBytes } from 'node:crypto';

// A random Structured Fields dictionary key (lcalpha first), also a valid label.
export function greaseKey() {
  const a = 'abcdefghijklmnopqrstuvwxyz';
  return 'g' + [...randomBytes(7)].map((b) => a[b % 26]).join('');
}

const sfString = (s) => `"${String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function authorityOf(url) {
  const u = new URL(url);
  const defaultPort = (u.protocol === 'https:' && u.port === '443') || (u.protocol === 'http:' && u.port === '80');
  return (u.port && !defaultPort ? `${u.hostname}:${u.port}` : u.hostname).toLowerCase();
}

function componentValue(id, url, method, headers) {
  const u = new URL(url);
  if (id === '"@authority"') return authorityOf(url);
  if (id === '"@target-uri"') return u.href;
  if (id === '"@method"') return method.toUpperCase();
  if (id === '"@path"') return u.pathname || '/';
  if (id === '"@query"') return u.search || '?';
  throw new Error(`no value rule for ${id}`);
}

export function signatureBase(componentIds, values, paramsText) {
  const lines = componentIds.map((id, i) => `${id}: ${values[i]}`);
  lines.push(`"@signature-params": (${componentIds.join(' ')})${paramsText}`);
  return lines.join('\n');
}

function signBytes(jwk, data) {
  const key = createPrivateKey({ key: jwk, format: 'jwk' });
  if (jwk.kty === 'OKP') return { alg: 'ed25519', sig: cryptoSign(null, data, key) };
  if (jwk.kty === 'RSA') {
    return { alg: 'rsa-pss-sha512', sig: cryptoSign('sha512', data, { key, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: 64 }) };
  }
  throw new Error(`unsupported key type ${jwk.kty}`);
}

export async function buildSignedRequest(target, spec, now = Date.now(), method = 'GET') {
  const label = spec.label ?? 'sig1';
  const agentKey = spec.agentKey ?? label;
  const memberValue = `${sfString(spec.agent)}${spec.agentParams ?? ''}`;
  const agentField = spec.legacy ? sfString(spec.agent) : `${agentKey}=${memberValue}`;

  const ids = [];
  const values = [];
  const targetId = spec.target ?? '@authority';
  if (targetId !== 'none') { ids.push(`"${targetId}"`); values.push(componentValue(`"${targetId}"`, target, method)); }
  if (spec.coverAgent !== false) {
    if (spec.legacy) { ids.push('"signature-agent"'); values.push(agentField); }
    else { ids.push(`"signature-agent";key=${sfString(agentKey)}`); values.push(memberValue); }
  }
  for (const e of spec.extra ?? []) { ids.push(`"${e}"`); values.push(componentValue(`"${e}"`, target, method)); }

  const nowS = Math.floor(now / 1000);
  const created = nowS + (spec.created ?? 0);
  const expires = nowS + (spec.expires ?? 120);
  const keyid = spec.keyid ?? spec.key.kid;
  const algName = spec.key.kty === 'OKP' ? 'ed25519' : 'rsa-pss-sha512';
  const alg = spec.alg === undefined ? algName : spec.alg;
  const tag = spec.tag === undefined ? 'web-bot-auth' : spec.tag;
  let params = `;created=${created};keyid=${sfString(keyid)}`;
  if (alg) params += `;alg=${sfString(alg)}`;
  params += `;expires=${expires}`;
  if (tag) params += `;tag=${sfString(tag)}`;

  const base = signatureBase(ids, values, params);
  const { sig } = signBytes(spec.key, Buffer.from(base, 'utf8'));
  let signature = `${label}=:${sig.toString('base64')}:`;
  if (spec.mutate === 'flip-signature') signature = flipBase64(signature);

  let agentHeader = spec.sendAgent ? (spec.legacy ? sfString(spec.sendAgent) : `${agentKey}=${sfString(spec.sendAgent)}`) : agentField;
  let inputHeader = `${label}=(${ids.join(' ')})${params}`;
  const place = (pos, mine, extra) => (pos === 'first' ? `${extra}, ${mine}` : `${mine}, ${extra}`);

  if (spec.greaseMember) {
    const g = greaseKey();
    agentHeader = place(spec.greaseMember, agentHeader, `${g}=${sfString(`https://${g}.invalid/.well-known/http-message-signatures-directory`)}`);
  }
  if (spec.greaseSignature) {
    // Its own label and member, as "Each signer MUST provide a Signature-Agent
    // member for its label" requires, pointing at the same key set; the keyid is
    // not in it and the bytes are random, so this signature can never verify.
    const g = greaseKey();
    const gAlg = spec.greaseAlg ?? algName;
    const gParams = `;created=${created};keyid=${sfString(randomBytes(32).toString('base64url'))};alg=${sfString(gAlg)};expires=${expires};tag="web-bot-auth"`;
    const gTarget = targetId === 'none' ? '"@authority"' : `"${targetId}"`;
    agentHeader = place(spec.greaseSignature, agentHeader, `${g}=${sfString(spec.agent)}`);
    inputHeader = place(spec.greaseSignature, inputHeader, `${g}=(${gTarget} "signature-agent";key=${sfString(g)})${gParams}`);
    signature = place(spec.greaseSignature, signature, `${g}=:${randomBytes(gAlg === 'rsa-pss-sha512' ? 256 : 64).toString('base64')}:`);
  }

  const headers = new Headers({ 'User-Agent': 'webbotauth-conformance/0.2' });
  headers.set('Signature-Agent', agentHeader);
  headers.set('Signature-Input', inputHeader);
  headers.set('Signature', signature);
  return headers;
}

// Changes one character inside the base64 byte sequence (between the colons).
function flipBase64(sig) {
  const start = sig.indexOf(':') + 1;
  const i = start + 5;
  const swapped = sig[i] === 'A' ? 'B' : 'A';
  return sig.slice(0, i) + swapped + sig.slice(i + 1);
}
