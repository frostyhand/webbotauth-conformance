// Puts Cloudflare's open-source verifier (web-bot-auth on npm) behind HTTP so the
// runner can test it like any other verifier. It reports outcomes with this
// suite's opt-in headers.
//
// The library verifies signatures but leaves key lookup to the caller. The
// resolver below follows the current draft: the Signature-Agent member value,
// with any query dropped, is fetched directly as a JWK Set, and the key is
// chosen by keyid within that set.
// Because that lookup is written here and not in the library, run the suite
// against this adapter with --skip-directory when the point is to test the
// library: D cases would test this file. (`wbac quickstart --demo` keeps the D
// cases, as a reference run of a lookup that follows the draft.)
//
//   node adapters/cloudflare-web-bot-auth.mjs [port]
import { createServer } from 'node:http';
const port = Number(process.argv[2] ?? 8787);
// Optional second argument: path to a built web-bot-auth package (e.g. a main-branch checkout's
// packages/web-bot-auth), to test unreleased code. Defaults to the npm release.
const pkg = process.argv[3];
const { verify } = await import(pkg ? `${pkg}/dist/index.mjs` : 'web-bot-auth');
const { verifierFromJWK } = await import(pkg ? `${pkg}/dist/crypto.mjs` : 'web-bot-auth/crypto');
let lookupFailed = false;

class KeyLookupError extends Error {}

// The identifier is the member value with any query discarded. It is also the URL
// to fetch, so a client cannot choose which response stands for the identifier.
const identifier = (uri) => uri?.split('?')[0];

async function resolver(candidate) {
  try { return await resolve(candidate); } catch (e) { if (e instanceof KeyLookupError) lookupFailed = true; throw e; }
}

async function resolve(candidate) {
  const uri = identifier(candidate.signatureAgent?.uri);
  if (!uri) throw new KeyLookupError('no usable Signature-Agent member');
  if (!uri.startsWith('https://')) throw new KeyLookupError('Signature-Agent must use https');
  let jwks;
  try {
    // The draft: no automatic redirects, and any status other than 200 is a discovery failure.
    const res = await fetch(uri, { signal: AbortSignal.timeout(3000), redirect: 'manual' });
    if (res.status !== 200) throw new Error(`HTTP ${res.status}`);
    jwks = await res.json();
  } catch (e) { throw new KeyLookupError(`directory fetch failed: ${e.message}`); }
  const jwk = jwks?.keys?.find((k) => k.kid === candidate.keyid);
  if (!jwk) throw new KeyLookupError('directory does not provide this keyid');
  return verifierFromJWK(jwk);
}

createServer(async (req, res) => {
  const url = `http://${req.headers.host}${req.url}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
  let outcome, identity, reason;
  lookupFailed = false;
  try {
    const result = await verify(new Request(url, { headers }), { resolver });
    outcome = 'verified';
    identity = identifier(result.signatureAgent?.uri);
  } catch (e) {
    outcome = lookupFailed || e instanceof KeyLookupError || e?.cause instanceof KeyLookupError ? 'unverified' : 'invalid';
    reason = String(e?.message ?? e).slice(0, 200);
  }
  res.writeHead(outcome === 'verified' ? 200 : 401, {
    'content-type': 'application/json',
    'web-bot-auth-outcome': outcome,
    ...(identity ? { 'web-bot-auth-identity': identity } : {}),
  });
  res.end(JSON.stringify({ outcome, identity, reason }));
}).listen(port, '127.0.0.1', () => process.stdout.write(`listening on http://127.0.0.1:${port}/\n`));
