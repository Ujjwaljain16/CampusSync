'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell, StatusBadge } from '@/components/app';
import { toast } from '@/components/ui/toast';
import { callApi, formatDate, messageOf } from '@/components/features/faculty/api';

interface Organization {
  id: string;
  name: string;
  type: string;
  email: string | null;
  student_count: number;
}

interface AccessRequest {
  organization_id: string;
  status: 'pending' | 'approved' | 'denied';
  requested_at: string;
  reason: string | null;
}

const TYPES = ['university', 'college', 'school', 'institute', 'enterprise'];
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function RecruiterOrganizationsPage() {
  const [organizations, setOrganizations] = useState<Organization[] | null>(null);
  /** null: the request states could not be loaded, so nothing may be claimed about them. */
  const [requests, setRequests] = useState<Record<string, AccessRequest> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [orgs, mine] = await Promise.allSettled([
      callApi<Organization[] | null>('/api/recruiter/organizations'),
      callApi<AccessRequest[] | null>('/api/recruiter/access-requests'),
    ]);
    if (orgs.status === 'fulfilled') setOrganizations(orgs.value ?? []);
    else setError(`The organizations could not be loaded. ${messageOf(orgs.reason)}`);
    if (mine.status === 'fulfilled') {
      setRequests(Object.fromEntries((mine.value ?? []).map((r) => [r.organization_id, r])));
    } else {
      setRequests(null);
      if (orgs.status === 'fulfilled') setError(`Your access requests could not be loaded. ${messageOf(mine.reason)}`);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function requestAccess(org: Organization) {
    setRequesting(org.id);
    setError(null);
    try {
      const saved = await callApi<AccessRequest>('/api/recruiter/access-requests', { organization_id: org.id });
      setRequests((prev) => ({ ...prev, [org.id]: saved }));
      toast.success('Access requested', `An administrator of ${org.name} decides.`);
    } catch (e) {
      setError(`Access to ${org.name} was not requested. ${messageOf(e)}`);
    } finally {
      setRequesting(null);
    }
  }

  const term = query.trim().toLowerCase();
  const visible = (organizations ?? []).filter(
    (o) => (type === 'all' || o.type === type) && (!term || `${o.name} ${o.email ?? ''} ${o.type}`.toLowerCase().includes(term))
  );

  return (
    <AppShell
      role="recruiter"
      title="Organizations"
      description="You see an organization's students after one of its administrators approves your request. Refresh this page to see new decisions."
      actions={
        <button type="button" className="cs-btn cs-btn-quiet" onClick={() => void load()} disabled={loading}>
          {loading && organizations ? 'Refreshing' : 'Refresh'}
        </button>
      }
    >
      {error && <p role="alert" className="cs-note cs-note-bad mb-6">{error}</p>}
      {!organizations && loading && <p role="status" className="cs-muted">Loading organizations</p>}
      {organizations?.length === 0 && (
        <p className="cs-sheet p-6">No organization uses CampusSync yet. Check again later.</p>
      )}

      {organizations && organizations.length > 0 && (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div>
              <label className="cs-label" htmlFor="org-search">Name or email</label>
              <input id="org-search" type="search" className="cs-input" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
            <div>
              <label className="cs-label" htmlFor="org-type">Type</label>
              <select id="org-type" className="cs-input" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="all">All types</option>
                {TYPES.map((t) => (
                  <option key={t} value={t}>{sentence(t)}</option>
                ))}
              </select>
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="cs-sheet p-6">No organization matches. Try a shorter name or all types.</p>
          ) : (
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table">
                <thead>
                  <tr>
                    <th scope="col">Organization</th>
                    <th scope="col">Students</th>
                    <th scope="col">Your access</th>
                    <th scope="col"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((org) => {
                    const request = requests?.[org.id];
                    return (
                      <tr key={org.id}>
                        <td className="min-w-52">
                          <span className="block font-semibold">{org.name}</span>
                          <span className="cs-muted block text-sm">{sentence(org.type)}</span>
                          {org.email && <span className="cs-muted block break-all text-sm">{org.email}</span>}
                        </td>
                        <td className="tabular-nums">{org.student_count}</td>
                        <td>
                          {request ? (
                            <>
                              <StatusBadge
                                status={request.status}
                                label={request.status === 'pending' ? 'Waiting for approval' : undefined}
                              />
                              <span className="cs-muted mt-1 block whitespace-nowrap text-sm">
                                Requested {formatDate(request.requested_at)}
                              </span>
                              {request.reason && <span className="mt-1 block text-sm">Reason: {request.reason}</span>}
                            </>
                          ) : (
                            <span className="cs-muted">{requests ? 'None' : 'Not known'}</span>
                          )}
                        </td>
                        <td className="text-right">
                          {request?.status === 'approved' && (
                            <Link href={`/recruiter/dashboard?org=${org.id}`} aria-label={`View candidates of ${org.name}`} className="cs-btn cs-btn-quiet cs-btn-small whitespace-nowrap">
                              View candidates
                            </Link>
                          )}
                          {requests && (!request || request.status === 'denied') && (
                            <button
                              type="button"
                              className="cs-btn cs-btn-quiet cs-btn-small whitespace-nowrap"
                              aria-label={`${request ? 'Request access again' : 'Request access'} to ${org.name}`}
                              disabled={requesting !== null}
                              onClick={() => void requestAccess(org)}
                            >
                              {requesting === org.id ? 'Requesting access' : request ? 'Request access again' : 'Request access'}
                            </button>
                          )}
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
