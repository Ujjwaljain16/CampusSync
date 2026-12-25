'use client';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate } from '@/components/features/faculty/api';
import { usePolling } from '@/hooks/usePolling';
import { logger } from '@/lib/logger';

interface AccessRequest {
  id: string;
  status: 'pending' | 'approved' | 'denied' | 'revoked';
  /** null when the organization no longer exists */
  organization: { id: string; name: string } | null;
  requested_at: string | null;
  notes?: string | null;
}

export default function WaitingPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<AccessRequest[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirectScheduled = useRef(false);

  // Resolves to false once one request is approved or the user is signed out, which stops the polling.
  const check = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch('/api/recruiter/request-access');
      if (res.status === 401) {
        router.push('/login');
        return false;
      }
      if (!res.ok) throw new Error(`Request failed (${res.status})`);

      const list = ((await res.json()) as { requests?: AccessRequest[] }).requests ?? [];
      setRequests(list);
      setError(null);
      if (!list.some((r) => r.status === 'approved')) return true;

      if (!redirectScheduled.current) {
        redirectScheduled.current = true;
        setTimeout(() => router.push('/recruiter/dashboard'), 2000);
      }
      return false;
    } catch (err) {
      logger.error('Failed to fetch requests', err);
      setError('Your requests could not be checked. The page keeps trying.');
      throw err; // counts as a failed poll: the next one is delayed
    }
  }, [router]);

  const { pollNow } = usePolling(check);

  const checkNow = () => {
    setChecking(true);
    void pollNow().finally(() => setChecking(false));
  };

  const approved = requests?.some((r) => r.status === 'approved');
  const pending = requests?.some((r) => r.status === 'pending');

  return (
    <AppShell
      role="none"
      title="Your access requests"
      description="An administrator of each organization decides whether you may see its students."
      actions={
        <>
          <button type="button" className="cs-btn cs-btn-quiet" onClick={checkNow} disabled={checking}>
            {checking ? 'Checking' : 'Check now'}
          </button>
          <Link href="/recruiter/organizations" className="cs-btn cs-btn-quiet">
            All organizations
          </Link>
          <Link href="/recruiter/dashboard" className="cs-btn cs-btn-quiet">
            Candidates
          </Link>
        </>
      }
    >
      {error && <p role="alert" className="cs-note cs-note-bad mb-6">{error}</p>}
      {!requests && !error && <p role="status" className="cs-muted">Loading your requests</p>}

      <div aria-live="polite">
        {approved && <p className="cs-note cs-note-good mb-6">Access approved. Opening the candidate search.</p>}
        {!approved && pending && (
          <p className="cs-note mb-6">
            This page checks for decisions by itself while it is open. When one organization approves you, the candidate search opens.
          </p>
        )}
      </div>

      {requests?.length === 0 && (
        <div className="cs-sheet p-6">
          <h2 className="cs-h2">You have not requested access yet</h2>
          <p className="cs-muted mt-1 mb-4">Choose the organizations you want to recruit from.</p>
          <Link href="/recruiter/organizations" className="cs-btn cs-btn-primary">
            Choose organizations
          </Link>
        </div>
      )}

      {requests && requests.length > 0 && (
        <div className="cs-sheet overflow-x-auto">
          <table className="cs-table">
            <thead>
              <tr>
                <th scope="col">Organization</th>
                <th scope="col">State</th>
                <th scope="col">Requested</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="font-semibold">{r.organization?.name ?? 'Organization no longer available'}</span>
                    {r.notes && (
                      <span className="cs-muted block max-w-md break-words text-sm">
                        {r.status === 'denied' || r.status === 'revoked' ? 'Reason given' : 'Note'}: {r.notes}
                      </span>
                    )}
                  </td>
                  <td>
                    <StatusBadge status={r.status} label={r.status === 'pending' ? 'Waiting for approval' : undefined} />
                  </td>
                  <td className="whitespace-nowrap">{formatDate(r.requested_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
