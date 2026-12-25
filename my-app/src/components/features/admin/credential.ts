import { credentialIdCandidates } from '@/lib/vcId';
import { request } from './api';

export interface CredentialAnswer {
  valid: boolean;
  revoked?: boolean;
  reason?: string;
  credentialId?: string;
  issuer?: string;
  issuedAt?: string;
  expiresAt?: string;
  credentialSubject?: Record<string, unknown>;
  revokedAt?: string | null;
  revokedReason?: string | null;
}

/** Accepts a credential id or a verification link. Returns the spellings the id may be stored under. */
export function readCredentialId(input: string): string[] {
  const text = input.trim();
  const query = text.indexOf('?');
  return credentialIdCandidates(query === -1 ? text : new URLSearchParams(text.slice(query)).get('id'));
}

/** The check only answers for the exact spelling that was signed, so the other one is tried when the first is unknown. */
export async function checkCredential(ids: string[]): Promise<{ id: string; answer: CredentialAnswer }> {
  let last: { id: string; answer: CredentialAnswer } | null = null;
  for (const id of ids) {
    const answer = await request<CredentialAnswer>(`/api/vcs/verify?vcId=${encodeURIComponent(id)}`);
    if (answer.reason !== 'unknown_credential' && answer.reason !== 'id_mismatch') return { id, answer };
    last ??= { id, answer };
  }
  if (!last) throw new Error('Enter a credential id first.');
  return last;
}

const PROBLEMS: Record<string, string> = {
  unknown_credential: 'No credential with this id was issued here. Check that the id or link is complete.',
  id_mismatch: 'The stored credential was signed for a different id.',
  expired: 'The credential has expired.',
  inactive: 'The credential is not active.',
  verifier_misconfigured: 'The issuer keys are not set up on this server, so the signature could not be checked.',
  revocation_check_failed: 'The server could not look up the state of this credential. Try again in a moment.',
};

export const problemText = (reason?: string) => PROBLEMS[reason ?? ''] ?? 'The signature of this credential could not be verified.';

export const canRevoke = (a: CredentialAnswer) =>
  !a.revoked && a.reason !== 'unknown_credential' && a.reason !== 'revocation_check_failed';
