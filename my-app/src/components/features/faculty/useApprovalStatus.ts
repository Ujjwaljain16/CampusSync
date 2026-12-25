'use client';

import { useCallback, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { usePolling } from '@/hooks/usePolling';

export interface ApprovalRequest {
  organization_name: string | null;
  approval_status: 'pending' | 'approved' | 'denied';
  requested_at: string | null;
  approval_notes: string | null;
}

interface StatusResponse extends Omit<ApprovalRequest, 'approval_status'> {
  has_role?: boolean;
  approval_status: ApprovalRequest['approval_status'] | null;
}

/** Polls the signed-in user's approval for one role and opens its dashboard, once, when it is granted. */
export function useApprovalStatus(role: 'faculty' | 'recruiter', redirectDelayMs: number) {
  const router = useRouter();
  const [request, setRequest] = useState<ApprovalRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const redirected = useRef(false);

  // Resolves to false once approved or signed out, which stops the polling.
  const check = useCallback(async (): Promise<boolean> => {
    try {
      const res = await fetch(`/api/auth/approval-status?role=${role}`, { cache: 'no-store' });
      if (res.status === 401) {
        router.push('/login');
        return false;
      }
      if (!res.ok) throw new Error('Your request could not be checked. The page keeps trying.');

      const data = (await res.json()) as StatusResponse;
      if (!data.has_role || !data.approval_status) {
        throw new Error(`This account has no ${role} request. Sign out and use the account you signed up with.`);
      }
      setRequest({
        organization_name: data.organization_name ?? null,
        approval_status: data.approval_status,
        requested_at: data.requested_at ?? null,
        approval_notes: data.approval_notes ?? null,
      });
      setError(null);
      if (data.approval_status !== 'approved') return true;

      if (!redirected.current) {
        redirected.current = true;
        const open = () => router.push(`/${role}/dashboard`);
        if (redirectDelayMs > 0) setTimeout(open, redirectDelayMs);
        else open();
      }
      return false;
    } catch (err) {
      setError(err instanceof TypeError || !(err instanceof Error) ? 'The server could not be reached. The page keeps trying.' : err.message);
      throw err; // counts as a failed poll: the next one is delayed
    }
  }, [role, redirectDelayMs, router]);

  const { pollNow } = usePolling(check);

  const checkNow = () => {
    setChecking(true);
    void pollNow().finally(() => setChecking(false));
  };

  return { request, error, checking, checkNow };
}
