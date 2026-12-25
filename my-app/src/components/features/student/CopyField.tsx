'use client';

import { useId, useRef, useState } from 'react';

interface CopyFieldProps {
  label: string;
  value: string;
  /** Button text, e.g. "Copy verification link". */
  copyLabel: string;
  primary?: boolean;
}

/** A read-only link with a copy button. The text stays selectable for browsers that refuse clipboard access. */
export function CopyField({ label, value, copyLabel, primary = false }: CopyFieldProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
      input.current?.focus();
      input.current?.select();
    }
  }

  return (
    <div>
      <label htmlFor={id} className="cs-label">
        {label}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={input}
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="cs-input min-w-0 flex-1 text-sm"
        />
        <button type="button" onClick={() => void copy()} className={`cs-btn ${primary ? 'cs-btn-primary' : 'cs-btn-quiet'}`}>
          {copyLabel}
        </button>
      </div>
      <p role="status" className="mt-1.5 min-h-6 text-sm">
        {state === 'copied' && 'Link copied.'}
        {state === 'failed' && 'The browser did not allow copying. The link is selected, so copy it yourself.'}
      </p>
    </div>
  );
}
