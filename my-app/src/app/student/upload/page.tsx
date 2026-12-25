'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { FilePicker } from '@/components/features/student/FilePicker';
import { FilePreview } from '@/components/features/student/FilePreview';
import { ReadFieldsForm, type ReadFields } from '@/components/features/student/ReadFieldsForm';
import { UploadSteps } from '@/components/features/student/UploadSteps';
import { describeUploadError } from '@/components/features/student/uploadErrors';
import { toast } from '@/components/ui/toast';
import { apiFetchJson } from '@/lib/apiClient';
import { logger } from '@/lib/logger';
import { validateUploadFile } from '@/lib/uploadValidation';

const READABLE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];

interface ReadResponse {
  ocr?: Partial<ReadFields>;
  publicUrl?: string;
  /** The name read from the file, signed by the server; handed back unchanged on submission. */
  recipientReading?: unknown;
  confidenceReading?: unknown;
}

function checkFile(file: File): string | null {
  const problem = validateUploadFile(file);
  if (problem) return problem;
  return READABLE_TYPES.includes(file.type) ? null : 'This image type cannot be read. Choose a PDF, PNG, JPEG or WebP file.';
}

export default function StudentUploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [read, setRead] = useState<{ fields: ReadFields; publicUrl: string; recipientReading?: unknown; confidenceReading?: unknown; typed: boolean } | null>(null);
  const [reading, setReading] = useState<false | 'gemini' | 'manual'>(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);
  // Set synchronously, so a double click cannot create two certificates
  const savingRef = useRef(false);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function reset() {
    setFile(null);
    setRead(null);
    setError(null);
    setSubmitted(null);
  }

  function selectFile(next: File) {
    const problem = checkFile(next);
    setRead(null);
    setFile(problem ? null : next);
    setError(problem);
  }

  async function sendFile(mode: 'gemini' | 'manual') {
    if (!file || reading) return;
    setReading(mode);
    setError(null);
    try {
      const body = new FormData();
      body.append('file', file);
      if (mode === 'manual') body.append('mode', 'manual');
      const result = await apiFetchJson<ReadResponse>('/api/certificates/ocr-gemini', { method: 'POST', body });
      if (!result?.ocr || !result.publicUrl) throw new Error('The certificate could not be read. Try again.');
      const { ocr, publicUrl, recipientReading, confidenceReading } = result;
      setRead({
        publicUrl,
        recipientReading,
        confidenceReading,
        typed: mode === 'manual',
        fields: {
          title: ocr.title || '',
          institution: ocr.institution || '',
          date_issued: ocr.date_issued || '',
          description: ocr.description || '',
          recipient: ocr.recipient || '',
          raw_text: ocr.raw_text || '',
          confidence: typeof ocr.confidence === 'number' ? ocr.confidence : null,
        },
      });
    } catch (err) {
      logger.error('Certificate reading failed', err);
      setError(describeUploadError(err, 'The certificate could not be read. Try again.'));
    } finally {
      setReading(false);
    }
  }

  async function submit() {
    if (!read || savingRef.current) return;
    const { fields, publicUrl, recipientReading, confidenceReading } = read;
    const missing = [
      !fields.title.trim() && 'the certificate title',
      !fields.institution.trim() && 'who awarded it',
      !fields.date_issued && 'the date on the certificate',
    ].filter(Boolean);
    if (missing.length > 0) {
      setError(`Enter ${missing.join(' and ')} before submitting.`);
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError(null);
    try {
      const result = await apiFetchJson<{ status?: string }>('/api/certificates/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicUrl, recipientReading, confidenceReading, ocr: { ...fields, confidence: undefined } }),
      });
      if (result?.status !== 'created') throw new Error('The server gave an unexpected answer. Check your certificates before trying again.');
      reset();
      setSubmitted(fields.title);
      toast.success('Submitted for review');
    } catch (err) {
      logger.error('Certificate submission failed', err);
      setError(describeUploadError(err, 'The certificate was not submitted. Try again.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  const step = submitted !== null ? 3 : saving ? 2 : read ? 1 : 0;

  return (
    <AppShell
      role="student"
      title="Upload a certificate"
      description="A faculty member reviews every certificate before it is verified."
    >
      <UploadSteps current={step} />

      {submitted !== null ? (
        <div role="status" className="cs-sheet p-6 sm:p-8">
          <h2 className="cs-h2">Submitted for review</h2>
          <p className="mt-2 max-w-xl break-words">
            {submitted} is waiting for a faculty member. You will find the result, and the signed credential if it is
            approved, on your certificates page.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/student/dashboard" className="cs-btn cs-btn-primary">
              Go to your certificates
            </Link>
            <button type="button" onClick={reset} className="cs-btn cs-btn-quiet">
              Upload another
            </button>
          </div>
        </div>
      ) : (
        <div className={file ? 'grid items-start gap-6 lg:grid-cols-2' : 'max-w-2xl'}>
          <div className="cs-sheet min-w-0 p-5 sm:p-7 lg:order-2">
            {read ? (
              <ReadFieldsForm
                fields={read.fields}
                typed={read.typed}
                saving={saving}
                error={error}
                onChange={(fields) => setRead({ ...read, fields })}
                onSubmit={() => void submit()}
                onRestart={reset}
              />
            ) : (
              <div className="space-y-5">
                <FilePicker file={file} disabled={!!reading} onSelect={selectFile} />
                <p className="cs-note">
                  Google Gemini can read the title, issuer, date and description for you, and you correct them after. Or
                  type them yourself, and your file is not sent to Google.
                </p>
                {error && (
                  <p role="alert" className="cs-note cs-note-bad">
                    {error}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void sendFile('gemini')} disabled={!file || !!reading} className="cs-btn cs-btn-primary">
                    {reading === 'gemini' ? 'Reading…' : 'Send to Gemini and read'}
                  </button>
                  <button type="button" onClick={() => void sendFile('manual')} disabled={!file || !!reading} className="cs-btn cs-btn-quiet">
                    {reading === 'manual' ? 'Uploading…' : 'Type the fields myself'}
                  </button>
                </div>
                <p role="status" className="cs-muted text-sm">
                  {reading === 'gemini' && 'Gemini is reading your certificate. Keep this page open.'}
                </p>
              </div>
            )}
          </div>
          {file && previewUrl && (
            <div className="min-w-0 lg:sticky lg:top-6">
              <FilePreview url={previewUrl} type={file.type} name={file.name} />
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
