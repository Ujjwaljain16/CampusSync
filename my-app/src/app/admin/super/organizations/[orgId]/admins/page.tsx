'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import type { Organization } from '@/components/features/admin/organization';
import {
  adminName,
  MakePrimaryDialog,
  RemoveAdminDialog,
  type OrganizationAdmin,
} from '@/components/features/admin/OrganizationAdminDialogs';
import { roleLabel } from '@/components/features/admin/people';
import { CELL, ROW } from '@/components/features/admin/styles';

export default function OrganizationAdminsPage() {
  const orgId = useParams().orgId as string;
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [admins, setAdmins] = useState<OrganizationAdmin[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<OrganizationAdmin | null>(null);
  const [promoting, setPromoting] = useState<OrganizationAdmin | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const url = `/api/v2/admin/super/organizations/${orgId}`;
      const [details, list] = await Promise.all([
        request<Organization>(url),
        request<OrganizationAdmin[]>(`${url}/admins`),
      ]);
      setOrganization(details);
      setAdmins(list ?? []);
    } catch (err) {
      setError(messageOf(err));
    }
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const base = `/admin/super/organizations/${orgId}`;
  const dialog = { orgId, organizationName: organization?.name ?? 'this organization' };

  return (
    <AppShell
      role="super"
      title="Administrators"
      description={
        organization && (
          <>
            People who run{' '}
            <Link href={base} className="cs-link">
              {organization.name}
            </Link>
            . The primary administrator cannot be removed or demoted until another one is chosen here.
          </>
        )
      }
      actions={
        <Link href={`${base}/admins/new`} className="cs-btn cs-btn-primary">
          Add administrator
        </Link>
      }
    >
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The administrators could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {!admins && !error && <p role="status">Loading administrators…</p>}

      {admins?.length === 0 && (
        <p className="cs-sheet p-6">
          This organization has no administrator. Add one so that its faculty and recruiters can be approved.
        </p>
      )}

      {admins && admins.length > 0 && (
        <div className="cs-sheet overflow-x-auto">
          <table className="cs-table max-md:block" aria-label="Administrators">
            <thead className="max-md:hidden">
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Role</th>
                <th scope="col">Since</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {admins.map((admin) => {
                const name = adminName(admin);
                return (
                  <tr key={admin.id} className={ROW}>
                    <td className={CELL}>
                      <p className="break-words font-semibold">{name}</p>
                      {admin.email && admin.email !== name && <p className="cs-muted break-all">{admin.email}</p>}
                    </td>
                    <td className={CELL}>
                      <p>{roleLabel(admin.role)}</p>
                      {admin.is_primary_admin && <p className="font-semibold">Primary administrator</p>}
                      {admin.approval_status && admin.approval_status !== 'approved' && (
                        <StatusBadge
                          status={admin.approval_status}
                          label={admin.approval_status === 'pending' ? 'Waiting for approval' : undefined}
                        />
                      )}
                    </td>
                    <td className={`${CELL} md:whitespace-nowrap`}>
                      <span className="cs-muted md:hidden">Since: </span>
                      {formatDate(admin.created_at)}
                    </td>
                    <td className={CELL}>
                      {admin.is_primary_admin ? (
                        <span className="cs-muted text-sm">Choose another primary administrator first</span>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {admin.approval_status === 'approved' && (
                            <button
                              type="button"
                              className="cs-btn cs-btn-quiet cs-btn-small"
                              aria-label={`Make ${name} primary`}
                              onClick={() => setPromoting(admin)}
                            >
                              Make primary
                            </button>
                          )}
                          <button
                            type="button"
                            className="cs-btn cs-btn-danger cs-btn-small"
                            aria-label={`Remove ${name}`}
                            onClick={() => setRemoving(admin)}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <RemoveAdminDialog
        {...dialog}
        admin={removing}
        onClose={() => setRemoving(null)}
        onDone={() => {
          setRemoving(null);
          void load();
        }}
      />
      <MakePrimaryDialog
        {...dialog}
        admin={promoting}
        current={admins?.find((a) => a.is_primary_admin) ?? null}
        onClose={() => setPromoting(null)}
        onDone={() => {
          setPromoting(null);
          void load();
        }}
      />
    </AppShell>
  );
}
