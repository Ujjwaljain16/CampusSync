'use client';

import { useCallback, useEffect, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { messageOf, request } from '@/components/features/admin/api';
import { ConfirmDialog } from '@/components/features/admin/ConfirmDialog';
import { DeleteOrganizationDialog } from '@/components/features/admin/DeleteOrganizationDialog';
import { Labelled } from '@/components/features/admin/Labelled';
import { OrganizationDomains } from '@/components/features/admin/OrganizationDomains';
import { ORGANIZATION_TYPES, typeLabel, type Organization } from '@/components/features/admin/organization';
import { toast } from '@/components/ui/toast';

const FIELDS = ['name', 'slug', 'type', 'email', 'phone', 'website', 'address'] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;

const valueOf = (organization: Organization, field: Field) => {
  const value = organization[field];
  return typeof value === 'string' ? value : '';
};
const toForm = (organization: Organization) =>
  Object.fromEntries(FIELDS.map((field) => [field, valueOf(organization, field)])) as Form;

export default function OrganizationSettingsPage() {
  const orgId = useParams().orgId as string;
  const router = useRouter();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [asking, setAsking] = useState<'state' | 'delete' | null>(null);

  const base = `/admin/super/organizations/${orgId}`;
  const url = `/api/v2/admin/super/organizations/${orgId}`;

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const loaded = await request<Organization>(url);
      setOrganization(loaded);
      setForm(toForm(loaded));
    } catch (err) {
      setLoadError(messageOf(err));
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  // Only what was edited is sent, so a change someone else made to another field meanwhile is not undone.
  const changes =
    organization && form
      ? Object.fromEntries(FIELDS.filter((f) => form[f] !== valueOf(organization, f)).map((f) => [f, form[f]]))
      : {};
  const changed = Object.keys(changes).length > 0;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (saving || !changed) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await request<Organization>(url, 'PATCH', changes);
      setOrganization(saved);
      setForm(toForm(saved));
      toast.success('Changes saved', saved.name);
    } catch (err) {
      setSaveError(`The changes were not saved. ${messageOf(err)}`);
    } finally {
      setSaving(false);
    }
  }

  async function switchState() {
    if (!organization) return;
    // Unsaved text in the form above is left alone.
    const saved = await request<Organization>(url, 'PATCH', { is_active: !organization.is_active });
    setOrganization(saved);
    setAsking(null);
    toast.success(saved.is_active ? 'Organization activated' : 'Organization deactivated', saved.name);
  }

  const change = (field: Field, value: string) => setForm((prev) => prev && { ...prev, [field]: value });

  const input = (field: Field, label: string, attributes: InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Labelled id={field} label={label} hint={hint}>
      <input
        id={field}
        className="cs-input"
        value={form?.[field] ?? ''}
        onChange={(e) => change(field, e.target.value)}
        aria-describedby={hint ? `${field}-hint` : undefined}
        autoComplete="off"
        {...attributes}
      />
    </Labelled>
  );

  const types = Object.keys(ORGANIZATION_TYPES);
  if (organization && !types.includes(organization.type)) types.push(organization.type);

  return (
    <AppShell
      role="super"
      title="Organization settings"
      description={
        organization && (
          <Link href={base} className="cs-link">
            {organization.name}
          </Link>
        )
      }
    >
      {loadError && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The settings could not be loaded. {loadError}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {!organization && !loadError && <p role="status">Loading settings…</p>}

      {organization && form && (
        <div className="max-w-4xl space-y-10">
          <form onSubmit={save} aria-label="Details" className="space-y-5">
            <fieldset disabled={saving} className="cs-sheet p-5 sm:p-7">
              <legend className="sr-only">Details</legend>
              <h2 className="cs-h2 mb-5">Details</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                {input('name', 'Name', { required: true, maxLength: 200 })}
                {input(
                  'slug',
                  'Short name',
                  {
                    required: true,
                    maxLength: 100,
                    onChange: (e) => change('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-')),
                  },
                  'Unique. Lowercase letters, digits and hyphens. Helps you find it in the list of organizations.'
                )}
                <Labelled id="type" label="Type" hint="Recruiters can filter organizations by it.">
                  <select
                    id="type"
                    className="cs-input"
                    value={form.type}
                    onChange={(e) => change('type', e.target.value)}
                    aria-describedby="type-hint"
                  >
                    {types.map((value) => (
                      <option key={value} value={value}>
                        {typeLabel(value)}
                      </option>
                    ))}
                  </select>
                </Labelled>
                {input('email', 'Contact email', { type: 'email', required: true }, 'Recruiters see it when they ask for access.')}
                {input('phone', 'Phone (optional)', { type: 'tel' })}
                {input('website', 'Website (optional)', { type: 'url', placeholder: 'https://university.example' })}
                <div className="sm:col-span-2">
                  <Labelled id="address" label="Address (optional)">
                    <textarea
                      id="address"
                      className="cs-input"
                      rows={3}
                      value={form.address}
                      onChange={(e) => change('address', e.target.value)}
                    />
                  </Labelled>
                </div>
              </div>
            </fieldset>
            {saveError && (
              <p role="alert" className="cs-note cs-note-bad">
                {saveError}
              </p>
            )}
            <button type="submit" className="cs-btn cs-btn-primary" disabled={saving || !changed}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </form>

          <OrganizationDomains organization={organization} />

          <section aria-labelledby="state-title">
            <h2 id="state-title" className="cs-h2">
              {organization.is_active ? 'Deactivate' : 'Activate'}
            </h2>
            <p className="cs-muted mb-4 mt-1 max-w-2xl">
              {organization.is_active
                ? 'Stops new sign-ups and hides the organization from recruiters. Can be undone.'
                : 'This organization is inactive: nobody can sign up for it and recruiters cannot find it.'}
            </p>
            <button type="button" className="cs-btn cs-btn-quiet" onClick={() => setAsking('state')}>
              {organization.is_active ? 'Deactivate organization' : 'Activate organization'}
            </button>
          </section>

          <section aria-labelledby="delete-title">
            <h2 id="delete-title" className="cs-h2">
              Delete
            </h2>
            <p className="cs-muted mb-4 mt-1 max-w-2xl">
              Only for an organization without certificates, such as one created by mistake. Cannot be undone.
            </p>
            <button type="button" className="cs-btn cs-btn-danger" onClick={() => setAsking('delete')}>
              Delete organization
            </button>
          </section>

          <ConfirmDialog
            open={asking === 'state'}
            title={`${organization.is_active ? 'Deactivate' : 'Activate'} ${organization.name}?`}
            confirmLabel={organization.is_active ? 'Deactivate' : 'Activate'}
            busyLabel={organization.is_active ? 'Deactivating…' : 'Activating…'}
            danger={organization.is_active}
            onConfirm={switchState}
            onClose={() => setAsking(null)}
          >
            {organization.is_active ? (
              <>
                <p>
                  Students and faculty can no longer sign up with its email domains, and recruiters can no longer find it or ask for
                  access.
                </p>
                <p>
                  People who already have a role keep it and can still sign in. Issued credentials stay valid. You can activate it
                  again at any time.
                </p>
              </>
            ) : (
              <p>
                Students and faculty can sign up with its email domains again, and recruiters can find it and ask for access.
              </p>
            )}
          </ConfirmDialog>
          <DeleteOrganizationDialog
            organization={organization}
            open={asking === 'delete'}
            onClose={() => setAsking(null)}
            onDeleted={() => router.push('/admin/super')}
          />
        </div>
      )}
    </AppShell>
  );
}
