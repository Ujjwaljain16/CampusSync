import { plural, type ResultItem } from './types';
import type { UnissuedCertificate } from './useUnissued';

/** Approved certificates that have no credential. `total` can exceed the items when the server cut the list. */
export function MissingCredentials({
  items,
  total,
  busy,
  onRetry,
}: {
  items: UnissuedCertificate[];
  total: number;
  busy: boolean;
  onRetry: (item: UnissuedCertificate) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="missing-credentials" className="cs-note cs-note-bad mb-6">
      <h2 id="missing-credentials" className="font-semibold">{plural(total)} approved without a credential</h2>
      <p className="mt-1">
        The approval was saved but no credential was issued, so nobody can check {total === 1 ? 'it' : 'them'} yet.
        Approving again will not work. Issue the credential here.
      </p>
      {total > items.length && (
        <p className="mt-1">
          This list shows {items.length} of {total}. Issue these, then use Refresh queue to see more.
        </p>
      )}
      <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              <strong>{item.title}</strong>
              {item.student_name && `, ${item.student_name}`}
              {item.error && `: ${item.error}`}
            </span>
            <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" aria-label={`Issue credential for ${item.title}`} disabled={busy} onClick={() => onRetry(item)}>
              Issue credential
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FailedDecisions({ items, onDismiss }: { items: ResultItem[]; onDismiss: () => void }) {
  if (items.length === 0) return null;
  return (
    <section role="alert" className="cs-note cs-note-bad mb-6">
      <h2 className="font-semibold">{plural(items.length)} not changed</h2>
      <ul className="mt-2 space-y-1">
        {items.map((item) => (
          <li key={item.id} className="break-words">
            <strong>{item.title}</strong>: {item.error}
          </li>
        ))}
      </ul>
      <button type="button" className="cs-btn cs-btn-quiet cs-btn-small mt-3" onClick={onDismiss}>
        Hide this list
      </button>
    </section>
  );
}
