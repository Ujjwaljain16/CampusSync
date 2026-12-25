import { apiFetchJson } from '@/lib/apiClient';
import { safeEmail } from '@/lib/privacy/safeUrl';
import type { Candidate } from './types';

export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** The server cannot know whether the message was sent, so the entry only says a draft was opened. */
const logDraft = (studentId: string) =>
  apiFetchJson(
    '/api/recruiter/contacts',
    jsonBody('POST', { studentId, method: 'email', notes: 'Email draft opened from CampusSync' })
  );

const SUBJECT = encodeURIComponent('Opportunity to connect');

/** Opens the mail app for one candidate and adds an entry to the contact log. */
export async function emailCandidate(candidate: Candidate): Promise<void> {
  const email = safeEmail(candidate.email);
  if (!email) return;
  const body = encodeURIComponent(
    `Hi ${candidate.name},\r\n\r\nI found your profile and verified certificates on CampusSync and would like to talk with you about opportunities.\r\n\r\nRegards,`
  );
  window.location.assign(`mailto:${email}?subject=${SUBJECT}&body=${body}`);
  await logDraft(candidate.id);
}

/** One draft for several candidates, in Bcc so that they do not see each other's addresses. */
export async function emailCandidates(candidates: Candidate[]): Promise<{ failed: number }> {
  const reachable = candidates.filter((c) => safeEmail(c.email));
  window.location.assign(`mailto:?bcc=${reachable.map((c) => safeEmail(c.email)).join(',')}&subject=${SUBJECT}`);
  const logged = await Promise.allSettled(reachable.map((c) => logDraft(c.id)));
  return { failed: logged.filter((r) => r.status === 'rejected').length };
}
