import type { ReactNode } from 'react';

interface LabelledProps {
  id: string;
  label: string;
  /** Point the control's aria-describedby at `${id}-hint` when this is given. */
  hint?: string;
  children: ReactNode;
}

export function Labelled({ id, label, hint, children }: LabelledProps) {
  return (
    <div>
      <label htmlFor={id} className="cs-label">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="cs-muted mt-1 text-sm">
          {hint}
        </p>
      )}
    </div>
  );
}
