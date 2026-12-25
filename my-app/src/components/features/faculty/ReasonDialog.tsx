'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@/components/app';

interface ReasonDialogProps extends ReasonFormProps {
  open: boolean;
  title: string;
}

interface ReasonFormProps {
  children: ReactNode;
  label: string;
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  error?: string | null;
  onSubmit: (reason: string) => void;
  onClose: () => void;
}

/** Asks for a written reason before a decision. The dialog drops its content when closed, so each opening starts empty. */
export function ReasonDialog({ open, title, ...form }: ReasonDialogProps) {
  return (
    <Dialog open={open} title={title} onClose={() => !form.busy && form.onClose()}>
      <ReasonForm {...form} />
    </Dialog>
  );
}

function ReasonForm({ children, label, submitLabel, busyLabel, busy, error, onSubmit, onClose }: ReasonFormProps) {
  const id = useId();
  const [reason, setReason] = useState('');
  const [missing, setMissing] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!reason.trim()) return setMissing(true);
    onSubmit(reason.trim());
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="mb-4 space-y-2">{children}</div>
      <label className="cs-label" htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        className="cs-input"
        rows={4}
        maxLength={1000}
        value={reason}
        autoFocus
        aria-invalid={missing}
        aria-describedby={missing ? `${id}-error` : undefined}
        onChange={(e) => {
          setReason(e.target.value);
          setMissing(false);
        }}
      />
      {missing && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-refused">
          Write a reason first.
        </p>
      )}
      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-4">
          {error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button type="submit" className="cs-btn cs-btn-danger" disabled={busy}>
          {busy ? busyLabel : submitLabel}
        </button>
      </div>
    </form>
  );
}
