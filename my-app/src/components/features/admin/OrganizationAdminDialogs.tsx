'use client';

import { toast } from '@/components/ui/toast';
import { request } from './api';
import { ConfirmDialog } from './ConfirmDialog';
import { ROLE_ACCESS } from './people';

export interface OrganizationAdmin {
  id: string;
  email: string;
  full_name?: string;
  role: string;
  is_primary_admin: boolean;
  approval_status?: string | null;
  created_at: string;
}

export const adminName = (admin: OrganizationAdmin) => admin.full_name || admin.email || 'Unknown person';

interface DialogProps {
  orgId: string;
  organizationName: string;
  admin: OrganizationAdmin | null;
  onClose: () => void;
  onDone: () => void;
}

export function RemoveAdminDialog({ orgId, organizationName, admin, onClose, onDone }: DialogProps) {
  const name = admin ? adminName(admin) : '';

  async function remove() {
    if (!admin) return;
    await request(`/api/v2/admin/super/organizations/${orgId}/admins/${admin.id}`, 'DELETE');
    toast.success('Administrator removed', name);
    onDone();
  }

  return (
    <ConfirmDialog
      open={admin !== null}
      title={`Remove ${name} as administrator?`}
      confirmLabel="Remove administrator"
      busyLabel="Removing…"
      danger
      onConfirm={remove}
      onClose={onClose}
    >
      {admin && (
        <>
          <p>
            {name} loses their role in {organizationName}
            {ROLE_ACCESS[admin.role] ? ` and will no longer be able to ${ROLE_ACCESS[admin.role]}` : ''}.
          </p>
          <p>The account is not deleted. To give the access back, add the same email address as an administrator again.</p>
        </>
      )}
    </ConfirmDialog>
  );
}

interface MakePrimaryDialogProps extends DialogProps {
  current: OrganizationAdmin | null;
}

export function MakePrimaryDialog({ orgId, organizationName, admin, current, onClose, onDone }: MakePrimaryDialogProps) {
  const name = admin ? adminName(admin) : '';

  async function transfer() {
    if (!admin) return;
    await request(`/api/v2/admin/super/organizations/${orgId}/primary-admin`, 'POST', { new_primary_admin_id: admin.id });
    toast.success('Primary administrator changed', `${name} is now the primary administrator.`);
    onDone();
  }

  return (
    <ConfirmDialog
      open={admin !== null}
      title={`Make ${name} the primary administrator?`}
      confirmLabel="Make primary"
      busyLabel="Changing…"
      onConfirm={transfer}
      onClose={onClose}
    >
      {admin && (
        <>
          <p>
            Nobody can remove or demote {name} in {organizationName} while they are the primary administrator.
          </p>
          {admin.role === 'admin' && (
            <p>{name} also becomes an organization administrator, who can appoint other administrators.</p>
          )}
          {current && (
            <p>
              {adminName(current)} loses that protection. They stay an organization administrator, but can then be removed or
              demoted.
            </p>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}
