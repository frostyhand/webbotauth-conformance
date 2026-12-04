// Scripted key-directory server for the Docker interop round (see directory.mjs
// for the routes it serves).
//
// Env: TLS_CERT, TLS_KEY (PEM paths), HTTPS_PORT (443), HTTP_PORT (80), SETS_DIR.
import { readFileSync } from 'node:fs';
import { startDirectory } from './directory.mjs';

const dir = await startDirectory({
  setsDir: process.env.SETS_DIR ?? new URL('.', import.meta.url).pathname,
  cert: readFileSync(process.env.TLS_CERT),
  key: readFileSync(process.env.TLS_KEY),
  httpsPort: Number(process.env.HTTPS_PORT ?? 443),
  httpPort: Number(process.env.HTTP_PORT ?? 80),
});
console.log(`https on ${dir.httpsPort}`);
console.log(`http on ${dir.httpPort}`);
