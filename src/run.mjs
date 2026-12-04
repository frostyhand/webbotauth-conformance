// Runs the cases against one verifier over HTTP and scores them.
//
// How an outcome is read from the response, in order:
//  1. A `Web-Bot-Auth-Outcome` header (verified | invalid | unverified), if the
//     verifier implements this suite's opt-in report convention.
//  2. Otherwise the status code: 2xx is verified, anything else is "rejected"
//     (invalid and unverified cannot be told apart, so those cases are scored at
//     accept-or-reject level and marked "coarse").
// Identity, for D cases, comes from a `Web-Bot-Auth-Identity` header or a field
// in a JSON body (--identity-field).
import { CASES } from './cases.mjs';
import { buildSignedRequest } from './signing.mjs';

const OUTCOMES = new Set(['verified', 'invalid', 'unverified']);

function readIdentity(res, body, field) {
  const h = res.headers.get('web-bot-auth-identity');
  if (h) return h;
  if (!field) return undefined;
  try { return field.split('.').reduce((o, k) => o?.[k], JSON.parse(body)); } catch { return undefined; }
}

// Some verifiers prefix the identifier with a scheme label (e.g. "key-set:").
const bareIdentity = (id) => id?.replace(/^[a-z][a-z-]*:(?=https?:)/, '');

export async function runSuite(opts) {
  const { target, keys, identityField, delayMs = 1500, skipDirectory = false, only, method = 'GET' } = opts;
  const results = [];
  for (const c of CASES) {
    if (only && !only.includes(c.id)) continue;
    const needs = c.needs ?? [];
    if (needs.includes('directory') && skipDirectory) { results.push({ ...meta(c), result: 'n/a', note: 'adapter supplies its own key lookup' }); continue; }
    if (c.needsSecondKeySet && !keys.B) { results.push({ ...meta(c), result: 'n/a', note: 'needs a second key set (--keys-b)' }); continue; }
    if (c.needsUrl && !keys.A[c.needsUrl]) { results.push({ ...meta(c), result: 'n/a', note: `keys file has no "${c.needsUrl}" URL` }); continue; }
    if (c.requiresRsa && !keys.A.rsa) { results.push({ ...meta(c), result: 'n/a', note: 'keys file has no RSA key' }); continue; }
    if (opts.skip?.includes(c.id)) { results.push({ ...meta(c), result: 'n/a', note: opts.skipNote ?? 'not supported by this target' }); continue; }
    if (opts.legacyAgent && c.dictionaryOnly) { results.push({ ...meta(c), result: 'n/a', note: 'tests the dictionary form; skipped in legacy-form mode' }); continue; }
    const spec = c.build(keys);
    if (opts.legacyAgent) spec.legacy = true;
    let observed, identity, status, error, reason;
    try {
      const headers = await buildSignedRequest(target, spec, Date.now(), method);
      const res = await fetch(target, { headers, method, redirect: 'manual' });
      status = res.status;
      const body = await res.text();
      const reported = res.headers.get('web-bot-auth-outcome');
      if (opts.bodyOutcome) {
        // e.g. Cloudflare's demo /v0/api/verify answers 200 with "valid", "invalid: <reason>" or "neutral".
        const text = body.trim();
        const hit = opts.bodyOutcome.find(([prefix]) => text.startsWith(prefix));
        observed = hit ? hit[1] : 'error';
        if (hit && hit[1] !== 'verified') reason = text.slice(0, 160);
        if (!hit) error = `unrecognised body: ${text.slice(0, 80)}`;
      } else observed = OUTCOMES.has(reported) ? reported : (res.ok ? 'verified' : 'rejected');
      if (!reason) { try { reason = JSON.parse(body)?.reason; } catch {} }
      identity = readIdentity(res, body, identityField);
    } catch (e) { error = String(e?.message ?? e); observed = 'error'; }
    results.push(score(c, keys, { observed, identity, status, error, reason }));
    await new Promise((r) => setTimeout(r, delayMs));
  }
  return results;
}

function meta(c) {
  return { id: c.id, name: c.name, expected: c.expected, scoring: c.scoring, ref: c.ref, note: c.note };
}

function score(c, keys, o) {
  const r = { ...meta(c), observed: o.observed, status: o.status, identity: o.identity, error: o.error, reason: o.reason };
  if (o.observed === 'error') return { ...r, result: 'error' };
  // Scored at accept-or-reject level: the draft's three outcomes are guidance
  // (Appendix "Deployment Guidance", which "does not define new protocol
  // requirements"), so reporting invalid where unverified is suggested, or the
  // reverse, is noted but not failed.
  let pass;
  if (o.observed === 'rejected') { pass = c.expected !== 'verified'; r.coarse = true; }
  else if (c.expected === 'verified') pass = o.observed === 'verified';
  else {
    pass = o.observed !== 'verified';
    if (pass && !(c.accept ?? [c.expected]).includes(o.observed)) r.outcomeNote = `reported ${o.observed}; guidance suggests ${c.expected}`;
  }
  if (pass && c.expectIdentity) {
    const want = c.expectIdentity(keys);
    if (o.identity === undefined) {
      if ((c.needs ?? []).includes('identity')) { r.result = 'n/a'; r.note = 'verifier does not report identity'; return r; }
      r.result = c.scoring === 'interpretation' ? 'info' : 'pass'; r.note = 'outcome only; verifier does not report identity'; return r;
    }
    pass = bareIdentity(o.identity) === want;
    if (!pass) r.note = `identity was ${o.identity}`;
  }
  r.result = c.scoring === 'interpretation' ? 'info' : pass ? 'pass' : 'fail';
  return r;
}
