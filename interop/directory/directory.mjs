// Scripted key-directory server, as a module. Used by server.mjs (Docker interop
// round) and by `wbac quickstart` (local runs with nothing to host).
//
// Serves the suite's public test key sets over HTTPS (and, optionally, plain
// HTTP, so the fetch log shows whether a verifier ever fetches an http://
// Signature-Agent), with variants that misbehave on purpose. Every fetch is
// logged, so a case can check not only the verifier's outcome but what it
// fetched to reach it.
//
//   /<set>.json                        200, application/json (arbitrary-URL key set)
//   /.well-known/http-message-signatures-directory   200, key set "a", registered media type
//   /redirect/<set>.json               301 to /<set>.json
//   /status/<code>/<set>.json          <code>, with the valid key set as body
//   /slow/<seconds>/<set>.json         delays, then 200
//   /grease-kty/<set>.json             200, the key set with a JWK of unknown kty first
//   /grease-alg/<set>.json             200, the key set with an Ed25519 JWK of unknown alg first
//   /query-variant/<set>.json          200, the key set; with any query, 200 and an empty key set
//   /_log                              GET: fetch log as JSON; DELETE: clears it
import { createServer as createHttps } from 'node:https';
import { createServer as createHttp } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const MEDIA = 'application/http-message-signatures-directory+json';

// Greasing (draft PR #175): a directory MAY include a JWK with an unrecognized
// kty or alg, and a verifier ignores it (RFC 7517 Section 5).
const rand = (n) => randomBytes(n).toString('base64url');
const graft = (body, extra) => {
  const set = JSON.parse(body);
  return Buffer.from(JSON.stringify({ ...set, keys: [extra(), ...(set.keys ?? [])] }));
};
export const GREASE_JWK = {
  kty: () => ({ kty: `GREASE-${rand(4)}`, kid: rand(32), use: 'sig', k: rand(32) }),
  alg: () => ({ kty: 'OKP', crv: 'Ed25519', x: rand(32), kid: rand(32), use: 'sig', alg: `GREASE-${rand(4)}` }),
};

export function createHandler({ setsDir, scheme, log }) {
  const keySet = (name) => {
    const f = join(setsDir, `${name}.json`);
    return /^[a-z0-9-]+$/.test(name) && existsSync(f) ? readFileSync(f) : undefined;
  };
  return async (req, res) => {
    const url = new URL(req.url, `${scheme}://${req.headers.host ?? 'localhost'}`);
    if (url.pathname === '/_log') {
      if (req.method === 'DELETE') log.length = 0;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(log));
    }
    log.push({ at: new Date().toISOString(), scheme, method: req.method, path: url.pathname, query: url.search, ua: req.headers['user-agent'] ?? '' });
    let m;
    if (url.pathname === '/.well-known/http-message-signatures-directory' && keySet('a')) {
      res.writeHead(200, { 'content-type': MEDIA, 'cache-control': 'max-age=60' });
      return res.end(keySet('a'));
    }
    if ((m = url.pathname.match(/^\/([a-z0-9-]+)\.json$/)) && keySet(m[1])) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'max-age=60' });
      return res.end(keySet(m[1]));
    }
    if ((m = url.pathname.match(/^\/redirect\/([a-z0-9-]+)\.json$/)) && keySet(m[1])) {
      res.writeHead(301, { location: `/${m[1]}.json` });
      return res.end();
    }
    if ((m = url.pathname.match(/^\/status\/(\d{3})\/([a-z0-9-]+)\.json$/)) && keySet(m[2])) {
      res.writeHead(Number(m[1]), { 'content-type': 'application/json' });
      return res.end(keySet(m[2]));
    }
    if ((m = url.pathname.match(/^\/grease-(kty|alg)\/([a-z0-9-]+)\.json$/)) && keySet(m[2])) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'max-age=60' });
      return res.end(graft(keySet(m[2]), GREASE_JWK[m[1]]));
    }
    if ((m = url.pathname.match(/^\/query-variant\/([a-z0-9-]+)\.json$/)) && keySet(m[1])) {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'max-age=60' });
      return res.end(url.search ? '{"keys":[]}\n' : keySet(m[1]));
    }
    if ((m = url.pathname.match(/^\/slow\/(\d+)\/([a-z0-9-]+)\.json$/)) && keySet(m[2])) {
      await new Promise((r) => setTimeout(r, Math.min(Number(m[1]), 120) * 1000));
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(keySet(m[2]));
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
  };
}

const listen = (server, port, host) => new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(port, host, () => { server.off('error', reject); resolve(server.address().port); });
});

// Starts the directory. httpPort null skips the plain-HTTP listener; host
// undefined listens on every interface (as in Docker).
export async function startDirectory({ setsDir, cert, key, httpsPort = 443, httpPort = 80, host }) {
  const log = [];
  const servers = [];
  const https = createHttps({ cert, key }, createHandler({ setsDir, scheme: 'https', log }));
  const boundHttps = await listen(https, httpsPort, host);
  servers.push(https);
  let boundHttp;
  if (httpPort !== null) {
    const http = createHttp(createHandler({ setsDir, scheme: 'http', log }));
    boundHttp = await listen(http, httpPort, host);
    servers.push(http);
  }
  return {
    log, httpsPort: boundHttps, httpPort: boundHttp,
    close: () => Promise.all(servers.map((s) => new Promise((r) => { s.closeAllConnections?.(); s.close(() => r()); }))),
  };
}
