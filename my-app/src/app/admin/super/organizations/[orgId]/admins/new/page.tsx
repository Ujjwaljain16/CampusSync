'use client';

import { useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { messageOf, request } from '@/components/features/admin/api';
import { Labelled } from '@/components/features/admin/Labelled';
import type { Organization } from '@/components/features/admin/organization';
import { ROLE_ACCESS, roleLabel } from '@/components/features/admin/people';
import { toast } from '@/components/ui/toast';

const EMPTY = { full_name: '', email: '', password: '' };

interface AddedAdmin {
  is_primary_admin: boolean;
  upgraded_from?: string;
}

export default function AddAdminPage() {
  const orgId = useParams().orgId as string;
  const router = useRouter();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [role, setRole] = useState('org_admin');
  const [primary, setPrimary] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const base = `/admin/super/organizations/${orgId}`;

  useEffect(() => {
    request<Organization>(`/api/v2/admin/super/organizations/${orgId}`)
      .then(setOrganization)
      .catch((err) => setError(`The organization could not be loaded. ${messageOf(err)}`));
  }, [orgId]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const added = await request<AddedAdmin>(`/api/v2/admin/super/organizations/${orgId}/admins`, 'POST', {
        ...form,
        role,
        // the server only accepts an organization administrator as the primary one
        is_primary_admin: role === 'org_admin' && primary,
      });
      const notes = [
        added.is_primary_admin ? 'is the primary administrator' : null,
        added.upgraded_from ? `is no longer a ${added.upgraded_from} here` : null,
      ].filter(Boolean);
      toast.success('Administrator added', notes.length ? `${form.full_name} ${notes.join(' and ')}.` : form.full_name);
      router.push(`${base}/admins`);
    } catch (err) {
      setError(`The administrator was not added. ${messageOf(err)}`);
      setSaving(false);
    }
  }

  const input = (
    field: keyof typeof EMPTY,
    label: string,
    attributes: InputHTMLAttributes<HTMLInputElement> = {},
    hint?: string
  ) => (
    <Labelled id={field} label={label} hint={hint}>
      <input
        id={field}
        className="cs-input"
        required
        value={form[field]}
        onChange={(e) => setForm((prev) => ({ ...prev, [field]: e.target.value }))}
        aria-describedby={hint ? `${field}-hint` : undefined}
        autoComplete="off"
        {...attributes}
      />
    </Labelled>
  );

  return (
    <AppShell
      role="super"
      title="Add administrator"
      description={
        organization && (
          <>
            For{' '}
            <Link href={base} className="cs-link">
              {organization.name}
            </Link>
            . The access is active straight away.
          </>
        )
      }
    >
      <form onSubmit={submit} className="max-w-3xl space-y-6">
        <fieldset disabled={saving} className="cs-sheet p-5 sm:p-7">
          <legend className="sr-only">Administrator</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            {input('full_name', 'Name', { maxLength: 200 })}
            {input('email', 'Email', { type: 'email' }, 'If this person is a student here, the new role replaces that one.')}
            {input(
              'password',
              'Temporary password',
              { type: 'password', minLength: 8, autoComplete: 'new-password' },
              'At least 8 characters. No email is sent: give it to them yourself and ask them to change it. An account that already exists keeps its password.'
            )}
            <Labelled id="role" label="Role" hint={`Can ${ROLE_ACCESS[role]}.`}>
              <select
                id="role"
                className="cs-input"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                aria-describedby="role-hint"
              >
                {['org_admin', 'admin'].map((value) => (
                  <option key={value} value={value}>
                    {roleLabel(value)}
                  </option>
                ))}
              </select>
            </Labelled>
          </div>
          {role === 'org_admin' && (
            <label className="mt-6 flex items-start gap-3">
              <input
                type="checkbox"
                className="mt-1 size-5 shrink-0"
                checked={primary}
                onChange={(e) => setPrimary(e.target.checked)}
                aria-describedby="primary-hint"
              />
              <span>
                <span className="font-semibold">Make this the primary administrator</span>
                <span id="primary-hint" className="cs-muted block text-sm">
                  The primary administrator cannot be removed or demoted. The current one stays an organization administrator but
                  loses that protection. Without a current one, the new person becomes primary either way.
                </span>
              </span>
            </label>
          )}
        </fieldset>

        {error && (
          <p role="alert" className="cs-note cs-note-bad">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="cs-btn cs-btn-primary" disabled={saving}>
            {saving ? 'Adding…' : 'Add administrator'}
          </button>
          <Link href={`${base}/admins`} className="cs-btn cs-btn-quiet">
            Cancel
          </Link>
        </div>
      </form>
    </AppShell>
  );
}
