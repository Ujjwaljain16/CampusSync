import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Lets a checker ask "does this credential belong to <name>?" without the credential, the link or
 * the answer containing the name. At approval the name on the account is turned into a keyed code
 * and signed with the credential; a typed name is turned into a code the same way and compared.
 */

const MIN_SECRET_LENGTH = 32;
const MAX_NAME_LENGTH = 120;

/** Accents, case, punctuation and the order of the names do not matter. */
export function normalizeHolderName(name: string): string {
  return name
    .slice(0, MAX_NAME_LENGTH)
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .sort()
    .join(' ');
}

/** Undefined when the feature is not configured or there is no usable name. */
export function holderCode(certificateId: string, name: string | null | undefined): string | undefined {
  const secret = process.env.HOLDER_NAME_SECRET;
  const normalized = normalizeHolderName(name ?? '');
  if (!secret || secret.length < MIN_SECRET_LENGTH || !normalized) return undefined;
  return createHmac('sha256', secret).update(`${certificateId}|${normalized}`).digest('base64url');
}

export type HolderCheck = 'match' | 'no_match' | 'unavailable';

/** `subject` must come from a verified credential. */
export function checkHolderName(subject: Record<string, unknown> | undefined, name: string): HolderCheck {
  const { certificateId, holderCode: signed } = subject ?? {};
  if (typeof certificateId !== 'string' || typeof signed !== 'string') return 'unavailable';
  if (!process.env.HOLDER_NAME_SECRET) return 'unavailable';
  const typed = holderCode(certificateId, name);
  if (!typed) return 'no_match';
  const a = Buffer.from(typed);
  const b = Buffer.from(signed);
  return a.length === b.length && timingSafeEqual(a, b) ? 'match' : 'no_match';
}
