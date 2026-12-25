'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { loadPeople, nameOf, optionsFor, personKey, roleLabel, type Person } from '@/components/features/admin/people';
import { ChangeRoleDialog, RemoveRoleDialog } from '@/components/features/admin/RoleDialogs';
import { CELL, ROW } from '@/components/features/admin/styles';
import { useAdminSession } from '@/components/features/admin/useAdminSession';

export default function AdminPeoplePage() {
  const { session, shell } = useAdminSession();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [changing, setChanging] = useState<Person | null>(null);
  const [removing, setRemoving] = useState<Person | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPeople(await loadPeople());
    } catch (e) {
      setError(messageOf(e));
    }
    try {
      setWaiting((await request<unknown[]>('/api/admin/faculty-approvals?status=pending')).length);
    } catch {
      setWaiting(0);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const roles = useMemo(() => [...new Set((people ?? []).map((p) => p.role))].sort(), [people]);
  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return (people ?? []).filter(
      (p) =>
        (roleFilter === 'all' || p.role === roleFilter) &&
        `${p.auth_users?.full_name ?? ''} ${p.auth_users?.email ?? ''}`.toLowerCase().includes(words)
    );
  }, [people, search, roleFilter]);

  function done() {
    setChanging(null);
    setRemoving(null);
    void load();
  }

  return (
    <AppShell role={shell} title="People" description="Everyone with a role, and what they are allowed to do.">
      {waiting > 0 && (
        <p className="cs-note mb-5">
          {waiting === 1 ? '1 person is' : `${waiting} people are`} waiting for approval.{' '}
          <Link href="/admin/faculty-approvals" className="cs-link">
            Review requests
          </Link>
        </p>
      )}
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The list could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {people === null && !error && <p role="status">Loading people…</p>}
      {people?.length === 0 && (
        <p className="cs-sheet p-6">Nobody has a role yet. People appear here after they create an account.</p>
      )}

      {people && people.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-80">
              <label htmlFor="people-search" className="cs-label">
                Search by name or email
              </label>
              <input id="people-search" type="search" className="cs-input" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="w-full sm:w-60">
              <label htmlFor="people-role" className="cs-label">
                Role
              </label>
              <select id="people-role" className="cs-input" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="all">All roles</option>
                {roles.map((role) => (
                  <option key={role} value={role}>
                    {roleLabel(role)}
                  </option>
                ))}
              </select>
            </div>
            <p role="status" className="cs-muted pb-2.5">
              {shown.length === people.length ? `${people.length} in total` : `${shown.length} of ${people.length}`}
            </p>
          </div>

          {shown.length === 0 ? (
            <p className="cs-sheet p-6">Nobody matches. Change the search or choose another role.</p>
          ) : (
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table max-md:block" aria-label="People">
                <thead className="max-md:hidden">
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Role</th>
                    <th scope="col">Last changed</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody className="max-md:block">
                  {shown.map((person) => {
                    const options = optionsFor(person, session);
                    const name = nameOf(person);
                    return (
                      <tr key={personKey(person)} className={ROW}>
                        <td className={`${CELL} md:w-2/5`}>
                          <p className="break-words font-semibold">{name}</p>
                          {person.auth_users?.email && person.auth_users.email !== name && (
                            <p className="cs-muted break-all">{person.auth_users.email}</p>
                          )}
                          {shell === 'super' && person.organization_id && (
                            <Link href={`/admin/super/organizations/${person.organization_id}`} className="cs-link text-sm">
                              Open organization
                            </Link>
                          )}
                        </td>
                        <td className={CELL}>
                          <p>{roleLabel(person.role)}</p>
                          {person.approval_status === 'pending' && <StatusBadge status="pending" label="Waiting for approval" />}
                          {person.approval_status === 'denied' && <StatusBadge status="denied" />}
                        </td>
                        <td className={`${CELL} md:whitespace-nowrap`}>
                          <span className="cs-muted md:hidden">Last changed: </span>
                          {formatDate(person.updated_at)}
                        </td>
                        <td className={CELL}>
                          {options.locked ? (
                            <p className="cs-muted text-sm">{options.locked}</p>
                          ) : (
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                              {options.roles.length > 0 && (
                                <button
                                  type="button"
                                  className="cs-btn cs-btn-quiet cs-btn-small"
                                  aria-label={`Change role of ${name}`}
                                  onClick={() => setChanging(person)}
                                >
                                  Change role
                                </button>
                              )}
                              {person.role === 'recruiter' && (
                                <Link
                                  href="/admin/faculty-approvals?status=all&role=recruiter"
                                  className="cs-link py-1 text-sm"
                                  aria-label={`Manage access of ${name}`}
                                >
                                  Manage access
                                </Link>
                              )}
                              {options.canRemove && (
                                <button
                                  type="button"
                                  className="cs-link py-1 text-sm"
                                  aria-label={`Remove role of ${name}`}
                                  onClick={() => setRemoving(person)}
                                >
                                  Remove role
                                </button>
                              )}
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
        </>
      )}

      <ChangeRoleDialog
        person={changing}
        roles={changing ? optionsFor(changing, session).roles : []}
        onClose={() => setChanging(null)}
        onDone={done}
      />
      <RemoveRoleDialog person={removing} onClose={() => setRemoving(null)} onDone={done} />
    </AppShell>
  );
}
