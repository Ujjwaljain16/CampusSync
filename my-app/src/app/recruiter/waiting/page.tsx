'use client';

import { AppShell } from '@/components/app';
import { RequestStatus } from '@/components/features/faculty/RequestStatus';
import { useApprovalStatus } from '@/components/features/faculty/useApprovalStatus';

export default function RecruiterWaitingPage() {
  const { request, error, checking, checkNow } = useApprovalStatus('recruiter', 0);

  return (
    <AppShell
      role="none"
      title="Recruiter access"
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
            pending: 'CampusSync has to approve your account first',
            approved: 'Account approved. Opening the candidate search.',
            denied: 'Request denied',
          }}
          facts={[['Role', 'Recruiter']]}
        >
          {request.approval_status === 'pending' && (
            <>
              <p>There are two approvals before you can see students:</p>
              <ol className="list-decimal space-y-1.5 pl-5">
                <li>A CampusSync platform administrator approves your recruiter account. This is the step you are waiting for.</li>
                <li>You choose the organizations you recruit from, and an administrator of each one approves your access.</li>
              </ol>
              <p className="cs-muted">
                This page checks for the decision by itself while it is open. You can also close it and sign in again later.
              </p>
            </>
          )}
          {request.approval_status === 'denied' && (
            <p>You cannot search students with this account. If you think this is a mistake, contact the CampusSync administrator.</p>
          )}
        </RequestStatus>
      )}
    </AppShell>
  );
}
