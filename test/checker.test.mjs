// The client checker must verify the published Web Bot Auth vectors
// (cloudflare/web-bot-auth test_data/web_bot_auth_architecture_v2.json, copied
// to test/vectors/) and must reject them once a byte is changed.
//   node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkCapture } from '../src/client-check.mjs';

const vectors = JSON.parse(readFileSync(new URL('./vectors/web_bot_auth_architecture_v2.json', import.meta.url)));

for (const [i, v] of vectors.entries()) {
  const { d, p, q, dp, dq, qi, ...pub } = v.key;
  const opts = { fetchImpl: async () => new Response(JSON.stringify({ keys: [pub] })), now: v.created_ms / 1000, fallbackJwk: pub };
  const headers = (sig) => [['Signature', sig], ['Signature-Input', v.signature_input], ...(v.signature_agent ? [['Signature-Agent', v.signature_agent]] : [])];
  test(`vector ${i} (${pub.kty}) verifies`, async () => {
    const { results } = await checkCapture({ method: 'GET', url: v.target_url, headers: headers(v.signature) }, opts);
    assert.equal(results.find((r) => r.id === 'C10').result, 'pass');
  });
  test(`vector ${i} (${pub.kty}) with a changed authority fails`, async () => {
    const { results } = await checkCapture({ method: 'GET', url: v.target_url.replace('example.com', 'example.org'), headers: headers(v.signature) }, opts);
    assert.equal(results.find((r) => r.id === 'C10').result, 'fail');
  });
}
