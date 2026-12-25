'use client';

import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { AppShell, Seal, StatusBadge } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { ConfirmDialog } from '@/components/features/admin/ConfirmDialog';
import {
  canRevoke,
  checkCredential,
  problemText,
  readCredentialId,
  type CredentialAnswer,
} from '@/components/features/admin/credential';
import { useAdminSession } from '@/components/features/admin/useAdminSession';
import { toast } from '@/components/ui/toast';

const text = (value: unknown) => (typeof value === 'string' && value ? value : 'Not given');

export default function CredentialsPage() {
  const { shell } = useAdminSession();
  const [input, setInput] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<{ id: string; answer: CredentialAnswer } | null>(null);
  const [revoking, setRevoking] = useState(false);
  const latest = useRef(0);

  async function look(ids: string[]) {
    const call = ++latest.current;
    setChecking(true);
    setError(null);
    try {
      const result = await checkCredential(ids);
      if (call === latest.current) setFound(result);
    } catch (e) {
      if (call === latest.current) setError(messageOf(e));
    } finally {
      if (call === latest.current) setChecking(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setFound(null);
    const ids = readCredentialId(input);
    if (ids.length === 0) {
      setError('This is not a credential id or a verification link. An id looks like urn:uuid:1b4e28ba-2fa1-11d2-883f-0016d3cca427.');
      return;
    }
    void look(ids);
  }

  async function revoke(reason: string) {
    if (!found) return;
    await request('/api/vcs/revoke', 'POST', { credentialId: found.id, reason });
    toast.success('Credential revoked');
    setRevoking(false);
    setFound({ id: found.id, answer: { ...found.answer, valid: false, revoked: true, reason: 'revoked', revokedReason: reason } });
    void look([found.id]);
  }

  const subject = found?.answer.credentialSubject;

  return (
    <AppShell role={shell} title="Credentials" description="Look up one signed credential and revoke it if it should no longer count.">
      <form onSubmit={submit} noValidate className="max-w-3xl">
        <label htmlFor="credential" className="cs-label">
          Credential id or verification link
        </label>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input
            id="credential"
            className="cs-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            aria-describedby="credential-hint"
          />
          <button type="submit" className="cs-btn cs-btn-primary shrink-0" disabled={checking}>
            {checking ? 'Looking up…' : 'Look up credential'}
          </button>
        </div>
        <p id="credential-hint" className="cs-muted mt-2 text-sm">
          The student has the link on their certificates page. The id is also in the downloaded credential file.
        </p>
      </form>

      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-6 max-w-3xl break-words">
          {error}
        </p>
      )}

      <div aria-live="polite" className="mt-6 max-w-3xl">
        {found && (
          <section aria-label="Credential" className="cs-sheet p-5 sm:p-6">
            <div className="flex items-start justify-between gap-5">
              <div className="min-w-0">
                {found.answer.revoked && <StatusBadge status="revoked" />}
                {found.answer.valid && <StatusBadge status="verified" />}
                <h2 className="cs-h2 mt-2 break-words">
                  {subject ? text(subject.title) : found.answer.reason === 'unknown_credential' ? 'Credential not found' : 'Credential not verified'}
                </h2>
                {found.answer.valid && <p className="mt-1">Signed here, unaltered and not revoked.</p>}
                {!found.answer.valid && !found.answer.revoked && <p className="mt-1">{problemText(found.answer.reason)}</p>}
              </div>
              {subject && <Seal seed={found.id} size={84} broken={!found.answer.valid} className="shrink-0" />}
            </div>

            {(subject || found.answer.revoked) && (
              <dl className="mt-5 grid gap-x-6 gap-y-1 border-t border-rule pt-4 sm:grid-cols-[max-content_1fr] sm:gap-y-2">
                {(
                  [
                    ...(subject
                      ? [
                          ['Awarded by', text(subject.institution)],
                          ['Date on certificate', formatDate(typeof subject.dateIssued === 'string' ? subject.dateIssued : null, 'Not given')],
                          ['Signed on', formatDate(found.answer.issuedAt)],
                        ]
                      : []),
                    ...(found.answer.revoked
                      ? [
                          ['Revoked on', formatDate(found.answer.revokedAt)],
                          ['Reason', found.answer.revokedReason || 'Not given'],
                        ]
                      : []),
                    ['Credential id', found.id],
                  ] as Array<[string, string]>
                ).map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="cs-muted">{label}</dt>
                    <dd className="mb-2 break-words font-semibold sm:mb-0">{value}</dd>
                  </div>
                ))}
              </dl>
            )}

            {found.answer.reason !== 'unknown_credential' && (
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                {canRevoke(found.answer) && (
                  <button type="button" className="cs-btn cs-btn-danger" onClick={() => setRevoking(true)}>
                    Revoke credential
                  </button>
                )}
                <Link href={`/verify?id=${encodeURIComponent(found.id)}`} className="cs-link" target="_blank">
                  Open the public check
                </Link>
              </div>
            )}
          </section>
        )}
      </div>

      <ConfirmDialog
        open={revoking}
        title="Revoke this credential?"
        confirmLabel="Revoke credential"
        busyLabel="Revoking…"
        danger
        note={{
          label: 'Reason',
          hint: 'The public check returns this text, so leave out personal details.',
          minLength: 1,
          maxLength: 500,
        }}
        onConfirm={revoke}
        onClose={() => setRevoking(false)}
      >
        <p>
          From now on the public check reports {subject ? <strong className="break-words">{text(subject.title)}</strong> : 'this credential'} as
          revoked. This cannot be undone.
        </p>
        <p>
          The student cannot issue a replacement. The certificate itself stays marked as verified and recruiters still see it. If it should not
          count either, ask a faculty member to revert its approval instead.
        </p>
      </ConfirmDialog>
    </AppShell>
  );
}
