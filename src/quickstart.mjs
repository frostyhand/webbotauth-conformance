// `wbac quickstart`: run the suite with nothing to host.
//
// Generates two throwaway key sets and a local test CA, serves the public key
// sets from the scripted directory (interop/directory) on https://localhost,
// and runs the cases against the target verifier. The verifier has to trust the
// test CA, because the draft requires key directories to be served over HTTPS;
// the command prints how to do that for common runtimes.
//
// Everything is written to a work directory (.wbac/ by default), which is
// reused on later runs so the CA only has to be trusted once.
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { isIP } from 'node:net';
import { fileURLToPath } from 'node:url';
import { generateKeys } from './keys.mjs';
import { runSuite } from './run.mjs';
import { startDirectory } from '../interop/directory/directory.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

function openssl(args, cwd) {
  try { execFileSync('openssl', args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] }); }
  catch (e) {
    if (e.code === 'ENOENT') throw new Error('openssl was not found on PATH; it is needed once, to create the local test CA');
    throw new Error(`openssl ${args[0]} failed: ${String(e.stderr ?? e.message).trim()}`);
  }
}

// A CA that is kept across runs, and a leaf certificate for the directory that
// is reissued whenever the host name changes.
function ensurePki(dir, host) {
  mkdirSync(dir, { recursive: true });
  const ca = join(dir, 'ca.crt');
  if (!existsSync(ca)) {
    openssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-days', '365',
      '-subj', '/CN=wbac quickstart test CA', '-keyout', 'ca.key', '-out', 'ca.crt'], dir);
  }
  const hostFile = join(dir, 'dir.host');
  if (!existsSync(join(dir, 'dir.crt')) || !existsSync(hostFile) || readFileSync(hostFile, 'utf8') !== host) {
    const sans = new Set(['DNS:localhost', 'IP:127.0.0.1', isIP(host) ? `IP:${host}` : `DNS:${host}`]);
    writeFileSync(join(dir, 'ext.cnf'), `subjectAltName=${[...sans].join(',')}\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\n`);
    openssl(['req', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:P-256', '-nodes', '-subj', `/CN=${host}`,
      '-keyout', 'dir.key', '-out', 'dir.csr'], dir);
    openssl(['x509', '-req', '-in', 'dir.csr', '-CA', 'ca.crt', '-CAkey', 'ca.key', '-CAcreateserial', '-days', '90',
      '-extfile', 'ext.cnf', '-out', 'dir.crt'], dir);
    writeFileSync(hostFile, host);
  }
  return { ca, cert: readFileSync(join(dir, 'dir.crt')), key: readFileSync(join(dir, 'dir.key')) };
}

// Key sets are kept across runs; only the URLs in the keys files follow the
// current host and port.
function ensureKeys(work, base) {
  const keysDir = join(work, 'keys');
  const setsDir = join(work, 'directory');
  mkdirSync(keysDir, { recursive: true });
  mkdirSync(setsDir, { recursive: true });
  const keys = {};
  for (const [name, rsa] of [['a', true], ['b', false]]) {
    const privFile = join(keysDir, `${name}.private.json`);
    let priv;
    if (existsSync(privFile)) priv = JSON.parse(readFileSync(privFile, 'utf8'));
    else {
      const g = generateKeys({ rsa });
      priv = g.priv;
      writeFileSync(join(setsDir, `${name}.json`), JSON.stringify(g.jwks, null, 2) + '\n');
    }
    const { url, redirect, non200, queryVariant, greaseKty, greaseAlg, ...material } = priv;
    const pubFile = join(setsDir, `${name}.json`);
    if (!existsSync(pubFile)) {
      // Rebuild the public set from the private keys: drop the private members.
      const pub = Object.values(material).map(({ d, p, q, dp, dq, qi, key_ops, ext, ...k }) => ({ ...k, use: 'sig' }));
      writeFileSync(pubFile, JSON.stringify({ keys: pub }, null, 2) + '\n');
    }
    const entry = { url: `${base}/${name}.json`, redirect: `${base}/redirect/${name}.json`, non200: `${base}/status/203/${name}.json`, queryVariant: `${base}/query-variant/${name}.json`, greaseKty: `${base}/grease-kty/${name}.json`, greaseAlg: `${base}/grease-alg/${name}.json`, ...material };
    writeFileSync(privFile, JSON.stringify(entry, null, 2) + '\n', { mode: 0o600 });
    keys[name.toUpperCase()] = entry;
  }
  return { keys, setsDir, keysDir };
}

function trustHelp(ca) {
  return [
    `Your verifier must trust the test CA at ${ca}. For example:`,
    `  Node.js:            NODE_EXTRA_CA_CERTS=${ca}`,
    `  Go, OpenSSL, curl:  SSL_CERT_FILE=${ca}   (replaces the system roots for that process)`,
    `  Python requests:    REQUESTS_CA_BUNDLE=${ca}`,
    `  Rust (reqwest):     add it with Certificate::from_pem, or to the system store`,
    'If your verifier refuses to fetch from localhost or private addresses (a sensible',
    'production default), allow them for this test only.',
  ].join('\n');
}

async function startDemoVerifier(port, ca) {
  const child = spawn(process.execPath, [join(ROOT, 'adapters', 'cloudflare-web-bot-auth.mjs'), String(port)], {
    env: { ...process.env, NODE_EXTRA_CA_CERTS: ca }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', (d) => { stderr += d; });
  await new Promise((resolveStart, reject) => {
    const timer = setTimeout(() => reject(new Error(`demo verifier did not start: ${stderr.trim()}`)), 15000);
    child.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolveStart(); } });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error(`demo verifier exited (${code}): ${stderr.trim()}`)); });
  });
  return { url: `http://127.0.0.1:${port}/`, stop: () => child.kill() };
}

export async function quickstart(opts) {
  const host = opts.host ?? 'localhost';
  const work = resolve(opts.dir ?? '.wbac');
  const port = Number(opts.port ?? 9443);
  const local = host === 'localhost' || host === '127.0.0.1';
  const pki = ensurePki(join(work, 'pki'), host);
  const base = `https://${host}:${port}`;
  const { keys, setsDir, keysDir } = ensureKeys(work, base);
  const dir = await startDirectory({ setsDir, cert: pki.cert, key: pki.key, httpsPort: port, httpPort: null, host: local ? '127.0.0.1' : '0.0.0.0' });
  const say = (s) => process.stderr.write(s + '\n');
  say(`Key directory: ${base}/a.json and ${base}/b.json (fetch log: ${base}/_log)`);
  say(`Keys files:    ${join(keysDir, 'a.private.json')}, ${join(keysDir, 'b.private.json')}`);

  let demo;
  let target = opts.target;
  try {
    if (opts.demo) {
      demo = await startDemoVerifier(Number(opts['demo-port'] ?? 8787), pki.ca);
      target = demo.url;
      say(`Demo verifier: Cloudflare's web-bot-auth library behind ${join('adapters', 'cloudflare-web-bot-auth.mjs')}, at ${target}`);
    }
    if (!target) {
      say('');
      say(trustHelp(pki.ca));
      say('');
      say('No --target given, so the directory stays up for your own runs, for example:');
      say(`  node bin/wbac.mjs run --target <verifier URL> --keys-a ${join(keysDir, 'a.private.json')} --keys-b ${join(keysDir, 'b.private.json')}`);
      say('Press Ctrl+C to stop.');
      await new Promise((r) => { process.once('SIGINT', r); process.once('SIGTERM', r); });
      return { results: undefined };
    }
    if (!opts.demo) { say(''); say(trustHelp(pki.ca)); say(''); }
    const results = await runSuite({ ...opts.run, target, keys, delayMs: opts.delayMs ?? 100 });
    const fetched = dir.log.length;
    if (fetched === 0 && results.some((r) => r.result === 'fail' || r.result === 'error')) {
      say('Note: the verifier never fetched from the key directory. Check that it trusts the test CA and may fetch from this host.');
    }
    return { results, target, fetched };
  } finally {
    demo?.stop();
    await dir.close();
  }
}
