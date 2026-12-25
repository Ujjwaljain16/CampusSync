'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Seal } from '@/components/app/Seal';
import { checkDemo, createDemoCredential, DEMO_FIELDS, type DemoCredential, type DemoFields } from '@/lib/demoCredential';

type State = 'signing' | 'valid' | 'invalid' | 'unavailable';

const RESULT: Record<State, string> = {
  signing: 'Signing a sample…',
  valid: 'Valid. The text matches the signature.',
  invalid: 'Not valid. The text changed after it was signed.',
  unavailable: 'This browser could not run the check.',
};

export function TamperDemo() {
  const id = useId();
  const [credential, setCredential] = useState<DemoCredential | null>(null);
  const [fields, setFields] = useState<DemoFields>(DEMO_FIELDS);
  const [state, setState] = useState<State>('signing');
  const latest = useRef(0);

  useEffect(() => {
    let active = true;
    createDemoCredential()
      .then((c) => active && setCredential(c))
      .catch(() => active && setState('unavailable'));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!credential) return;
    const run = ++latest.current;
    checkDemo(credential, fields)
      .then((ok) => run === latest.current && setState(ok ? 'valid' : 'invalid'))
      .catch(() => run === latest.current && setState('unavailable'));
  }, [credential, fields]);

  const field = (name: keyof DemoFields, label: string, className: string) => (
    <div>
      <label htmlFor={`${id}-${name}`} className="cs-muted text-sm">
        {label}
      </label>
      <input
        id={`${id}-${name}`}
        value={fields[name]}
        onChange={(e) => setFields((f) => ({ ...f, [name]: e.target.value }))}
        autoComplete="off"
        spellCheck={false}
        maxLength={80}
        className={`block w-full border-0 border-b border-dashed border-[#8c9db0] bg-transparent py-1.5 text-ink ${className}`}
      />
    </div>
  );

  const edited = JSON.stringify(fields) !== JSON.stringify(DEMO_FIELDS);

  return (
    <section aria-label="Try it: edit a signed sample" className="cs-sheet overflow-hidden shadow-[0_18px_40px_-24px_rgb(19_38_75/0.45)]">
      <div className="relative p-6 sm:p-8">
        <Seal
          seed={credential?.jws ?? 'sample'}
          size={210}
          broken={state === 'invalid'}
          className="pointer-events-none absolute -right-10 -top-10 sm:-right-6 sm:-top-6"
        />
        <p className="cs-muted max-w-[55%] text-sm">Sample certificate. Edit any line.</p>
        <div className="mt-24 space-y-5 sm:mt-28">
          {field('title', 'Certificate', 'text-xl font-bold [font-stretch:112%] sm:text-2xl')}
          <div className="grid gap-5 sm:grid-cols-2">
            {field('institution', 'Issued by', 'font-semibold')}
            {field('dateIssued', 'Date', 'font-semibold')}
          </div>
        </div>
      </div>
      <div
        className={`flex min-h-16 flex-wrap items-center justify-between gap-3 px-6 py-3 font-semibold sm:px-8 ${
          state === 'invalid' ? 'bg-refused-wash text-refused' : state === 'valid' ? 'bg-verified-wash text-verified' : 'bg-paper'
        }`}
      >
        <span role="status">{RESULT[state]}</span>
        {edited && (
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" onClick={() => setFields(DEMO_FIELDS)}>
            Undo edits
          </button>
        )}
      </div>
    </section>
  );
}
