'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiFetchJson, ApiError } from '@/lib/apiClient';
import { toast } from '@/components/ui/toast';
import { EMPTY_PROFILE, ProfileFields, profilePayload, type ProfileFormValues } from './ProfileFields';
import type { StudentProfile } from './types';

type State =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'error' }
  | { kind: 'ready'; profile: StudentProfile };

const ROWS: Array<[keyof StudentProfile, string]> = [
  ['full_name', 'Full name'],
  ['university', 'University'],
  ['major', 'Major'],
  ['graduation_year', 'Graduation year'],
  ['location', 'Location'],
  ['gpa', 'GPA'],
];

function toForm(profile: StudentProfile): ProfileFormValues {
  const values = { ...EMPTY_PROFILE };
  for (const key of Object.keys(values) as Array<keyof ProfileFormValues>) values[key] = profile[key]?.toString() ?? '';
  return values;
}

export function ProfileSection() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      setState({ kind: 'ready', profile: await apiFetchJson<StudentProfile>('/api/profile/complete') });
    } catch (e) {
      setState({ kind: e instanceof ApiError && e.status === 404 ? 'missing' : 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section aria-labelledby="profile-heading" className="mt-12">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id="profile-heading" className="cs-h2">
          Your profile
        </h2>
        {state.kind === 'ready' && !editing && (
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" onClick={() => setEditing(true)}>
            Edit profile
          </button>
        )}
      </div>

      {state.kind === 'loading' && <p role="status">Loading your profile…</p>}
      {state.kind === 'missing' && (
        <p className="cs-note">
          Your profile is not set up yet.{' '}
          <Link href="/onboarding" className="cs-link">
            Complete your profile
          </Link>
        </p>
      )}
      {state.kind === 'error' && (
        <p role="alert" className="cs-note cs-note-bad">
          Your profile could not be loaded.{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {state.kind === 'ready' && editing && (
        <ProfileForm
          profile={state.profile}
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            void load();
          }}
        />
      )}
      {state.kind === 'ready' && !editing && (
        <dl className="cs-sheet grid gap-x-8 gap-y-4 p-5 sm:grid-cols-2 lg:grid-cols-3">
          {ROWS.map(([key, label]) => (
            <div key={key} className="min-w-0">
              <dt className="cs-muted text-sm">{label}</dt>
              <dd className="break-words font-semibold">{state.profile[key] ?? 'Not given'}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function ProfileForm({ profile, onCancel, onSaved }: { profile: StudentProfile; onCancel: () => void; onSaved: () => void }) {
  const [values, setValues] = useState(() => toForm(profile));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetchJson('/api/profile/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profilePayload(values)),
      });
      toast.success('Profile saved');
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Edit profile" className="cs-sheet space-y-5 p-5">
      <ProfileFields values={values} onChange={setValues} />
      <p className="cs-muted text-sm">A saved value can be changed but not cleared: leaving a field blank keeps what was there.</p>
      {error && (
        <p role="alert" className="cs-note cs-note-bad">
          Your profile was not saved. {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving || !values.full_name.trim()} className="cs-btn cs-btn-primary">
          {saving ? 'Saving…' : 'Save profile'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className="cs-btn cs-btn-quiet">
          Cancel
        </button>
      </div>
    </form>
  );
}
