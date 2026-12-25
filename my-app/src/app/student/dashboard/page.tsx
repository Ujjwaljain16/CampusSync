'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell, StatusBadge } from '@/components/app';
import { CertificateFileLink } from '@/components/CertificateFileLink';
import { CredentialDialog, fetchCredential } from '@/components/features/student/CredentialDialog';
import { DeleteCertificateDialog } from '@/components/features/student/DeleteCertificateDialog';
import { ProfileSection } from '@/components/features/student/ProfileSection';
import { formatDate } from '@/components/features/student/format';
import type { StudentCertificate } from '@/components/features/student/types';
import { toast } from '@/components/ui/toast';
import { apiFetchJson } from '@/lib/apiClient';

const time = (value: string) => new Date(value).getTime() || 0;

function summary(rows: StudentCertificate[]): string {
  const count = (status: StudentCertificate['verification_status']) => rows.filter((r) => r.verification_status === status).length;
  const parts = [
    [count('verified'), 'verified'],
    [count('pending'), 'waiting for review'],
    [count('rejected'), 'rejected'],
  ] as const;
  return parts
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(', ');
}

export default function StudentDashboard() {
  const [rows, setRows] = useState<StudentCertificate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issuing, setIssuing] = useState<string | null>(null);
  const [viewing, setViewing] = useState<StudentCertificate | null>(null);
  const [toDelete, setToDelete] = useState<StudentCertificate | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const list = await apiFetchJson<StudentCertificate[]>('/api/certificates/mine');
      setRows([...(Array.isArray(list) ? list : [])].sort((a, b) => time(b.created_at) - time(a.created_at)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unexpected error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function issue(row: StudentCertificate) {
    setIssuing(row.id);
    setIssueError(null);
    try {
      await fetchCredential(row.id);
      toast.success('Credential issued', row.title);
      await load();
    } catch (e) {
      setIssueError(`The credential for "${row.title}" was not issued. ${e instanceof Error ? e.message : 'Try again.'}`);
    } finally {
      setIssuing(null);
    }
  }

  function onDeleted(id: string) {
    setRows((prev) => prev?.filter((r) => r.id !== id) ?? prev);
    setToDelete(null);
    toast.success('Certificate deleted');
  }

  return (
    <AppShell
      role="student"
      title="Your certificates"
      description={rows && rows.length > 0 ? summary(rows) : undefined}
      actions={
        rows?.length === 0 ? undefined : (
          <Link href="/student/upload" className="cs-btn cs-btn-primary">
            Upload certificate
          </Link>
        )
      }
    >
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          Your certificates could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {issueError && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          {issueError}
        </p>
      )}

      {rows === null && !error && <p role="status">Loading your certificates…</p>}

      {rows?.length === 0 && (
        <div className="cs-sheet p-6 sm:p-8">
          <h2 className="cs-h2">Upload your first certificate</h2>
          <p className="cs-muted mt-2 max-w-xl">
            A faculty member at your organization compares it with the original. Once it is approved, you get a signed
            credential here that anyone can check without an account.
          </p>
          <Link href="/student/upload" className="cs-btn cs-btn-primary mt-5">
            Upload certificate
          </Link>
        </div>
      )}

      {rows && rows.length > 0 && (
        <div className="cs-sheet overflow-x-auto">
          <table className="cs-table max-md:block" aria-label="Your certificates">
            <thead className="max-md:hidden">
              <tr>
                <th scope="col">Certificate</th>
                <th scope="col">Date on certificate</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {rows.map((row) => (
                <tr key={row.id} className="max-md:block max-md:border-b max-md:border-rule max-md:py-3 max-md:last:border-b-0">
                  <td className="max-md:block max-md:border-b-0 max-md:py-1 md:w-2/5">
                    <p className="break-words font-semibold">{row.title || 'Untitled certificate'}</p>
                    {row.institution && <p className="cs-muted break-words">{row.institution}</p>}
                    {row.verification_status === 'rejected' && (
                      <div className="mt-2 text-sm">
                        <p className="break-words">
                          {row.rejection_reason ? (
                            <>
                              <span className="font-semibold">Reason:</span> {row.rejection_reason}
                            </>
                          ) : (
                            'The reviewer gave no reason.'
                          )}
                        </p>
                        <Link href="/student/upload" className="cs-link mt-1 inline-block">
                          Upload a corrected certificate
                        </Link>
                      </div>
                    )}
                  </td>
                  <td className="max-md:block max-md:border-b-0 max-md:py-1 md:whitespace-nowrap">
                    <span className="cs-muted md:hidden">Date on certificate: </span>
                    {formatDate(row.date_issued)}
                  </td>
                  <td className="max-md:block max-md:border-b-0 max-md:py-1">
                    <StatusBadge status={row.credential_revoked ? 'revoked' : row.verification_status} />
                    {row.credential_revoked && (
                      <p className="mt-1 text-sm">The credential was withdrawn. Ask a faculty member why.</p>
                    )}
                    {row.verification_status === 'pending' && (
                      <p className="cs-muted mt-1 text-sm">Submitted {formatDate(row.created_at)}</p>
                    )}
                  </td>
                  <td className="max-md:block max-md:border-b-0 max-md:py-1">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      {row.verification_status === 'verified' && row.credential && (
                        <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" onClick={() => setViewing(row)}>
                          View credential
                        </button>
                      )}
                      {row.verification_status === 'verified' && !row.credential && !row.credential_revoked && (
                        <button
                          type="button"
                          className="cs-btn cs-btn-quiet cs-btn-small"
                          disabled={issuing !== null}
                          onClick={() => void issue(row)}
                        >
                          {issuing === row.id ? 'Issuing…' : 'Issue credential'}
                        </button>
                      )}
                      {row.file_url && (
                        <CertificateFileLink certificateId={row.id} className="cs-link py-1 text-sm">
                          Open file
                        </CertificateFileLink>
                      )}
                      {row.verification_status !== 'verified' && (
                        <button
                          type="button"
                          className="cs-link py-1 text-sm"
                          aria-label={`Delete ${row.title || 'untitled certificate'}`}
                          onClick={() => setToDelete(row)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ProfileSection />

      <CredentialDialog certificate={viewing} onClose={() => setViewing(null)} />
      <DeleteCertificateDialog certificate={toDelete} onClose={() => setToDelete(null)} onDeleted={onDeleted} />
    </AppShell>
  );
}
