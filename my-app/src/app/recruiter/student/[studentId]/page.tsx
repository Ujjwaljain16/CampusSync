'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate } from '@/components/features/faculty/api';
import { emailCandidate } from '@/components/features/recruiter/contact';
import { studies, type Candidate } from '@/components/features/recruiter/types';
import { toast } from '@/components/ui/toast';
import { ApiError, apiFetch, apiFetchJson } from '@/lib/apiClient';
import { logger } from '@/lib/logger';
import { safeEmail, safeHttpUrl } from '@/lib/privacy/safeUrl';

function describe(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 404) return 'This student was not found, or belongs to an organization that has not approved you.';
    if (e.status === 401 || e.status === 403) return 'You do not have access to this student.';
    if (e.status === 429) return 'Too many requests. Wait a minute and try again.';
  }
  return 'The candidate could not be loaded. Try again.';
}

export default function StudentDetailPage() {
  const { studentId } = useParams<{ studentId: string }>();
  const router = useRouter();
  const [student, setStudent] = useState<Candidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'email' | 'export' | null>(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setError(null);
      try {
        const data = await apiFetchJson<Candidate>(`/api/recruiter/student/${encodeURIComponent(studentId)}`, { signal });
        if (!signal?.aborted) setStudent(data);
      } catch (e) {
        if (!signal?.aborted) setError(describe(e));
      }
    },
    [studentId]
  );

  useEffect(() => {
    if (!studentId) return;
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [studentId, load]);

  // Going back in history restores the search; a page opened in its own tab has nothing to go back to.
  const back = () => (window.history.length > 1 ? router.back() : router.push('/recruiter/dashboard'));
  const backButton = (
    <button type="button" className="cs-btn cs-btn-quiet" onClick={back}>
      Back to candidates
    </button>
  );

  if (!student) {
    return (
      <AppShell role="recruiter" title="Candidate" actions={backButton}>
        {error ? (
          <div role="alert" className="cs-note cs-note-bad">
            <p>{error}</p>
            <button type="button" className="cs-btn cs-btn-quiet cs-btn-small mt-3" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : (
          <p role="status" className="cs-muted">Loading the candidate</p>
        )}
      </AppShell>
    );
  }

  const email = student.contact_shared ? safeEmail(student.email) : null;
  const links = (
    [
      ['LinkedIn', student.linkedin],
      ['GitHub', student.github],
      ['Website', student.portfolio],
    ] as const
  ).flatMap(([label, href]) => {
    const safe = safeHttpUrl(href);
    return safe ? [{ label, href: safe }] : [];
  });
  const publicPortfolio = safeHttpUrl(student.portfolio_url);

  // Made on the server, which enforces who may export and what is included.
  const exportProfile = async () => {
    setBusy('export');
    setActionError(null);
    try {
      const res = await apiFetch('/api/portfolio/export-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: student.id, includePersonalInfo: student.contact_shared }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => null)) as { error?: unknown } | null;
        setActionError(`The profile was not exported. ${typeof json?.error === 'string' ? json.error : 'Try again.'}`);
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(student.name || 'student').replace(/[^\w-]+/g, '_')}_profile.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      logger.error('Failed to export PDF', e);
      setActionError('The profile was not exported. Try again.');
    } finally {
      setBusy(null);
    }
  };

  const writeEmail = async () => {
    setBusy('email');
    setActionError(null);
    try {
      await emailCandidate(student);
      toast.success('Contact logged', `An email draft to ${student.name} was opened.`);
    } catch (e) {
      logger.error('Failed to log contact from student page', e);
      setActionError('The email draft was opened, but the contact was not added to your log.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <AppShell
      role="recruiter"
      title={student.name}
      description={studies(student)}
      actions={
        <>
          {backButton}
          {student.contact_shared && (
            <button type="button" className="cs-btn cs-btn-quiet" disabled={busy !== null} onClick={() => void exportProfile()}>
              {busy === 'export' ? 'Exporting' : 'Export profile as PDF'}
            </button>
          )}
          {email && (
            <button type="button" className="cs-btn cs-btn-primary" disabled={busy !== null} onClick={() => void writeEmail()}>
              Write an email
            </button>
          )}
        </>
      }
    >
      {actionError && <p role="alert" className="cs-note cs-note-bad mb-6">{actionError}</p>}

      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section aria-labelledby="certificates">
          <h2 id="certificates" className="cs-h2">Verified certificates ({student.verified_count})</h2>
          <p className="cs-muted mt-1 mb-4">Each one was approved by a reviewer of the student&apos;s organization.</p>
          {student.certifications.length === 0 ? (
            <p className="cs-sheet p-6">This student has no verified certificates yet.</p>
          ) : (
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table">
                <thead>
                  <tr>
                    <th scope="col">Certificate</th>
                    <th scope="col">Issued</th>
                    <th scope="col">State</th>
                  </tr>
                </thead>
                <tbody>
                  {student.certifications.map((cert) => (
                    <tr key={cert.id}>
                      <td>
                        <span className="block font-semibold">{cert.title}</span>
                        <span className="cs-muted text-sm">{cert.institution || 'Institution not given'}</span>
                      </td>
                      <td className="whitespace-nowrap">{formatDate(cert.date_issued, 'Not given')}</td>
                      <td><StatusBadge status="verified" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {publicPortfolio && (
            <p className="mt-4">
              <a href={publicPortfolio} target="_blank" rel="noopener noreferrer" className="cs-link">
                Open the student&apos;s public portfolio
              </a>
            </p>
          )}
        </section>

        <aside className="space-y-6">
          <section aria-labelledby="contact" className="cs-sheet p-5">
            <h2 id="contact" className="cs-h2">Contact</h2>
            {student.contact_shared ? (
              <dl className="mt-3 space-y-3">
                <Fact label="Email">{email ?? 'Not given'}</Fact>
                {student.phone && <Fact label="Phone">{student.phone}</Fact>}
                {links.map((link) => (
                  <Fact key={link.label} label={link.label}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer" className="cs-link">{link.href}</a>
                  </Fact>
                ))}
              </dl>
            ) : (
              <p className="mt-2">
                This student has not shared contact details with recruiters, so there is no email, phone, GPA or profile export.
              </p>
            )}
          </section>

          <section aria-labelledby="about">
            <h2 id="about" className="cs-h2">About</h2>
            <dl className="mt-3 space-y-3">
              <Fact label="University">{student.university ?? 'Not given'}</Fact>
              <Fact label="Major">{student.major ?? 'Not given'}</Fact>
              <Fact label="Graduation year">{student.graduation_year ?? 'Not given'}</Fact>
              {student.location && <Fact label="Location">{student.location}</Fact>}
              {student.contact_shared && typeof student.gpa === 'number' && <Fact label="GPA, given by the student">{student.gpa}</Fact>}
              {student.skills.length > 0 && <Fact label="Topics named in the certificate titles">{student.skills.join(', ')}</Fact>}
            </dl>
          </section>
        </aside>
      </div>
    </AppShell>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="cs-muted text-sm">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
