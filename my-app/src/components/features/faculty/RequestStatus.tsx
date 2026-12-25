import type { ReactNode } from 'react';
import { StatusBadge } from '@/components/app';
import { formatDate } from './api';
import type { ApprovalRequest } from './useApprovalStatus';

interface RequestStatusProps {
  request: ApprovalRequest;
  heading: Record<ApprovalRequest['approval_status'], string>;
  /** Label and value pairs shown before the request date. */
  facts: Array<[string, string]>;
  children: ReactNode;
}

/** State of one approval request, with the reviewer's note when there is one. */
export function RequestStatus({ request, heading, facts, children }: RequestStatusProps) {
  const status = request.approval_status;
  return (
    <div className="cs-sheet max-w-3xl p-6">
      <div aria-live="polite">
        <StatusBadge status={status} label={status === 'pending' ? 'Waiting for approval' : undefined} />
        <h2 className="cs-h2 mt-3">{heading[status]}</h2>
      </div>
      <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
        {[...facts, ['Requested', formatDate(request.requested_at)] as [string, string]].map(([label, value]) => (
          <div key={label}>
            <dt className="cs-muted text-sm">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      {request.approval_notes && (
        <div className={`cs-note mt-5 ${status === 'denied' ? 'cs-note-bad' : ''}`}>
          <p className="font-semibold">{status === 'denied' ? 'Reason given' : 'Note from the administrator'}</p>
          <p className="break-words">{request.approval_notes}</p>
        </div>
      )}
      <div className="mt-5 space-y-3">{children}</div>
    </div>
  );
}
