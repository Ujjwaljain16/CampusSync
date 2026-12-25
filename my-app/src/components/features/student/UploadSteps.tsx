const STEPS = ['Choose file', 'Check what was read', 'Submit'];

/** `current` is 0-based; pass STEPS.length once everything is done. */
export function UploadSteps({ current }: { current: number }) {
  return (
    <ol aria-label="Progress" className="mb-6 grid grid-cols-3 gap-2 sm:gap-4">
      {STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === current ? 'step' : undefined}
          className={`border-t-4 pt-2 text-sm sm:text-base ${
            i < current ? 'border-verified' : i === current ? 'border-action font-semibold' : 'cs-muted border-rule'
          }`}
        >
          {i + 1}. {label}
          {i < current && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
