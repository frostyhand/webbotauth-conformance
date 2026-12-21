// Verifier targets for the interop round. Each entry is one run of the suite.
// `skip` marks cases that do not apply to a target's design, with the reason,
// so they show as n/a rather than as failures.
//
// Local targets need `docker compose -f interop/compose.yaml up -d --build` and
// keys/local-{a,b}.private.json (see interop/README.md). Live targets use the
// gist-hosted key sets in keys/{a,b}.private.json.

const PREPROVISIONED = 'Pre-provisioned keys: the plugin loads keys at start-up and never resolves or attributes the Signature-Agent URL, so per the draft\'s "When No URL Is Available" its identifier is the key thumbprint and URL cases do not apply.';

export const TARGETS = [
  {
    id: 'cf-demo-live',
    label: 'Cloudflare demo verifier (Workers, live)',
    impl: 'Cloudflare Workers (server)',
    target: 'https://http-message-signatures-example.research.cloudflare.com/v0/api/verify',
    keys: 'live',
    opts: { bodyOutcome: [['valid', 'verified'], ['invalid', 'rejected'], ['neutral', 'rejected']] },
  },
  {
    id: 'cf-ts-main',
    label: 'web-bot-auth TS library, main',
    impl: 'web-bot-auth npm library',
    adapter: ['adapters/cloudflare-web-bot-auth.mjs', '8788', '../wba-impls/cloudflare_web-bot-auth/packages/web-bot-auth'],
    target: 'http://127.0.0.1:8788/',
    keys: 'live',
    opts: { skipDirectory: true },
  },
  {
    id: 'cf-ts-0.2.0',
    label: 'web-bot-auth TS library, npm 0.2.0',
    impl: 'web-bot-auth npm library',
    adapter: ['adapters/cloudflare-web-bot-auth.mjs', '8786'],
    target: 'http://127.0.0.1:8786/',
    keys: 'live',
    opts: { skipDirectory: true },
  },
  {
    id: 'cf-ts-0.3.0',
    label: 'web-bot-auth TS library, npm 0.3.0',
    impl: 'web-bot-auth npm library',
    // npm install web-bot-auth@0.3.0 in ../wba-impls/npm-web-bot-auth-0.3.0
    adapter: ['adapters/cloudflare-web-bot-auth.mjs', '8789', '../wba-impls/npm-web-bot-auth-0.3.0/node_modules/web-bot-auth'],
    target: 'http://127.0.0.1:8789/',
    keys: 'live',
    opts: { skipDirectory: true },
  },
  {
    id: 'caddy-local',
    // Every positive case fails here for one known reason (dictionary form, httpsig-go#39),
    // so the matrix shows the legacy-form run instead; this JSON is kept as evidence.
    matrix: false,
    label: 'Cloudflare Caddy plugin example, main 6762be2 code (local)',
    impl: 'Caddy plugin (server)',
    target: 'http://127.0.0.1:9082/',
    keys: 'local',
    opts: { skip: ['S02', 'S09', 'D01', 'D02', 'D03', 'D04', 'D05', 'D06'], skipNote: 'S02: Ed25519 only, as its README states. Others: ' + PREPROVISIONED },
  },
  {
    id: 'caddy-local-legacy',
    label: 'Caddy plugin example (legacy-form mode)',
    impl: 'Caddy plugin (server)',
    target: 'http://127.0.0.1:9082/',
    keys: 'local',
    opts: { legacyAgent: true, skip: ['S02', 'S09', 'D01', 'D02', 'D03', 'D04', 'D05', 'D06'], skipNote: 'S02: Ed25519 only, as its README states. Others: ' + PREPROVISIONED },
  },
  {
    id: 'apache-local',
    label: 'Apache module (demo)',
    impl: 'Apache module (server)',
    target: 'http://127.0.0.1:9081/protected/',
    keys: 'local',
    opts: {},
  },
  {
    id: 'storeware-live',
    label: 'Storeware (production; author\'s own)',
    impl: 'Storeware (server)',
    target: 'https://api.storeware.ai/api/agent-standing/self?livemode=false',
    keys: 'live',
    opts: { identityField: 'statement.identity' },
  },
];
