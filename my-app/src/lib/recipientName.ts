import { createHmac, timingSafeEqual } from 'node:crypto';
import { normalizeHolderName } from '@/lib/holderName';

/**
 * The name Gemini read from an uploaded file, compared with the account that uploaded it.
 *
 * The reading travels through the student's browser between upload and submission, so the server
 * signs it together with the file it was read from. An edited, missing or copied reading fails the
 * check and is reported as "not read", never as a match.
 */

const MIN_SECRET_LENGTH = 32;

const sign = (secret: string, storagePath: string, name: string) =>
  createHmac('sha256', secret).update(JSON.stringify(['recipient', storagePath, name])).digest('base64url');

function secretKey(): string | null {
  const secret = process.env.HOLDER_NAME_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

export interface RecipientReading {
  name: string;
  proof: string;
}

/** Null when Gemini found no name or the feature is not configured. */
export function signRecipient(storagePath: string, name: string): RecipientReading | null {
  const secret = secretKey();
  return secret && normalizeHolderName(name) ? { name, proof: sign(secret, storagePath, name) } : null;
}

/** The name read from this file, or null when there is no reading that the server signed for it. */
export function readRecipient(storagePath: string | null | undefined, reading: unknown): string | null {
  const secret = secretKey();
  const { name, proof } = (reading ?? {}) as Partial<Record<keyof RecipientReading, unknown>>;
  if (!secret || !storagePath || typeof name !== 'string' || typeof proof !== 'string') return null;
  const expected = Buffer.from(sign(secret, storagePath, name));
  const given = Buffer.from(proof);
  return expected.length === given.length && timingSafeEqual(expected, given) ? name : null;
}

const signScore = (secret: string, storagePath: string, value: number) =>
  createHmac('sha256', secret).update(JSON.stringify(['confidence', storagePath, value])).digest('base64url');

export interface ConfidenceReading {
  value: number;
  proof: string;
}

/** Gemini's confidence takes the same way through the browser as the name, so it is signed too. */
export function signConfidence(storagePath: string, value: number | null): ConfidenceReading | null {
  const secret = secretKey();
  return secret && value !== null ? { value, proof: signScore(secret, storagePath, value) } : null;
}

/** The confidence read from this file, or null when there is none that the server signed for it. */
export function readConfidence(storagePath: string, reading: unknown): number | null {
  const secret = secretKey();
  const { value, proof } = (reading ?? {}) as Partial<Record<keyof ConfidenceReading, unknown>>;
  if (!secret || typeof value !== 'number' || typeof proof !== 'string') return null;
  const expected = Buffer.from(signScore(secret, storagePath, value));
  const given = Buffer.from(proof);
  return expected.length === given.length && timingSafeEqual(expected, given) ? value : null;
}

export type NameComparison = 'same' | 'similar' | 'different';

/**
 * "similar" covers a missing middle name, a title or an initial: every part of the shorter name is
 * found in the longer one, and at least one part in full.
 */
export function compareNames(a: string, b: string): NameComparison {
  const [left, right] = [normalizeHolderName(a), normalizeHolderName(b)];
  if (!left || !right) return 'different';
  if (left === right) return 'same';

  const [shorter, longer] = [left.split(' '), right.split(' ')].sort((x, y) => x.length - y.length);
  const unused = [...longer];
  const take = (test: (part: string) => boolean) => {
    const index = unused.findIndex(test);
    if (index >= 0) unused.splice(index, 1);
    return index >= 0;
  };
  const rest = shorter.filter((part) => !(part.length > 1 && take((other) => other === part)));
  const oneInFull = rest.length < shorter.length;
  const initialsFit = rest.every((part) =>
    take((other) => (part.length === 1 || other.length === 1) && part[0] === other[0])
  );
  return oneInFull && initialsFit ? 'similar' : 'different';
}

export interface CertificateName {
  /** Null when no name was read from the file. */
  name: string | null;
  comparison: NameComparison | null;
}

/** What the reviewer is told; null when the feature is not configured. */
export function certificateName(
  storagePath: string | null | undefined,
  reading: unknown,
  accountName: string | null | undefined
): CertificateName | null {
  if (!secretKey()) return null;
  const name = readRecipient(storagePath, reading);
  return { name, comparison: name && accountName?.trim() ? compareNames(name, accountName) : null };
}
