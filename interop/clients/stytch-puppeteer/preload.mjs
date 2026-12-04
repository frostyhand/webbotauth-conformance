// Key input only: serves the two PEM files crypto-utils.js reads (relative to CWD)
// from the suite's Ed25519 JWK, in memory. Every other read passes through untouched.
import fsp from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { createPrivateKey, createPublicKey } from 'node:crypto';

const { ed } = JSON.parse(readFileSync(process.env.KEY, 'utf8'));
const priv = createPrivateKey({ key: ed, format: 'jwk' });
const pems = {
  'test-private-key.pem': priv.export({ type: 'pkcs8', format: 'pem' }),
  'test-public-key.pem': createPublicKey(priv).export({ type: 'spki', format: 'pem' }),
};
const orig = fsp.readFile;
fsp.readFile = function (path, ...rest) {
  if (typeof path === 'string' && Object.hasOwn(pems, path)) return Promise.resolve(pems[path]);
  return orig.call(this, path, ...rest);
};
