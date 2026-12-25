'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PrintableCertificate, type SignedFields } from '@/components/features/student/PrintableCertificate';
import { verificationUrl } from '@/components/features/student/format';
import type { StudentCertificate, StudentProfile } from '@/components/features/student/types';
import { apiFetchJson } from '@/lib/apiClient';

interface PublicAnswer {
  valid: boolean;
  revoked?: boolean;
  issuer?: string;
  issuedAt?: string;
  credentialSubject?: Record<string, unknown>;
}

interface Loaded {
  credentialId: string;
  signed: SignedFields;
  /** The account name, when a checker who types it will get a yes. */
  confirmedName: string | null;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

async function load(certificateId: string): Promise<Loaded> {
  const mine = await apiFetchJson<StudentCertificate[]>('/api/certificates/mine');
  const credential = mine.find((c) => c.id === certificateId)?.credential;
  if (!credential) throw new Error('This certificate has no valid credential to print.');

  // Printed from what the public check answers, so the paper and the scanned page say the same.
  const answer = await apiFetchJson<PublicAnswer>(`/api/vcs/verify?vcId=${encodeURIComponent(credential.id)}`);
  if (!answer.valid) {
    throw new Error(answer.revoked ? 'This credential was revoked, so it cannot be printed.' : 'The public check does not accept this credential, so it cannot be printed.');
  }
  const subject = answer.credentialSubject ?? {};
  return {
    credentialId: credential.id,
    signed: {
      title: text(subject.title),
      institution: text(subject.institution),
      dateIssued: text(subject.dateIssued),
      issuer: answer.issuer ?? '',
      issuedAt: answer.issuedAt ?? '',
    },
    confirmedName: await confirmedName(credential.id),
  };
}

async function confirmedName(vcId: string): Promise<string | null> {
  try {
    const profile = await apiFetchJson<StudentProfile>('/api/profile/complete');
    const name = profile.full_name?.trim();
    if (!name) return null;
    const { result } = await apiFetchJson<{ result: string }>('/api/vcs/check-name', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vcId, name }),
    });
    return result === 'match' ? name : null;
  } catch {
    return null;
  }
}

export default function PrintCertificatePage() {
  const { id } = useParams<{ id: string }>();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [withName, setWithName] = useState(true);

  useEffect(() => {
    let current = true;
    load(id).then(
      (value) => current && setLoaded(value),
      (e) => current && setError(e instanceof Error ? e.message : 'The certificate could not be loaded.')
    );
    return () => {
      current = false;
    };
  }, [id]);

  return (
    <div className="cs-page cs-print-page">
      <header className="cs-wrap flex flex-wrap items-end justify-between gap-4 py-6 print:hidden">
        <div>
          <Link href="/student/dashboard" className="cs-link">
            Back to your certificates
          </Link>
          <h1 className="cs-h1 mt-2">Print certificate</h1>
          <p className="cs-muted mt-1 max-w-2xl">
            To get a PDF, choose “Save as PDF” in the print window. Whoever scans the code opens the live check.
          </p>
        </div>
        {loaded && (
          <div className="flex flex-wrap items-center gap-4">
            {loaded.confirmedName && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
                <input type="checkbox" className="size-4 accent-action" checked={withName} onChange={(e) => setWithName(e.target.checked)} />
                Show my name
              </label>
            )}
            <button type="button" className="cs-btn cs-btn-primary" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
        )}
      </header>
      <main className="cs-wrap pb-12 print:p-0">
        {error && (
          <p role="alert" className="cs-note cs-note-bad print:hidden">
            {error}
          </p>
        )}
        {!loaded && !error && <p role="status">Loading your certificate…</p>}
        {loaded && (
          <PrintableCertificate
            credentialId={loaded.credentialId}
            signed={loaded.signed}
            name={withName ? loaded.confirmedName : null}
            nameCanBeChecked={loaded.confirmedName !== null}
            url={verificationUrl(loaded.credentialId)}
          />
        )}
      </main>
    </div>
  );
}
