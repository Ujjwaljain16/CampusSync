'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { grantOf, type Approval } from '@/components/features/admin/approvals';
import { ApprovalTable } from '@/components/features/admin/ApprovalTable';
import { ConfirmDialog } from '@/components/features/admin/ConfirmDialog';
import { RevokeAccessDialog } from '@/components/features/admin/RevokeAccessDialog';
import { useAdminSession } from '@/components/features/admin/useAdminSession';
import { toast } from '@/components/ui/toast';

const STATUSES = { pending: 'Waiting for approval', approved: 'Approved', denied: 'Denied', all: 'All' };
const ROLES = { all: 'Faculty and recruiters', faculty: 'Faculty', recruiter: 'Recruiters' };

interface Filters {
  status: keyof typeof STATUSES;
  role: keyof typeof ROLES;
}

function filtersFromAddress(): Filters {
  const params = new URLSearchParams(window.location.search);
  const status = params.get('status') ?? '';
  const role = params.get('role') ?? '';
  return {
    status: status in STATUSES ? (status as Filters['status']) : 'pending',
    role: role in ROLES ? (role as Filters['role']) : 'all',
  };
}

export default function ApprovalsPage() {
  const { shell } = useAdminSession();
  const [filters, setFilters] = useState<Filters | null>(null);
  const [rows, setRows] = useState<Approval[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deciding, setDeciding] = useState<{ approval: Approval; decision: 'approved' | 'denied' } | null>(null);
  const [revoking, setRevoking] = useState<Approval | null>(null);
  const latest = useRef(0);

  useEffect(() => setFilters(filtersFromAddress()), []);

  const load = useCallback(async () => {
    if (!filters) return;
    const call = ++latest.current;
    setError(null);
    try {
      const list = await request<Approval[]>(`/api/admin/faculty-approvals?status=${filters.status}&role=${filters.role}`);
      if (call === latest.current) setRows(list);
    } catch (e) {
      if (call !== latest.current) return;
      setRows(null);
      setError(messageOf(e));
    }
  }, [filters]);

  useEffect(() => {
    void load();
  }, [load]);

  function filter(change: Partial<Filters>) {
    setRows(null);
    setFilters((prev) => prev && { ...prev, ...change });
  }

  async function decide(notes: string) {
    if (!deciding) return;
    const { approval, decision } = deciding;
    await request('/api/admin/faculty-approvals', 'POST', {
      user_id: approval.user_id,
      organization_id: approval.organization_id,
      approval_status: decision,
      notes: notes || undefined,
    });
    toast.success(decision === 'approved' ? 'Request approved' : 'Request denied', approval.user_name);
    setDeciding(null);
    void load();
  }

  const showsAccess = filters?.status === 'approved' && filters.role === 'recruiter';
  const approving = deciding?.decision === 'approved';
  const target = deciding?.approval;

  return (
    <AppShell
      role={shell}
      title="Approvals"
      description="People who asked for faculty or recruiter access, and recruiters who already have it."
      actions={
        filters &&
        !showsAccess && (
          <button type="button" className="cs-btn cs-btn-quiet" onClick={() => filter({ status: 'approved', role: 'recruiter' })}>
            Show recruiters with access
          </button>
        )
      }
    >
      <div className="flex flex-wrap gap-4">
        <div className="w-full sm:w-60">
          <label htmlFor="approval-status" className="cs-label">
            Status
          </label>
          <select
            id="approval-status"
            className="cs-input"
            value={filters?.status ?? 'pending'}
            onChange={(e) => filter({ status: e.target.value as Filters['status'] })}
          >
            {Object.entries(STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-60">
          <label htmlFor="approval-role" className="cs-label">
            Asking for
          </label>
          <select
            id="approval-role"
            className="cs-input"
            value={filters?.role ?? 'all'}
            onChange={(e) => filter({ role: e.target.value as Filters['role'] })}
          >
            {Object.entries(ROLES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-6">
          The requests could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {rows === null && !error && (
        <p role="status" className="mt-6">
          Loading requests…
        </p>
      )}
      {rows?.length === 0 && (
        <p className="cs-sheet mt-6 p-6">
          {filters?.status === 'pending'
            ? 'Nobody is waiting for approval. New faculty and recruiters appear here after they sign up.'
            : showsAccess
              ? 'No recruiter has access yet. Requests appear under Waiting for approval.'
              : 'No requests match. Choose another status or role.'}
        </p>
      )}
      {(['faculty', 'recruiter'] as const).map((role) => {
        const ofRole = rows?.filter((r) => r.role === role) ?? [];
        return (
          ofRole.length > 0 && (
            <ApprovalTable
              key={role}
              role={role}
              rows={ofRole}
              onDecide={(approval, decision) => setDeciding({ approval, decision })}
              onRevoke={setRevoking}
            />
          )
        );
      })}

      <ConfirmDialog
        open={deciding !== null}
        title={`${approving ? 'Approve' : 'Deny'} ${target?.user_name ?? ''} as ${target?.role ?? ''}?`}
        confirmLabel={approving ? 'Approve request' : 'Deny request'}
        busyLabel={approving ? 'Approving…' : 'Denying…'}
        danger={!approving}
        note={{
          label: approving ? 'Note (optional)' : 'Reason (optional)',
          hint: 'The applicant can be shown this text.',
          minLength: 0,
          maxLength: 1000,
        }}
        onConfirm={decide}
        onClose={() => setDeciding(null)}
      >
        {target && (
          <>
            <p>
              <span className="break-all">{target.user_email}</span>
              {target.role === 'recruiter' && target.company_name && <>, {target.company_name}</>}. Requested on{' '}
              {formatDate(target.created_at)}.
            </p>
            <p>
              {approving ? 'They will be able to ' : 'They will not be able to '}
              {grantOf(target).access}.{approving && ` ${grantOf(target).also}`}
            </p>
          </>
        )}
      </ConfirmDialog>
      <RevokeAccessDialog
        approval={revoking}
        onClose={() => setRevoking(null)}
        onRevoked={() => {
          setRevoking(null);
          void load();
        }}
      />
    </AppShell>
  );
}
