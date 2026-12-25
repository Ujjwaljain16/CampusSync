'use client';

import { useCallback, useEffect, useState } from 'react';
import { AppShell, StatusBadge } from '@/components/app';
import { toast } from '@/components/ui/toast';
import { callApi, formatDateTime, messageOf } from '@/components/features/faculty/api';
import { ReasonDialog } from '@/components/features/faculty/ReasonDialog';

interface Decision {
  id: string;
  action: string;
  certificateId: string;
  certificate: { id: string; title: string; institution: string; verification_status: string };
  details: { reason?: unknown } | null;
  createdAt: string;
  reverted?: boolean;
  canRevert: boolean;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const ACTIONS: Record<string, string> = {
  manual_approve: 'Approved',
  batch_approve: 'Approved in bulk',
  manual_reject: 'Rejected',
  batch_reject: 'Rejected in bulk',
};

export default function FacultyHistoryPage() {
  const [decisions, setDecisions] = useState<Decision[] | null>(null);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reverting, setReverting] = useState<Decision | null>(null);
  const [saving, setSaving] = useState(false);
  const [revertError, setRevertError] = useState<string | null>(null);

  const load = useCallback(async (page: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await callApi<{ approvals?: Decision[]; pagination?: Pagination }>(
        `/api/certificates/approval-history?page=${page}&limit=20`
      );
      setDecisions(data?.approvals ?? []);
      setPagination(data?.pagination ?? { page: 1, limit: 20, total: 0, totalPages: 0 });
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(1);
  }, [load]);

  async function revert(decision: Decision, reason: string) {
    setSaving(true);
    setRevertError(null);
    try {
      await callApi('/api/certificates/revert-approval', { certificateId: decision.certificateId, reason });
      setReverting(null);
      toast.success('Approval reverted', `${decision.certificate.title} is waiting for review again.`);
      await load(pagination.page);
    } catch (e) {
      setRevertError(messageOf(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell
      role="faculty"
      title="Review history"
      description="Every approval and rejection in your organization, newest first."
      actions={
        <button type="button" className="cs-btn cs-btn-quiet" disabled={loading} onClick={() => void load(pagination.page)}>
          {loading && decisions ? 'Refreshing' : 'Refresh'}
        </button>
      }
    >
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-6">
          The history could not be loaded. {error} Use Refresh to try again.
        </p>
      )}
      {!decisions && loading && <p role="status" className="cs-muted">Loading the history</p>}

      {decisions?.length === 0 && (
        <div className="cs-sheet p-6">
          <h2 className="cs-h2">No decisions yet</h2>
          <p className="cs-muted mt-1">Approvals and rejections are listed here once you review a certificate.</p>
        </div>
      )}

      {decisions && decisions.length > 0 && (
        <div className="cs-sheet overflow-x-auto" aria-busy={loading}>
          <table className="cs-table">
            <thead>
              <tr>
                <th scope="col">Certificate</th>
                <th scope="col">Decision</th>
                <th scope="col">Date</th>
                <th scope="col">State now</th>
                <th scope="col">
                  <span className="sr-only">Revert</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {decisions.map((d) => {
                const reason = typeof d.details?.reason === 'string' ? d.details.reason : '';
                const status = d.certificate.verification_status;
                return (
                  <tr key={d.id}>
                    <td className="min-w-52">
                      <span className="block font-semibold">{d.certificate.title}</span>
                      <span className="cs-muted text-sm">{d.certificate.institution}</span>
                    </td>
                    <td className="min-w-44">
                      {ACTIONS[d.action] ?? d.action}
                      {d.reverted && <span className="cs-muted block text-sm">Reverted later, credential revoked</span>}
                      {reason && <span className="cs-muted block max-w-xs break-words text-sm">Reason: {reason}</span>}
                    </td>
                    <td className="whitespace-nowrap">{formatDateTime(d.createdAt)}</td>
                    <td>{status === 'unknown' ? 'Deleted or not available' : <StatusBadge status={status} />}</td>
                    <td className="text-right">
                      {/* canRevert only looks at the log; a certificate rejected since then can no longer be reverted */}
                      {d.canRevert && status === 'verified' && (
                        <button
                          type="button"
                          className="cs-btn cs-btn-danger cs-btn-small whitespace-nowrap"
                          aria-label={`Revert approval of ${d.certificate.title}`}
                          onClick={() => {
                            setRevertError(null);
                            setReverting(d);
                          }}
                        >
                          Revert
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {pagination.totalPages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="cs-btn cs-btn-quiet cs-btn-small"
            disabled={loading || pagination.page <= 1}
            onClick={() => void load(pagination.page - 1)}
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            className="cs-btn cs-btn-quiet cs-btn-small"
            disabled={loading || pagination.page >= pagination.totalPages}
            onClick={() => void load(pagination.page + 1)}
          >
            Next
          </button>
        </nav>
      )}

      <ReasonDialog
        open={reverting !== null}
        title="Revert this approval"
        label="Reason"
        submitLabel="Revert and revoke credential"
        busyLabel="Reverting"
        busy={saving}
        error={revertError}
        onClose={() => setReverting(null)}
        onSubmit={(reason) => reverting && void revert(reverting, reason)}
      >
        <p className="font-semibold">{reverting?.certificate.title}</p>
        <p className="cs-muted">
          This revokes the credential issued for it. Anyone who checks that credential will see it as revoked, and it cannot be
          restored. The certificate goes back to waiting for review; approving it again issues a new credential.
        </p>
      </ReasonDialog>
    </AppShell>
  );
}
