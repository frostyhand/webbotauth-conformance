// LOGIC ONLY, NOT THE EXTENSION. Imports the unmodified built background.mjs in Node with a
// stub `chrome` global that records the onBeforeSendHeaders listener, calls that listener
// once with a Chrome-like navigation `details` for the target, and sends the resulting
// header list to the capture server with fetch. Uses the extension's own hardcoded key and
// Signature-Agent (it has no configuration for either).
// Usage: node logic.mjs <built background.mjs> <target-url>
import { pathToFileURL } from 'node:url';

const [bundle, target] = process.argv.slice(2);
let listener;
globalThis.chrome = {
  webRequest: { onBeforeSendHeaders: { addListener: (fn) => { listener = fn; } } },
  runtime: { onStartup: { addListener: () => {} } },
};
await import(pathToFileURL(bundle).href);
if (!listener) throw new Error('extension registered no onBeforeSendHeaders listener');
// The request headers Chrome 140 passed for the navigation in drive.mjs's capture (minus
// Host and Connection, which webRequest does not expose).
const requestHeaders = [
  ['Upgrade-Insecure-Requests', '1'],
  ['User-Agent', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'],
  ['Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'],
].map(([name, value]) => ({ name, value }));
const out = listener({ url: target, method: 'GET', requestHeaders, type: 'main_frame' });
const headers = new Headers();
for (const { name, value } of out.requestHeaders) headers.append(name, value);
const res = await fetch(target, { headers });
console.log('[logic] HTTP', res.status, (await res.text()).trim());
