#!/usr/bin/env node
// Runs every verifier target in interop/targets.mjs (or those named on the
// command line) and writes results/<round>/<id>.json plus a Markdown table.
//
//   node interop/run-verifiers.mjs [--round 2026-12] [--only S01,G01,...] [id ...]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { TARGETS } from './targets.mjs';
import { runSuite } from '../src/run.mjs';
import { toMarkdown } from '../src/report.mjs';

const argv = process.argv.slice(2);
const ri = argv.indexOf('--round');
const round = ri >= 0 ? argv.splice(ri, 2)[1] : '2026-12';
const oi = argv.indexOf('--only');
const only = oi >= 0 ? argv.splice(oi, 2)[1].split(',') : undefined;
const wanted = argv.length ? TARGETS.filter((t) => argv.includes(t.id)) : TARGETS;
const load = (f) => JSON.parse(readFileSync(f, 'utf8'));
const KEYS = {
  live: () => ({ A: load('keys/a.private.json'), B: load('keys/b.private.json') }),
  local: () => ({ A: load('keys/local-a.private.json'), B: load('keys/local-b.private.json') }),
};

mkdirSync(`results/${round}`, { recursive: true });
const tables = [];
for (const t of wanted) {
  let child;
  if (t.adapter) {
    const [script, port, pkg] = t.adapter;
    child = spawn('node', [script, port, ...(pkg ? [resolve(pkg)] : [])], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise((ok, fail) => { child.stdout.once('data', ok); child.once('exit', (c) => fail(new Error(`adapter exited (${c})`))); });
  }
  try {
    const delayMs = t.target.startsWith('http://127.0.0.1') ? 200 : 1500;
    const results = await runSuite({ target: t.target, keys: KEYS[t.keys](), delayMs, only, ...t.opts });
    const out = { id: t.id, label: t.label, impl: t.impl, target: t.target, ranAt: new Date().toISOString(), results };
    writeFileSync(`results/${round}/${t.id}.json`, JSON.stringify(out, null, 2) + '\n');
    const md = toMarkdown(`${t.label} (run ${out.ranAt.slice(0, 10)})`, results);
    tables.push(md);
    process.stdout.write(md.split('\n').slice(0, 3).join('\n') + '\n\n');
  } finally { child?.kill(); }
}
if (!argv.length) writeFileSync(`results/${round}/verifiers.md`, tables.join('\n\n') + '\n');
