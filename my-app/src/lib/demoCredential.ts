import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { verifyCredentialOffline } from '@/lib/offlineVerify/verify.mjs';

export interface DemoFields {
  title: string;
  institution: string;
  dateIssued: string;
}

export const DEMO_FIELDS: DemoFields = {
  title: 'Cloud Computing',
  institution: 'Example University',
  dateIssued: '2026-01-15',
};

const ISSUER = 'did:web:sample.invalid';
const ID = 'urn:uuid:00000000-0000-4000-8000-000000000001';

export interface DemoCredential {
  jws: string;
  jwks: { keys: unknown[] };
}

const claims = (fields: DemoFields) => ({
  vc: {
    id: ID,
    type: ['VerifiableCredential'],
    issuer: ISSUER,
    credentialSubject: { id: 'sample-student', ...fields },
  },
});

/** Signs a sample credential with a key made on the spot; the private half is never kept. */
export async function createDemoCredential(fields: DemoFields = DEMO_FIELDS): Promise<DemoCredential> {
  const { publicKey, privateKey } = await generateKeyPair('ES256');
  const jws = await new SignJWT(claims(fields))
    .setProtectedHeader({ alg: 'ES256', kid: 'sample' })
    .setIssuer(ISSUER)
    .setJti(ID)
    .setIssuedAt()
    .sign(privateKey);
  return { jws, jwks: { keys: [{ ...(await exportJWK(publicKey)), kid: 'sample', alg: 'ES256' }] } };
}

function withFields(jws: string, fields: DemoFields): string {
  const [header, payload, signature] = jws.split('.');
  const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const decoded = JSON.parse(new TextDecoder().decode(bytes));
  Object.assign(decoded.vc.credentialSubject, fields);
  const edited = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(decoded)));
  return `${header}.${btoa(edited).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.${signature}`;
}

/** Puts the edited fields under the original signature and runs the same verifier as /verify. */
export async function checkDemo(credential: DemoCredential, fields: DemoFields): Promise<boolean> {
  const result = await verifyCredentialOffline(withFields(credential.jws, fields), { jwks: credential.jwks as never });
  return result.valid;
}
