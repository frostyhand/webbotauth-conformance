#!/usr/bin/env node
// Grades every capture in interop/captures/<client-id>.jsonl and prints a table.
//   node interop/check-clients.mjs [--round 2026-12] [client-id ...]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { checkCapture, CLIENT_CASES } from '../src/client-check.mjs';

const argv = process.argv.slice(2);
const ri = argv.indexOf('--round');
const round = ri >= 0 ? argv.splice(ri, 2)[1] : '2026-12';
const dir = new URL('./captures/', import.meta.url).pathname;
const ids = argv.length ? argv : readdirSync(dir).filter((f) => f.endsWith('.jsonl')).map((f) => f.slice(0, -6));
mkdirSync(`results/${round}/clients`, { recursive: true });
for (const id of ids) {
  const caps = readFileSync(`${dir}${id}.jsonl`, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const cap = caps[caps.length - 1];
  const now = Date.parse(cap.at) / 1000;
  const { results } = await checkCapture(cap, { now });
  writeFileSync(`results/${round}/clients/${id}.json`, JSON.stringify({ id, capturedAt: cap.at, request: cap, results }, null, 2) + '\n');
  const scored = results.filter((r) => r.scoring === 'scored');
  const n = (x) => scored.filter((r) => r.result === x).length;
  console.log(`\n### ${id}  (captured ${cap.at})\nScored: ${n('pass')} pass, ${n('fail')} fail, ${n('n/a')} n/a`);
  for (const r of results) if (r.result !== 'pass' && r.result !== 'yes') console.log(`  ${r.id} ${r.result.padEnd(4)} ${r.name}${r.detail ? `: ${r.detail}` : ''}`);
}
