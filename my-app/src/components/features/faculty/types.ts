export interface PendingCertificate {
  id: string;
  title: string;
  institution: string | null;
  date_issued: string | null;
  description?: string | null;
  file_url?: string | null;
  student_id: string;
  /** Name and email of the uploading account; null when it has none. */
  student_name: string | null;
  student_email: string | null;
  /** Whether approving will let employers check a typed name. */
  name_check: boolean;
  /** The name Gemini read from the file; null when the server cannot check it, absent on older answers. */
  certificate_name?: { name: string | null; comparison: 'same' | 'similar' | 'different' | null } | null;
  created_at: string;
  confidence_score?: number | string | null;
}

export type Issuance = { ok: true; reused: boolean; credentialId: string } | { ok: false; error: string };

export interface BatchResponse {
  status: 'verified' | 'rejected';
  total: number;
  succeeded: number;
  failed: number;
  issuanceFailed: number;
  results: Array<{ id: string; ok: boolean; status?: string; error?: string; issuance?: Issuance }>;
}

/** A certificate named in a result list, after it may have left the queue. */
export interface ResultItem {
  id: string;
  title: string;
  error: string;
}

export const MAX_BATCH = 100;

/** Gemini's confidence as 0..1, or null when none was stored. */
export function confidenceOf(cert: PendingCertificate): number | null {
  const raw = cert.confidence_score;
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function confidenceText(cert: PendingCertificate): string {
  const score = confidenceOf(cert);
  return score === null ? 'Not given' : `${Math.round(score * 100)}%`;
}

export const plural = (n: number, noun = 'certificate') => `${n} ${noun}${n === 1 ? '' : 's'}`;
