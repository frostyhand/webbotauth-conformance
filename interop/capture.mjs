#!/usr/bin/env node
// Capture origin for client tests. Any request to /<client-id>/... is appended
// to interop/captures/<client-id>.jsonl with its method, full target URI and raw
// header lines, and answered 200. Clients are pointed at
//   http://127.0.0.1:9190/<client-id>/resource
//
//   node interop/capture.mjs [port]
import { createServer } from 'node:http';
import { appendFileSync, mkdirSync } from 'node:fs';

const port = Number(process.argv[2] ?? 9190);
const dir = new URL('./captures/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const id = url.pathname.split('/')[1] || 'unnamed';
  const headers = [];
  for (let i = 0; i < req.rawHeaders.length; i += 2) headers.push([req.rawHeaders[i], req.rawHeaders[i + 1]]);
  if (/^[a-z0-9-]+$/.test(id)) appendFileSync(`${dir}${id}.jsonl`, JSON.stringify({ at: new Date().toISOString(), method: req.method, url: url.href, headers }) + '\n');
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('captured\n');
}).listen(port, '0.0.0.0', () => console.log(`capturing on http://127.0.0.1:${port}/<client-id>/`));
