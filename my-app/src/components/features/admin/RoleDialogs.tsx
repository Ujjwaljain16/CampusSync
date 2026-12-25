'use client';

import { useEffect, useId, useState } from 'react';
import { toast } from '@/components/ui/toast';
import { request } from './api';
import { ConfirmDialog } from './ConfirmDialog';
import { isAdminRole, nameOf, ROLE_ACCESS, roleLabel, type Person } from './people';

interface ChangeRoleDialogProps {
  person: Person | null;
  roles: string[];
  onClose: () => void;
  onDone: () => void;
}

export function ChangeRoleDialog({ person, roles, onClose, onDone }: ChangeRoleDialogProps) {
  const id = useId();
  const [newRole, setNewRole] = useState('');
  useEffect(() => setNewRole(''), [person]);

  const name = person ? nameOf(person) : '';
  const demotion = Boolean(person && isAdminRole(person.role) && newRole && !isAdminRole(newRole));

  async function change(reason: string) {
    if (!person) return;
    await request('/api/admin/roles/change', 'POST', {
      user_id: person.user_id,
      organization_id: person.organization_id,
      new_role: newRole,
      reason: reason || `Role changed from ${person.role} to ${newRole} by an administrator`,
    });
    toast.success('Role changed', `${name} is now ${roleLabel(newRole).toLowerCase()}.`);
    onDone();
  }

  return (
    <ConfirmDialog
      open={person !== null}
      title={`Change the role of ${name}`}
      confirmLabel="Change role"
      busyLabel="Changing…"
      disabled={!newRole}
      danger={demotion}
      note={
        demotion
          ? { label: 'Reason', hint: 'At least 10 characters. It is kept in the audit log.', minLength: 10, maxLength: 500 }
          : undefined
      }
      onConfirm={change}
      onClose={onClose}
    >
      {person && (
        <>
          <div>
            <label className="cs-label" htmlFor={id}>
              New role
            </label>
            <select id={id} className="cs-input" value={newRole} onChange={(e) => setNewRole(e.target.value)}>
              <option value="">Choose a role</option>
              {roles.map((role) => (
                <option key={role} value={role}>
                  {roleLabel(role)}
                </option>
              ))}
            </select>
            <p className="cs-muted mt-1 text-sm">Now: {roleLabel(person.role)}</p>
          </div>
          {newRole && (
            <div aria-live="polite" className="space-y-2">
              <p>
                <strong>Gains:</strong> {name} will be able to {ROLE_ACCESS[newRole]}.
              </p>
              {ROLE_ACCESS[person.role] && person.approval_status !== 'pending' && person.approval_status !== 'denied' && (
                <p>
                  <strong>Loses:</strong> {name} will no longer be able to {ROLE_ACCESS[person.role]}.
                </p>
              )}
              {(person.approval_status === 'pending' || person.approval_status === 'denied') && (
                <p>The new role is active straight away, without a separate approval.</p>
              )}
              <p className="cs-muted text-sm">The account and its data are kept.</p>
            </div>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}

interface RemoveRoleDialogProps {
  person: Person | null;
  onClose: () => void;
  onDone: () => void;
}

export function RemoveRoleDialog({ person, onClose, onDone }: RemoveRoleDialogProps) {
  const name = person ? nameOf(person) : '';

  async function remove() {
    if (!person) return;
    const params = new URLSearchParams({ user_id: person.user_id });
    if (person.organization_id) params.set('organization_id', person.organization_id);
    await request(`/api/admin/roles?${params}`, 'DELETE');
    toast.success('Role removed', name);
    onDone();
  }

  return (
    <ConfirmDialog
      open={person !== null}
      title={`Remove the role of ${name}?`}
      confirmLabel="Remove role"
      busyLabel="Removing…"
      danger
      onConfirm={remove}
      onClose={onClose}
    >
      {person && (
        <>
          <p>
            {name} will have no role in this organization
            {ROLE_ACCESS[person.role] ? ` and will no longer be able to ${ROLE_ACCESS[person.role]}` : ''}.
          </p>
          <p>The account is not deleted, but the person disappears from this list.</p>
        </>
      )}
    </ConfirmDialog>
  );
}
