/** `npm run demo`: the whole app on this computer with invented data and no keys or accounts. */
import { spawn } from 'node:child_process';
import { generateKeyPairSync, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { BACKEND_PORT, markReady, startBackend } from './backend.mjs';
import { PEOPLE, createTables } from './data.mjs';

const PORT = process.env.PORT ?? '3100';
const SITE = `http://localhost:${PORT}`;
const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const issuerKey = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
const did = `did:web:localhost%3A${PORT}`;

/** Credentials for the certificates that start as approved, issued by the reviewer. */
async function issueCredentials() {
  const headers = { 'content-type': 'application/json', origin: SITE };
  const login = await fetch(`${SITE}/api/auth/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email: PEOPLE[1].email, password: 'demo' }),
  });
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  for (const { id: certificateId } of createTables().certificates.filter((c) => c.verification_status === 'verified')) {
    const issued = await fetch(`${SITE}/api/certificates/issue`, {
      method: 'POST',
      headers: { ...headers, cookie },
      body: JSON.stringify({ certificateId }),
    });
    if (!issued.ok) throw new Error(`a demo credential was not issued (${issued.status})`);
  }
}

async function whenReady() {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(`${SITE}/login`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error('the app did not start within two minutes');
}

process.env.HOLDER_NAME_SECRET = randomBytes(32).toString('hex');
await startBackend();
const app = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', 'localhost', '-p', PORT], {
  cwd: ROOT,
  stdio: 'inherit',
  env: {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${BACKEND_PORT}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'demo',
    SUPABASE_SERVICE_ROLE_KEY: 'demo',
    NEXT_PUBLIC_SITE_URL: SITE,
    NEXT_PUBLIC_BASE_URL: SITE,
    NEXT_PUBLIC_ISSUER_DID: did,
    NEXT_PUBLIC_ISSUER_VERIFICATION_METHOD: `${did}#keys-1`,
    VC_ISSUER_JWK: JSON.stringify({ ...issuerKey, alg: 'ES256', use: 'sig', kid: 'demo' }),
    // empty values win over a local .env, so the demo never sends mail or calls Gemini
    GEMINI_API_KEY: '',
    SMTP_HOST: '',
    ALERT_WEBHOOK_URL: '',
  },
});
app.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.kill(signal));

await whenReady();
await issueCredentials();
markReady();
console.log(`\nCampusSync demo: ${SITE}\nSign in with any password as:`);
for (const person of PEOPLE) console.log(`  ${person.email.padEnd(24)} ${person.role}${person.approval ? ' (waiting for approval)' : ''}`);
