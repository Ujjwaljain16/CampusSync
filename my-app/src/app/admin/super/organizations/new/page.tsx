'use client';

import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/app';
import { messageOf, request } from '@/components/features/admin/api';
import { Labelled } from '@/components/features/admin/Labelled';
import { ORGANIZATION_TYPES } from '@/components/features/admin/organization';
import { toast } from '@/components/ui/toast';
import { ApiError } from '@/lib/apiClient';

const TIMEZONES = ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'Asia/Singapore'];

const EMPTY = {
  name: '',
  slug: '',
  type: 'institute',
  email: '',
  phone: '',
  website: '',
  timezone: TIMEZONES[0],
  allowedDomains: '',
  adminEmail: '',
  adminName: '',
  adminPassword: '',
};
type Field = keyof typeof EMPTY;

const toSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export default function NewOrganizationPage() {
  const router = useRouter();
  const [form, setForm] = useState(EMPTY);
  const [slugEdited, setSlugEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  /** Set once the organization exists, so that a retry only adds the administrator. */
  const [createdId, setCreatedId] = useState<string | null>(null);

  function change(field: Field, value: string) {
    setForm((prev) => ({ ...prev, [field]: value, ...(field === 'name' && !slugEdited ? { slug: toSlug(value) } : {}) }));
    if (field === 'slug') {
      setSlugEdited(true);
      setSuggestions([]);
    }
  }

  async function createOrganization(): Promise<string> {
    const answer = await request<{ organization: { id: string } }>('/api/v2/admin/super/organizations', 'POST', {
      name: form.name,
      slug: form.slug,
      type: form.type,
      email: form.email,
      phone: form.phone,
      website: form.website,
      settings: {
        timezone: form.timezone,
        language: 'en',
        allowed_email_domains: form.allowedDomains
          .split(',')
          .map((d) => d.trim())
          .filter(Boolean),
        require_email_verification: true,
      },
    });
    return answer.organization.id;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    setSuggestions([]);

    let organizationId = createdId;
    try {
      if (!organizationId) {
        organizationId = await createOrganization();
        setCreatedId(organizationId);
      }
    } catch (err) {
      const answer = (err instanceof ApiError ? err.details : null) as { suggestions?: string[]; domain?: string } | null;
      setSuggestions(answer?.suggestions ?? []);
      setError(`The organization was not created. ${messageOf(err)}${answer?.domain ? ` (${answer.domain})` : ''}`);
      setSaving(false);
      return;
    }

    try {
      await request('/api/v2/admin/super/organizations/admins', 'POST', {
        organizationId,
        email: form.adminEmail,
        name: form.adminName,
        password: form.adminPassword,
      });
      toast.success('Organization created', form.name);
      router.push('/admin/super');
    } catch (err) {
      setError(`The organization was created, but its administrator was not added. ${messageOf(err)} Correct the administrator below and try again.`);
    } finally {
      setSaving(false);
    }
  }

  const input = (field: Field, label: string, attributes: InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <Labelled id={field} label={label} hint={hint}>
      <input
        id={field}
        className="cs-input"
        value={form[field]}
        onChange={(e) => change(field, e.target.value)}
        aria-describedby={hint ? `${field}-hint` : undefined}
        autoComplete="off"
        {...attributes}
      />
    </Labelled>
  );

  return (
    <AppShell role="super" title="New organization" description="Creates the organization and the account of its first administrator.">
      <form onSubmit={submit} className="max-w-4xl space-y-8">
        <fieldset disabled={saving || createdId !== null} className="cs-sheet p-5 sm:p-7">
          <legend className="sr-only">Organization</legend>
          <h2 className="cs-h2 mb-5">Organization</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            {input('name', 'Name', { required: true, maxLength: 200 })}
            {input('slug', 'Short name', { required: true, maxLength: 100 }, 'Unique. Lowercase letters, digits and hyphens.')}
            <Labelled id="type" label="Type">
              <select id="type" className="cs-input" value={form.type} onChange={(e) => change('type', e.target.value)}>
                {Object.entries(ORGANIZATION_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </Labelled>
            {input('email', 'Contact email', { type: 'email', required: true })}
            {input(
              'allowedDomains',
              'Email domains that can sign up',
              { required: true, placeholder: 'university.example, students.university.example' },
              'Separate several with commas.'
            )}
            <Labelled id="timezone" label="Time zone">
              <select id="timezone" className="cs-input" value={form.timezone} onChange={(e) => change('timezone', e.target.value)}>
                {TIMEZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone.replace('_', ' ')}
                  </option>
                ))}
              </select>
            </Labelled>
            {input('phone', 'Phone (optional)', { type: 'tel' })}
            {input('website', 'Website (optional)', { type: 'url', placeholder: 'https://university.example' })}
          </div>
        </fieldset>

        <fieldset disabled={saving} className="cs-sheet p-5 sm:p-7">
          <legend className="sr-only">First administrator</legend>
          <h2 className="cs-h2">First administrator</h2>
          <p className="cs-muted mb-5 mt-1">Approves faculty and recruiters, and manages the people of this organization.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {input('adminName', 'Administrator name', { required: true, maxLength: 200 })}
            {input('adminEmail', 'Administrator email', { type: 'email', required: true })}
            {input(
              'adminPassword',
              'Temporary password',
              { type: 'password', required: true, minLength: 8, autoComplete: 'new-password' },
              'At least 8 characters. No email is sent: give it to them yourself and ask them to change it. An account that already exists keeps its password.'
            )}
          </div>
        </fieldset>

        {error && (
          <div role="alert" className="cs-note cs-note-bad">
            <p>{error}</p>
            {suggestions.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span>Short names that may be free:</span>
                {suggestions.map((slug) => (
                  <button
                    key={slug}
                    type="button"
                    className="cs-btn cs-btn-quiet cs-btn-small"
                    onClick={() => {
                      change('slug', slug);
                      setError(null);
                    }}
                  >
                    {slug}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="cs-btn cs-btn-primary" disabled={saving}>
            {createdId ? (saving ? 'Adding administrator…' : 'Add administrator') : saving ? 'Creating…' : 'Create organization'}
          </button>
          <Link href={createdId ? `/admin/super/organizations/${createdId}` : '/admin/super'} className="cs-btn cs-btn-quiet">
            {createdId ? 'Open organization' : 'Cancel'}
          </Link>
        </div>
      </form>
    </AppShell>
  );
}
