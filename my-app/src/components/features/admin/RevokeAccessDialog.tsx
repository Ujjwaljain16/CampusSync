'use client';

import { toast } from '@/components/ui/toast';
import { request } from './api';
import type { Approval } from './approvals';
import { ConfirmDialog } from './ConfirmDialog';

interface RevokeAccessDialogProps {
  approval: Approval | null;
  onClose: () => void;
  onRevoked: () => void;
}

export function RevokeAccessDialog({ approval, onClose, onRevoked }: RevokeAccessDialogProps) {
  async function revoke(reason: string) {
    if (!approval?.organization_id) return;
    await request(`/api/admin/org/revoke-access?organization_id=${approval.organization_id}`, 'POST', {
      recruiterId: approval.user_id,
      reason: reason || undefined,
    });
    toast.success('Access revoked', approval.user_name);
    onRevoked();
  }

  return (
    <ConfirmDialog
      open={approval !== null}
      title={`Revoke access of ${approval?.user_name ?? ''}?`}
      confirmLabel="Revoke access"
      busyLabel="Revoking…"
      danger
      note={{ label: 'Reason (optional)', hint: 'The recruiter sees this text.', minLength: 0, maxLength: 1000 }}
      onConfirm={revoke}
      onClose={onClose}
    >
      {approval && (
        <>
          <p>
            {approval.user_name} can no longer search the students of {approval.organization_name} or open their profiles and
            verified certificates. Their shortlist, stages and contact log for these students are hidden too.
          </p>
          <p>
            This takes effect at once. It does not take back what they already exported or wrote down, and access to other
            organizations stays. They can ask for access again, and you decide again.
          </p>
        </>
      )}
    </ConfirmDialog>
  );
}
