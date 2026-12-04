// Loads the built Cloudflare MV3 extension (unpacked) into Chrome for Testing via
// Puppeteer, navigates to the capture URL, and reports what the extension did.
// Usage: node drive.mjs <unpacked-extension-dir> <target-url>
import puppeteer from './vendor/driver/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js';

const [ext, target] = process.argv.slice(2);
const log = (...a) => console.log('[drive]', ...a);
const within = (p, ms, what) =>
  Promise.race([p, new Promise((_, j) => setTimeout(() => j(new Error(`${what}: no result within ${ms} ms`)), ms))]);

const browser = await puppeteer.launch({
  headless: process.env.HEADFUL ? false : true, // true = new headless in Puppeteer 24
  pipe: true,
  enableExtensions: [ext],
  args: ['--no-first-run', '--no-default-browser-check'],
});
let code = 0;
try {
  const sw = await browser
    .waitForTarget((t) => t.type() === 'service_worker' && t.url().startsWith('chrome-extension://'), { timeout: 10000 })
    .catch(() => null);
  log('extension service worker target:', sw ? sw.url() : 'none within 10 s');
  if (sw) {
    // Raw CDP on the worker target, so a stuck module evaluation cannot hang the driver.
    const s = await within(sw.createCDPSession(), 5000, 'attach to service worker');
    s.on('Runtime.exceptionThrown', (e) => log('sw exception:', e.exceptionDetails?.exception?.description ?? e.exceptionDetails?.text));
    s.on('Runtime.consoleAPICalled', (e) => log('sw console:', e.type, e.args.map((a) => a.value ?? a.description).join(' ')));
    s.on('Log.entryAdded', (e) => log('sw log:', e.entry.level, e.entry.text));
    await within(Promise.all([s.send('Runtime.enable'), s.send('Log.enable')]), 5000, 'enable worker domains').catch((e) => log(e.message));
    await new Promise((r) => setTimeout(r, 1500));
    const probe = await within(s.send('Runtime.evaluate', { expression:
      `JSON.stringify({ listeners: chrome.webRequest.onBeforeSendHeaders.hasListeners(), perms: chrome.runtime.getManifest().permissions })` }), 5000, 'probe worker')
      .catch((e) => ({ error: e.message }));
    log('sw probe:', JSON.stringify(probe?.result?.value ?? probe));
  }
  const page = await browser.newPage();
  const res = await within(page.goto(target, { waitUntil: 'load' }), 20000, 'navigation').catch((e) => { code = 2; log(e.message); return null; });
  log('navigated:', res?.status() ?? 'no response', target);
  await new Promise((r) => setTimeout(r, 1000));
} finally {
  await within(browser.close(), 5000, 'close').catch(() => browser.process()?.kill('SIGKILL'));
}
process.exit(code);
