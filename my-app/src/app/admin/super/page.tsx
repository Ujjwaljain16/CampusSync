'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { plural, typeLabel, type Organization } from '@/components/features/admin/organization';
import { CELL, ROW } from '@/components/features/admin/styles';

interface PlatformStats {
  total_organizations: number;
  total_users: number;
  total_certificates: number;
  /** Despite its name, the API counts certificates that are waiting for review. */
  active_verifications: number;
}

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [recruiters, setRecruiters] = useState(0);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');

  const load = useCallback(async () => {
    setError(null);
    const [list, figures, waiting] = await Promise.allSettled([
      request<Organization[]>('/api/v2/admin/super/organizations'),
      request<PlatformStats>('/api/v2/admin/super/stats'),
      request<unknown[]>('/api/admin/faculty-approvals?status=pending&role=recruiter'),
    ]);
    if (list.status === 'fulfilled') setOrganizations(list.value);
    else setError(messageOf(list.reason));
    if (figures.status === 'fulfilled') setStats(figures.value);
    if (waiting.status === 'fulfilled') setRecruiters(waiting.value.length);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const types = useMemo(() => [...new Set((organizations ?? []).map((o) => o.type))].sort(), [organizations]);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (organizations ?? []).filter(
      (o) => (type === 'all' || o.type === type) && `${o.name} ${o.slug} ${o.email ?? ''}`.toLowerCase().includes(words)
    );
  }, [organizations, search, type]);

  return (
    <AppShell
      role="super"
      title="Organizations"
      description={
        stats
          ? `${plural(stats.total_organizations, 'organization', 'organizations')}, ${plural(stats.total_users, 'role held', 'roles held')}, ${plural(stats.total_certificates, 'certificate', 'certificates')}, ${stats.active_verifications.toLocaleString()} of them waiting for review.`
          : undefined
      }
      actions={
        <Link href="/admin/super/organizations/new" className="cs-btn cs-btn-primary">
          New organization
        </Link>
      }
    >
      {recruiters > 0 && (
        <p className="cs-note mb-5">
          {plural(recruiters, 'recruiter is', 'recruiters are')} waiting for approval.{' '}
          <Link href="/admin/faculty-approvals?role=recruiter" className="cs-link">
            Review requests
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The organizations could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {organizations === null && !error && <p role="status">Loading organizations…</p>}
      {organizations?.length === 0 && (
        <p className="cs-sheet p-6">
          There are no organizations yet. Create one with its first administrator, then people with its email domains can sign up.
        </p>
      )}

      {organizations && organizations.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-80">
              <label htmlFor="org-search" className="cs-label">
                Search by name, short name or email
              </label>
              <input id="org-search" type="search" className="cs-input" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="w-full sm:w-60">
              <label htmlFor="org-type" className="cs-label">
                Type
              </label>
              <select id="org-type" className="cs-input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">All types</option>
                {types.map((t) => (
                  <option key={t} value={t}>
                    {typeLabel(t)}
                  </option>
                ))}
              </select>
            </div>
            <p role="status" className="cs-muted pb-2.5">
              {shown.length === organizations.length ? `${organizations.length} in total` : `${shown.length} of ${organizations.length}`}
            </p>
          </div>

          {shown.length === 0 ? (
            <p className="cs-sheet p-6">No organization matches. Change the search or choose another type.</p>
          ) : (
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table max-md:block" aria-label="Organizations">
                <thead className="max-md:hidden">
                  <tr>
                    <th scope="col">Organization</th>
                    <th scope="col">Type</th>
                    <th scope="col">People</th>
                    <th scope="col">Certificates</th>
                    <th scope="col">Created</th>
                    <th scope="col">Manage</th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {shown.map((org) => {
                    const href = `/admin/super/organizations/${org.id}`;
                    return (
                      <tr key={org.id} className={ROW}>
                        <td className={CELL}>
                          <Link href={href} className="cs-link break-words">
                            {org.name}
                          </Link>
                          {!org.is_active && <span className="cs-status ml-2 bg-paper text-ink-soft">Inactive</span>}
                          <p className="cs-muted break-words">{org.slug}</p>
                          {org.email && <p className="cs-muted break-all">{org.email}</p>}
                        </td>
                        <td className={CELL}>{typeLabel(org.type)}</td>
                        <td className={CELL}>
                          <span className="md:hidden">People: </span>
                          {org.user_count ?? 0}
                          <p className="cs-muted text-sm">
                            {plural(org.student_count ?? 0, 'student', 'students')}, {org.faculty_count ?? 0} faculty
                          </p>
                        </td>
                        <td className={CELL}>
                          <span className="md:hidden">Certificates: </span>
                          {org.certificate_count ?? 0}
                        </td>
                        <td className={`${CELL} md:whitespace-nowrap`}>
                          <span className="cs-muted md:hidden">Created: </span>
                          {formatDate(org.created_at)}
                        </td>
                        <td className={CELL}>
                          <div className="flex flex-wrap gap-x-4 gap-y-2">
                            <Link href={`${href}/admins`} className="cs-link" aria-label={`Administrators of ${org.name}`}>
                              Administrators
                            </Link>
                            <Link href={`${href}/settings`} className="cs-link" aria-label={`Settings of ${org.name}`}>
                              Settings
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
