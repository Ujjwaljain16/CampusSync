'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Dialog, Seal } from '@/components/app';
import { apiFetchJson } from '@/lib/apiClient';
import { CopyField } from './CopyField';
import { credentialFileName, formatDate, verificationUrl } from './format';
import { linkedInUrl } from './linkedIn';
import type { StudentCertificate } from './types';

interface IssuedCredential {
  proof?: { jws?: string };
  reused?: boolean;
  [key: string]: unknown;
}

/** Returns the signed credential of a verified certificate; the server signs one only when there is none yet. */
export async function fetchCredential(certificateId: string): Promise<Record<string, unknown>> {
  const issued = await apiFetchJson<IssuedCredential>('/api/certificates/issue', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ certificateId }),
  });
  if (!issued?.proof?.jws) throw new Error('The server did not return a signed credential.');
  const credential = { ...issued };
  delete credential.reused;
  return credential;
}

function saveAsFile(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CredentialDialog({ certificate, onClose }: { certificate: StudentCertificate | null; onClose: () => void }) {
  const [downloading, setDownloading] = useState(false);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const certificateId = certificate?.id;

  useEffect(() => setMessage(null), [certificateId]);

  async function download() {
    if (!certificate || downloading) return;
    setDownloading(true);
    setMessage(null);
    try {
      const credential = await fetchCredential(certificate.id);
      saveAsFile(credentialFileName(certificate.title), JSON.stringify(credential, null, 2));
      setMessage({ bad: false, text: 'Credential downloaded.' });
    } catch (e) {
      setMessage({ bad: true, text: `The credential was not downloaded. ${e instanceof Error ? e.message : 'Try again.'}` });
    } finally {
      setDownloading(false);
    }
  }

  const credential = certificate?.credential;
  const url = credential ? verificationUrl(credential.id) : '';

  return (
    <Dialog
      open={Boolean(certificate && credential)}
      title="Your signed credential"
      onClose={onClose}
      footer={
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onClose}>
          Close
        </button>
      }
    >
      {certificate && credential && (
        <div className="space-y-5">
          <div className="flex items-center gap-5 border-y border-rule py-5">
            <Seal seed={credential.id} size={112} className="shrink-0" />
            <div className="min-w-0">
              <p className="break-words text-lg font-bold">{certificate.title}</p>
              <p className="break-words">{certificate.institution}</p>
              <p className="cs-muted mt-2 text-sm">Date on certificate: {formatDate(certificate.date_issued)}</p>
              <p className="cs-muted text-sm">Credential signed: {formatDate(credential.issued_at)}</p>
            </div>
          </div>

          <CopyField label="Verification link" value={url} copyLabel="Copy verification link" primary />

          <div className="flex flex-wrap gap-2">
            <Link className="cs-btn cs-btn-quiet" href={`/student/certificate/${certificate.id}`}>
              Print with QR code
            </Link>
            <a className="cs-btn cs-btn-quiet" href={linkedInUrl(certificate, credential.id)} target="_blank" rel="noopener noreferrer">
              Add to LinkedIn
            </a>
            <button type="button" className="cs-btn cs-btn-quiet" disabled={downloading} onClick={() => void download()}>
              {downloading ? 'Downloading…' : 'Download credential file'}
            </button>
            <a className="cs-btn cs-btn-quiet" href={url} target="_blank" rel="noopener noreferrer">
              Open verification page
            </a>
          </div>
          <div aria-live="polite">
            {message && (
              <p role={message.bad ? 'alert' : undefined} className={`cs-note ${message.bad ? 'cs-note-bad' : 'cs-note-good'}`}>
                {message.text}
              </p>
            )}
          </div>

          <div className="cs-muted space-y-2 text-sm">
            <p>
              LinkedIn opens with the title, institution, date and verification link filled in. Nothing is added until you
              save it there.
            </p>
            <p>
              Anyone with the link can see the certificate title, issuer and date. They can type a name and
              get a yes or no, but your name is only shown if your description mentions it.
            </p>
            <p>
              The signed data, in the file and behind the link, also contains the description you submitted and your
              internal account id. The file can be checked on the Verify page.
            </p>
            <p>Only an administrator can delete a verified certificate. Deleting it revokes this credential.</p>
          </div>
        </div>
      )}
    </Dialog>
  );
}
