// D07 must tell a verifier that fetches the identifier from one that fetches the
// Signature-Agent value as sent. The verifiers here only look the keyid up in
// the fetched key set, which is the part D07 tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { get } from 'node:https';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { quickstart } from '../src/quickstart.mjs';

const fetchJson = (url, ca) => new Promise((ok, fail) => {
  get(url, { ca, agent: false }, (res) => {
    let body = '';
    res.on('data', (d) => { body += d; });
    res.on('end', () => { try { ok(JSON.parse(body)); } catch (e) { fail(e); } });
  }).on('error', fail);
});

async function runAgainst(toFetch, port) {
  const dir = mkdtempSync(join(tmpdir(), 'wbac-'));
  const fetched = [];
  const server = createServer(async (req, res) => {
    const agent = req.headers['signature-agent'].match(/"([^"]+)"/)[1];
    const keyid = req.headers['signature-input'].match(/keyid="([^"]+)"/)[1];
    const url = toFetch(agent);
    fetched.push(url);
    const { keys } = await fetchJson(url, readFileSync(join(dir, 'pki', 'ca.crt')));
    const found = keys.some((k) => k.kid === keyid);
    res.writeHead(found ? 200 : 401, { 'web-bot-auth-outcome': found ? 'verified' : 'unverified' }).end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const { results } = await quickstart({ dir, port, target: `http://127.0.0.1:${server.address().port}/`, delayMs: 0, run: { only: ['D04', 'D07'] } });
    return { fetched, result: Object.fromEntries(results.map((r) => [r.id, r.result])) };
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test('D07 passes a verifier that fetches the identifier', async () => {
  const { fetched, result } = await runAgainst((u) => u.split('?')[0], 19443);
  assert.deepEqual(result, { D04: 'pass', D07: 'pass' });
  assert.ok(fetched.every((u) => !u.includes('?')));
});

test('D07 fails a verifier that fetches the value as sent, which D04 does not catch', async () => {
  const { fetched, result } = await runAgainst((u) => u, 19444);
  assert.deepEqual(result, { D04: 'pass', D07: 'fail' });
  assert.ok(fetched.every((u) => u.includes('?')));
});
