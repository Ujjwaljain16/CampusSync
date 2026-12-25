'use client';

import { useEffect, useState } from 'react';
import { toast } from '@/components/ui/toast';
import { request } from './api';
import { ConfirmDialog } from './ConfirmDialog';
import { plural, type Organization } from './organization';

interface Counts {
  total_users: number;
  total_certificates: number;
}

interface DeleteOrganizationDialogProps {
  organization: Organization;
  open: boolean;
  onClose: () => void;
  onDeleted: () => void;
}

export function DeleteOrganizationDialog({ organization, open, onClose, onDeleted }: DeleteOrganizationDialogProps) {
  const [typed, setTyped] = useState('');
  /** undefined while loading, null when the figures could not be read. */
  const [counts, setCounts] = useState<Counts | null | undefined>();

  useEffect(() => {
    if (!open) return;
    let active = true;
    setTyped('');
    setCounts(undefined);
    request<Counts>(`/api/v2/admin/super/organizations/${organization.id}/stats`)
      .then((answer) => active && setCounts(answer))
      .catch(() => active && setCounts(null));
    return () => {
      active = false;
    };
  }, [open, organization.id]);

  // The database refuses to delete an organization that still has certificates.
  const blocked = (counts?.total_certificates ?? 0) > 0;

  async function remove() {
    await request(`/api/v2/admin/super/organizations/${organization.id}`, 'DELETE');
    toast.success('Organization deleted', organization.name);
    onDeleted();
  }

  return (
    <ConfirmDialog
      open={open}
      title={`Delete ${organization.name}?`}
      confirmLabel="Delete organization"
      busyLabel="Deleting…"
      danger
      disabled={counts === undefined || blocked || typed.trim() !== organization.name.trim()}
      onConfirm={remove}
      onClose={onClose}
    >
      {counts === undefined && <p role="status">Checking what belongs to this organization…</p>}
      {blocked && counts && (
        <p className="cs-note cs-note-bad">
          This organization has {plural(counts.total_certificates, 'certificate', 'certificates')}, so it cannot be deleted.
          Deactivate it instead: its certificates and credentials stay valid.
        </p>
      )}
      {counts !== undefined && !blocked && (
        <>
          <p>
            {counts && counts.total_users > 0
              ? `${plural(counts.total_users, 'person loses their role', 'people lose their roles')} here. `
              : ''}
            Its administrators, recruiter access and email domains are deleted too. Accounts are kept, without a role in this
            organization.
          </p>
          {counts === null && (
            <p>The number of certificates could not be read. If there are any, the server refuses the deletion.</p>
          )}
          <p>
            <strong>This cannot be undone.</strong>
          </p>
          <div>
            <label htmlFor="delete-name" className="cs-label">
              Type {organization.name} to confirm
            </label>
            <input
              id="delete-name"
              className="cs-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
            />
          </div>
        </>
      )}
    </ConfirmDialog>
  );
}
