// Scripted key-directory server for the interop round.
//
// Serves the suite's public test key sets over HTTPS (and plain HTTP, so the
// fetch log shows whether a verifier ever fetches an http:// Signature-Agent),
// with variants that misbehave on purpose. Every fetch is logged, so a case can
// check not only the verifier's outcome but what it fetched to reach it.
//
//   /<set>.json                        200, application/json (arbitrary-URL key set)
//   /.well-known/http-message-signatures-directory   200, key set "a", registered media type
//   /redirect/<set>.json               301 to /<set>.json
//   /status/<code>/<set>.json          <code>, with the valid key set as body
//   /slow/<seconds>/<set>.json         delays, then 200
//   /_log                              GET: fetch log as JSON; DELETE: clears it
//
// Env: TLS_CERT, TLS_KEY (PEM paths), HTTPS_PORT (443), HTTP_PORT (80), SETS_DIR.
import { createServer as createHttps } from 'node:https';
import { createServer as createHttp } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const SETS_DIR = process.env.SETS_DIR ?? new URL('.', import.meta.url).pathname;
const MEDIA = 'application/http-message-signatures-directory+json';
const log = [];

function keySet(name) {
  const f = join(SETS_DIR, `${name}.json`);
  return /^[a-z0-9-]+$/.test(name) && existsSync(f) ? readFileSync(f) : undefined;
}

function handler(scheme) {
  return async (req, res) => {
    const url = new URL(req.url, `${scheme}://${req.headers.host}`);
    if (url.pathname === '/_log') {
      if (req.method === 'DELETE') log.length = 0;
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(log));
    }
    log.push({ at: new Date().toISOString(), scheme, method: req.method, path: url.pathname, query: url.search, ua: req.headers['user-agent'] ?? '' });
    let m;
    if (url.pathname === '/.well-known/http-message-signatures-directory') {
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
    if ((m = url.pathname.match(/^\/slow\/(\d+)\/([a-z0-9-]+)\.json$/)) && keySet(m[2])) {
      await new Promise((r) => setTimeout(r, Math.min(Number(m[1]), 120) * 1000));
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(keySet(m[2]));
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found\n');
  };
}

const httpsPort = Number(process.env.HTTPS_PORT ?? 443);
const httpPort = Number(process.env.HTTP_PORT ?? 80);
createHttps({ cert: readFileSync(process.env.TLS_CERT), key: readFileSync(process.env.TLS_KEY) }, handler('https'))
  .listen(httpsPort, () => console.log(`https on ${httpsPort}`));
createHttp(handler('http')).listen(httpPort, () => console.log(`http on ${httpPort}`));
