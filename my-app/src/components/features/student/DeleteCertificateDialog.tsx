'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/components/app';
import { apiFetchJson } from '@/lib/apiClient';

interface DeleteCertificateDialogProps {
  certificate: { id: string; title: string } | null;
  onClose: () => void;
  onDeleted: (id: string) => void;
}

export function DeleteCertificateDialog({ certificate, onClose, onDeleted }: DeleteCertificateDialogProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const certificateId = certificate?.id;

  useEffect(() => setError(null), [certificateId]);

  async function confirm() {
    if (!certificateId || deleting) return;
    setDeleting(true);
    setError(null);
    try {
      await apiFetchJson('/api/certificates/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ certificateId }),
      });
      onDeleted(certificateId);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Try again.');
    } finally {
      setDeleting(false);
    }
  }

  const close = () => {
    if (!deleting) onClose();
  };

  return (
    <Dialog
      open={certificate !== null}
      title="Delete this certificate?"
      onClose={close}
      footer={
        <>
          <button type="button" className="cs-btn cs-btn-quiet" onClick={close} disabled={deleting}>
            Keep certificate
          </button>
          <button type="button" className="cs-btn cs-btn-danger" onClick={() => void confirm()} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete certificate'}
          </button>
        </>
      }
    >
      <p>
        <strong className="break-words">{certificate?.title || 'Untitled certificate'}</strong> and its file will be removed. Deleting also
        revokes any credential issued for it. This cannot be undone.
      </p>
      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-4">
          The certificate was not deleted. {error}
        </p>
      )}
    </Dialog>
  );
}
