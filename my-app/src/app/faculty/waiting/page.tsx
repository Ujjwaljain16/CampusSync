'use client';

import { AppShell } from '@/components/app';
import { RequestStatus } from '@/components/features/faculty/RequestStatus';
import { useApprovalStatus } from '@/components/features/faculty/useApprovalStatus';

export default function FacultyWaitingPage() {
  const { request, error, checking, checkNow } = useApprovalStatus('faculty', 2000);
  const organization = request?.organization_name ?? null;

  return (
    <AppShell
      role="none"
      title="Faculty access"
      actions={
        <button type="button" className="cs-btn cs-btn-quiet" onClick={checkNow} disabled={checking}>
          {checking ? 'Checking' : 'Check now'}
        </button>
      }
    >
      {error && <p role="alert" className="cs-note cs-note-bad mb-6 max-w-3xl">{error}</p>}
      {!request && !error && <p role="status" className="cs-muted">Loading your request</p>}
      {request && (
        <RequestStatus
          request={request}
          heading={{
            pending: 'Your organization has to approve you first',
            approved: 'Access approved. Opening the review queue.',
            denied: 'Request denied',
          }}
          facts={[
            ['Organization', organization ?? 'Not recorded'],
            ['Role', 'Faculty'],
          ]}
        >
          {request.approval_status === 'pending' && (
            <>
              <p>
                An administrator of {organization ?? 'your organization'} decides who may review student certificates. Once you are
                approved, the review queue opens here.
              </p>
              <p className="cs-muted">
                This page checks for the decision by itself while it is open. You can also close it and sign in again later.
              </p>
            </>
          )}
          {request.approval_status === 'denied' && (
            <p>
              You cannot review certificates with this account. If you think this is a mistake, contact an administrator of{' '}
              {organization ? 'the organization' : 'your organization'}.
            </p>
          )}
        </RequestStatus>
      )}
    </AppShell>
  );
}
