'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { formatDateTime, messageOf, request } from '@/components/features/admin/api';
import { typeLabel, type Organization } from '@/components/features/admin/organization';
import { safeHttpUrl } from '@/lib/privacy/safeUrl';

/** The API's names mislead: active_verifications are verified certificates, pending_approvals are certificates waiting for review. */
interface OrganizationStats {
  total_users: number;
  total_students: number;
  total_faculty: number;
  total_recruiters: number;
  total_certificates: number;
  active_verifications: number;
  pending_approvals: number;
}

export default function OrganizationPage() {
  const orgId = useParams().orgId as string;
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [stats, setStats] = useState<OrganizationStats | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setStatsError(null);
    const [details, figures] = await Promise.allSettled([
      request<Organization>(`/api/v2/admin/super/organizations/${orgId}`),
      request<OrganizationStats>(`/api/v2/admin/super/organizations/${orgId}/stats`),
    ]);
    if (details.status === 'fulfilled') setOrganization(details.value);
    else setError(messageOf(details.reason));
    if (figures.status === 'fulfilled') setStats(figures.value);
    else setStatsError(messageOf(figures.reason));
  }, [orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const base = `/admin/super/organizations/${orgId}`;
  const website = safeHttpUrl(organization?.website);
  const details: Array<[string, ReactNode]> = organization
    ? [
        ['Short name', organization.slug],
        ['State', organization.is_active ? 'Active' : 'Inactive'],
        ['Email', organization.email || 'Not given'],
        ['Phone', organization.phone || 'Not given'],
        [
          'Website',
          website ? (
            <a key="site" href={website} target="_blank" rel="noopener noreferrer" className="cs-link">
              {organization.website}
            </a>
          ) : (
            organization.website || 'Not given'
          ),
        ],
        ...(typeof organization.address === 'string' && organization.address
          ? [['Address', organization.address] as [string, ReactNode]]
          : []),
        ['Created', formatDateTime(organization.created_at)],
        ['Last changed', formatDateTime(organization.updated_at)],
        ['Organization id', organization.id],
      ]
    : [];
  const figures: Array<[string, number]> = stats
    ? [
        ['Students', stats.total_students],
        ['Faculty', stats.total_faculty],
        ['Recruiters', stats.total_recruiters],
        ['Everyone with a role', stats.total_users],
        ['Certificates waiting for review', stats.pending_approvals],
        ['Verified certificates', stats.active_verifications],
        ['All certificates', stats.total_certificates],
      ]
    : [];

  return (
    <AppShell
      role="super"
      title={organization?.name ?? 'Organization'}
      description={organization ? typeLabel(organization.type) : undefined}
      actions={
        organization && (
          <>
            <Link href={`${base}/settings`} className="cs-btn cs-btn-quiet">
              Edit settings
            </Link>
            <Link href={`${base}/admins`} className="cs-btn cs-btn-primary">
              Manage administrators
            </Link>
          </>
        )
      }
    >
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The organization could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>{' '}
          or go to{' '}
          <Link href="/admin/super" className="cs-link">
            all organizations
          </Link>
          .
        </p>
      )}
      {!organization && !error && <p role="status">Loading organization…</p>}

      {organization && (
        <div className="grid grid-cols-1 items-start gap-x-10 gap-y-10 lg:grid-cols-2">
          <section aria-labelledby="details-title">
            <h2 id="details-title" className="cs-h2 mb-3">
              Details
            </h2>
            <dl className="cs-sheet px-5">
              {details.map(([label, value]) => (
                <div key={label} className="border-b border-rule py-3 last:border-b-0 sm:grid sm:grid-cols-[10rem_1fr] sm:gap-4">
                  <dt className="cs-muted">{label}</dt>
                  <dd className="min-w-0 break-words font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="figures-title">
            <h2 id="figures-title" className="cs-h2 mb-3">
              People and certificates
            </h2>
            {statsError && (
              <p role="alert" className="cs-note cs-note-bad">
                The figures could not be loaded. {statsError}
              </p>
            )}
            {stats && (
              <table className="cs-table cs-sheet" aria-labelledby="figures-title">
                <tbody>
                  {figures.map(([label, value]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      <td className="!text-right font-semibold tabular-nums">{value.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
