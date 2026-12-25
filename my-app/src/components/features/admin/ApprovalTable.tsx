import { StatusBadge } from '@/components/app';
import { formatDate } from './api';
import type { Approval } from './approvals';
import { CELL, ROW } from './styles';

interface ApprovalTableProps {
  role: Approval['role'];
  rows: Approval[];
  onDecide: (approval: Approval, decision: 'approved' | 'denied') => void;
  onRevoke: (approval: Approval) => void;
}

const COPY = {
  faculty: {
    title: 'Faculty',
    text: 'Approval lets them approve and reject student certificates, and each approval issues a signed credential.',
    column: 'Organization',
  },
  recruiter: {
    title: 'Recruiters',
    text: 'Approval lets them look for candidates. They only see students of organizations that have approved them.',
    column: 'Company and access',
  },
};

export function ApprovalTable({ role, rows, onDecide, onRevoke }: ApprovalTableProps) {
  const copy = COPY[role];
  return (
    <section aria-labelledby={`${role}-title`} className="mt-8">
      <h2 id={`${role}-title`} className="cs-h2">
        {copy.title}
      </h2>
      <p className="cs-muted mb-3 mt-1 max-w-2xl">{copy.text}</p>
      <div className="cs-sheet overflow-x-auto">
        <table className="cs-table max-md:block" aria-labelledby={`${role}-title`}>
          <thead className="max-md:hidden">
            <tr>
              <th scope="col">Person</th>
              <th scope="col">{copy.column}</th>
              <th scope="col">Requested</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody className="max-md:block">
            {rows.map((row) => (
              <tr key={`${row.user_id}/${row.organization_id}`} className={ROW}>
                <td className={CELL}>
                  <p className="break-words font-semibold">{row.user_name}</p>
                  <p className="cs-muted break-all">{row.user_email}</p>
                </td>
                <td className={CELL}>
                  {role === 'recruiter' && (
                    <>
                      <p className="break-words">{row.company_name || 'Company not given'}</p>
                      <p className="cs-muted">
                        {row.organization_id ? `Access to students of ${row.organization_name}` : 'Access to CampusSync'}
                      </p>
                    </>
                  )}
                  {role === 'faculty' && <p className="break-words">{row.organization_name}</p>}
                </td>
                <td className={`${CELL} md:whitespace-nowrap`}>
                  <span className="cs-muted md:hidden">Requested: </span>
                  {formatDate(row.created_at)}
                </td>
                <td className={CELL}>
                  <StatusBadge
                    status={row.approval_status}
                    label={row.approval_status === 'pending' ? 'Waiting for approval' : undefined}
                  />
                  {row.approval_status !== 'pending' && row.approved_at && (
                    <p className="cs-muted mt-1 text-sm">{formatDate(row.approved_at)}</p>
                  )}
                  {row.approval_notes && <p className="mt-1 break-words text-sm">{row.approval_notes}</p>}
                </td>
                <td className={CELL}>
                  {row.approval_status === 'pending' ? (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="cs-btn cs-btn-quiet cs-btn-small"
                        aria-label={`Approve ${row.user_name}`}
                        onClick={() => onDecide(row, 'approved')}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="cs-btn cs-btn-danger cs-btn-small"
                        aria-label={`Deny ${row.user_name}`}
                        onClick={() => onDecide(row, 'denied')}
                      >
                        Deny
                      </button>
                    </div>
                  ) : role === 'recruiter' && row.organization_id && row.approval_status === 'approved' ? (
                    <button
                      type="button"
                      className="cs-btn cs-btn-danger cs-btn-small"
                      aria-label={`Revoke access of ${row.user_name} to ${row.organization_name}`}
                      onClick={() => onRevoke(row)}
                    >
                      Revoke access
                    </button>
                  ) : (
                    <span className="cs-muted text-sm">Already decided</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
