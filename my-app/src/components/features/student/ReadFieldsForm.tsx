'use client';

import { useId, type FormEvent } from 'react';

export interface ReadFields {
  title: string;
  institution: string;
  date_issued: string;
  description: string;
  recipient: string;
  raw_text: string;
  /** null when Gemini gave no usable number. */
  confidence: number | null;
}

interface ReadFieldsFormProps {
  fields: ReadFields;
  /** The student chose to type the fields, so Gemini never saw the file. */
  typed: boolean;
  saving: boolean;
  error: string | null;
  onChange: (fields: ReadFields) => void;
  onSubmit: () => void;
  onRestart: () => void;
}

export function ReadFieldsForm({ fields, typed, saving, error, onChange, onSubmit, onRestart }: ReadFieldsFormProps) {
  const uid = useId();
  const set = (key: 'title' | 'institution' | 'date_issued' | 'description') => (e: { target: { value: string } }) =>
    onChange({ ...fields, [key]: e.target.value });

  function submit(e: FormEvent) {
    e.preventDefault();
    onSubmit();
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div>
        <h2 className="cs-h2">{typed ? 'Type what the certificate says' : 'Check what was read'}</h2>
        <p className="cs-muted mt-1">
          {typed
            ? 'Copy each field exactly. A faculty member compares them with your original.'
            : 'Compare each field with your original and correct any mistakes.'}
        </p>
      </div>

      {!typed && (
      <dl className="border-y border-rule py-3 text-sm">
        <div className="flex flex-wrap gap-x-2">
          <dt className="cs-muted">Name read from the certificate:</dt>
          <dd className="break-words font-semibold">{fields.recipient || 'Not found'}</dd>
        </div>
        <div className="mt-1 flex flex-wrap gap-x-2">
          <dt className="cs-muted">Gemini&apos;s own confidence:</dt>
          <dd className="font-semibold">{fields.confidence === null ? 'Not given' : `${Math.round(fields.confidence * 100)}%`}</dd>
        </div>
        <p className="cs-muted mt-1">The name is shown so you can spot a wrong file. It is not saved.</p>
      </dl>
      )}

      <div>
        <label htmlFor={`${uid}-title`} className="cs-label">
          Certificate title
        </label>
        <input id={`${uid}-title`} className="cs-input" value={fields.title} onChange={set('title')} required />
      </div>
      <div>
        <label htmlFor={`${uid}-institution`} className="cs-label">
          Awarded by
        </label>
        <input id={`${uid}-institution`} className="cs-input" value={fields.institution} onChange={set('institution')} required />
      </div>
      <div>
        <label htmlFor={`${uid}-date`} className="cs-label">
          Date on certificate
        </label>
        <input
          id={`${uid}-date`}
          type="date"
          className="cs-input sm:max-w-56"
          value={fields.date_issued}
          onChange={set('date_issued')}
          required
          aria-describedby={fields.date_issued ? undefined : `${uid}-date-hint`}
        />
        {!fields.date_issued && (
          <p id={`${uid}-date-hint`} className="mt-1.5 text-sm text-waiting">
            Enter the date yourself. It could not be read from the file.
          </p>
        )}
      </div>
      <div>
        <label htmlFor={`${uid}-description`} className="cs-label">
          Description (optional)
        </label>
        <textarea
          id={`${uid}-description`}
          rows={5}
          className="cs-input"
          value={fields.description}
          onChange={set('description')}
          aria-describedby={`${uid}-description-hint`}
        />
        <p id={`${uid}-description-hint`} className="cs-muted mt-1.5 text-sm">
          This text becomes part of the signed credential. Remove anything you would not want a checker to read, such as
          grades.
        </p>
      </div>

      {error && (
        <p role="alert" className="cs-note cs-note-bad">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="cs-btn cs-btn-primary">
          {saving ? 'Submitting…' : 'Submit for review'}
        </button>
        <button type="button" onClick={onRestart} disabled={saving} className="cs-btn cs-btn-quiet">
          Choose another file
        </button>
      </div>
    </form>
  );
}
