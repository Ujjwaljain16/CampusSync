'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { ConfirmDialog } from '@/components/features/admin/ConfirmDialog';
import { ROLE_ACCESS, roleLabel } from '@/components/features/admin/people';
import { CELL, ROW } from '@/components/features/admin/styles';
import { useAdminSession } from '@/components/features/admin/useAdminSession';
import { toast } from '@/components/ui/toast';

interface RoleRequest {
  id: string;
  requested_role: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  requester_name: string;
  requester_email: string;
}

const STATUSES = { pending: 'Waiting for approval', approved: 'Approved', rejected: 'Denied' };
type Status = keyof typeof STATUSES;

export default function RoleRequestsPage() {
  const { shell } = useAdminSession();
  const [status, setStatus] = useState<Status>('pending');
  const [rows, setRows] = useState<RoleRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ row: RoleRequest; action: 'approve' | 'deny' } | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const call = ++latest.current;
    setError(null);
    try {
      const answer = await request<{ data: RoleRequest[] }>(`/api/admin/role-requests?status=${status}&limit=100`);
      if (call === latest.current) setRows(answer.data);
    } catch (e) {
      if (call !== latest.current) return;
      setRows(null);
      setError(messageOf(e));
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  const approving = deciding?.action === 'approve';

  async function decide() {
    if (!deciding) return;
    await request(`/api/admin/role-requests/${deciding.row.id}/${deciding.action}`, 'POST');
    toast.success(approving ? 'Request approved' : 'Request denied', deciding.row.requester_name);
    setDeciding(null);
    void load();
  }

  return (
    <AppShell role={shell} title="Role requests" description="Requests from people who already have an account and want another role.">
      <div className="mb-6 w-full sm:w-60">
        <label htmlFor="request-status" className="cs-label">
          Status
        </label>
        <select
          id="request-status"
          className="cs-input"
          value={status}
          onChange={(e) => {
            setRows(null);
            setStatus(e.target.value as Status);
          }}
        >
          {Object.entries(STATUSES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="cs-note cs-note-bad">
          The requests could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {rows === null && !error && <p role="status">Loading requests…</p>}
      {rows?.length === 0 && <p className="cs-sheet p-6">There are no requests with this status.</p>}

      {rows && rows.length > 0 && (
        <div className="cs-sheet overflow-x-auto">
          <table className="cs-table max-md:block" aria-label="Role requests">
            <thead className="max-md:hidden">
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Asks for</th>
                <th scope="col">Requested</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {rows.map((row) => (
                <tr key={row.id} className={ROW}>
                  <td className={CELL}>
                    <p className="break-words font-semibold">{row.requester_name}</p>
                    <p className="cs-muted break-all">{row.requester_email}</p>
                  </td>
                  <td className={CELL}>{roleLabel(row.requested_role)}</td>
                  <td className={`${CELL} md:whitespace-nowrap`}>{formatDate(row.created_at)}</td>
                  <td className={CELL}>
                    <StatusBadge status={row.status} label={STATUSES[row.status]} />
                  </td>
                  <td className={CELL}>
                    {row.status === 'pending' && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="cs-btn cs-btn-quiet cs-btn-small"
                          aria-label={`Approve ${row.requester_name}`}
                          onClick={() => setDeciding({ row, action: 'approve' })}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="cs-btn cs-btn-danger cs-btn-small"
                          aria-label={`Deny ${row.requester_name}`}
                          onClick={() => setDeciding({ row, action: 'deny' })}
                        >
                          Deny
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={deciding !== null}
        title={approving ? 'Approve this request?' : 'Deny this request?'}
        confirmLabel={approving ? 'Approve request' : 'Deny request'}
        busyLabel={approving ? 'Approving…' : 'Denying…'}
        danger={!approving}
        onConfirm={decide}
        onClose={() => setDeciding(null)}
      >
        {deciding && (
          <p>
            {approving
              ? `${deciding.row.requester_name} becomes ${roleLabel(deciding.row.requested_role).toLowerCase()} and will be able to ${ROLE_ACCESS[deciding.row.requested_role] ?? 'use that role'}.`
              : `${deciding.row.requester_name} keeps the current role.`}
          </p>
        )}
      </ConfirmDialog>
    </AppShell>
  );
}
