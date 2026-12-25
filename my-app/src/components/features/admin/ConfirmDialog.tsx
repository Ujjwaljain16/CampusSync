'use client';

import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Dialog } from '@/components/app';
import { messageOf } from './api';

interface NoteField {
  label: string;
  hint?: string;
  /** Shortest accepted text; 0 makes the field optional. */
  minLength: number;
  maxLength: number;
}

interface BodyProps {
  children: ReactNode;
  note?: NoteField;
  confirmLabel: string;
  busyLabel: string;
  danger?: boolean;
  disabled?: boolean;
  /** Throw to keep the dialog open and show why it failed. */
  onConfirm: (note: string) => Promise<void>;
  onClose: () => void;
}

interface ConfirmDialogProps extends BodyProps {
  open: boolean;
  title: string;
}

/** Asks before an action, optionally with a written note, and keeps a failure visible next to the button. */
export function ConfirmDialog({ open, title, ...body }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} title={title} onClose={() => !busy && body.onClose()}>
      <Body {...body} busy={busy} setBusy={setBusy} />
    </Dialog>
  );
}

function Body({
  children,
  note,
  confirmLabel,
  busyLabel,
  danger,
  disabled,
  onConfirm,
  onClose,
  busy,
  setBusy,
}: BodyProps & { busy: boolean; setBusy: (busy: boolean) => void }) {
  const id = useId();
  const [text, setText] = useState('');
  const [tooShort, setTooShort] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || disabled) return;
    if (note && text.trim().length < note.minLength) return setTooShort(true);
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-3">{children}</div>
      {note && (
        <div className="mt-4">
          <label className="cs-label" htmlFor={id}>
            {note.label}
          </label>
          <textarea
            id={id}
            className="cs-input"
            rows={3}
            maxLength={note.maxLength}
            value={text}
            aria-invalid={tooShort}
            aria-describedby={[note.hint && `${id}-hint`, tooShort && `${id}-error`].filter(Boolean).join(' ') || undefined}
            onChange={(e) => {
              setText(e.target.value);
              setTooShort(false);
            }}
          />
          {note.hint && (
            <p id={`${id}-hint`} className="cs-muted mt-1 text-sm">
              {note.hint}
            </p>
          )}
          {tooShort && (
            <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-refused">
              {note.minLength > 1 ? `Write at least ${note.minLength} characters.` : 'Write a reason first.'}
            </p>
          )}
        </div>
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
        <button type="submit" className={`cs-btn ${danger ? 'cs-btn-danger' : 'cs-btn-primary'}`} disabled={busy || disabled}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </form>
  );
}
