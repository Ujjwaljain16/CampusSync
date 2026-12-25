'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { AppShell } from '@/components/app';
import { CopyField } from '@/components/features/student/CopyField';
import { apiFetch, apiFetchJson, ApiError } from '@/lib/apiClient';

interface PrivacyProfile {
  id?: string;
  full_name?: string | null;
  public_portfolio_enabled: boolean;
  recruiter_share_contact: boolean;
}

type Notice = { kind: 'success' | 'error' | 'warning'; text: string } | null;

/**
 * Student-controlled visibility. Both switches default to OFF:
 *  - public portfolio: anyone with the link can see your VERIFIED certificates (title, institution, date).
 *  - recruiter contact sharing: approved recruiters of your organization may see your email, phone,
 *    GPA and profile links. Without it they only see verified certificates and basic profile fields.
 */
export default function StudentPrivacyPage() {
  const portfolioId = useId();
  const contactId = useId();
  const [profile, setProfile] = useState<PrivacyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetchJson<PrivacyProfile>('/api/profile/complete');
      setProfile({
        id: data.id,
        full_name: data.full_name ?? null,
        public_portfolio_enabled: data.public_portfolio_enabled === true,
        recruiter_share_contact: data.recruiter_share_contact === true,
      });
      setNotice(null);
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof ApiError && err.status === 404
          ? 'Complete your profile first, then come back to manage privacy.'
          : 'Your privacy settings could not be loaded. Reload the page to try again.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function update(change: Partial<Pick<PrivacyProfile, 'public_portfolio_enabled' | 'recruiter_share_contact'>>) {
    if (!profile || saving) return;
    const name = (profile.full_name ?? '').trim();
    if (!name) {
      setNotice({ kind: 'error', text: 'Add your full name to your profile before changing privacy settings.' });
      return;
    }
    const next = { ...profile, ...change };
    setSaving(true);
    setNotice(null);
    try {
      const response = await apiFetch('/api/profile/complete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: name,
          public_portfolio_enabled: next.public_portfolio_enabled,
          recruiter_share_contact: next.recruiter_share_contact,
        }),
      });
      const body = (await response.json().catch(() => null)) as
        | { error?: string; warnings?: Array<{ message?: string }> }
        | null;
      if (!response.ok) {
        setNotice({ kind: 'error', text: body?.error ?? 'Your settings were not saved. Try again.' });
        return;
      }
      if (body?.warnings && body.warnings.length > 0) {
        // The visibility columns are not available yet: nothing was changed, so do not pretend it was.
        setNotice({
          kind: 'warning',
          text: 'Privacy settings are not available yet on this deployment. Your choices were not saved, so nothing is shared.',
        });
        return;
      }
      setProfile(next);
      setNotice({ kind: 'success', text: 'Privacy settings saved.' });
    } catch {
      setNotice({ kind: 'error', text: 'Your settings were not saved. Try again.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell role="student" title="Privacy" description="Both settings are off until you turn them on. You can change them at any time.">
      <div aria-live="polite" className="max-w-3xl">
        {notice && (
          <p
            role={notice.kind === 'error' ? 'alert' : 'status'}
            className={`cs-note mb-5 ${notice.kind === 'success' ? 'cs-note-good' : notice.kind === 'error' ? 'cs-note-bad' : ''}`}
          >
            {notice.text}
          </p>
        )}
      </div>

      {loading && <p role="status">Loading your settings…</p>}

      {!loading && profile && (
        <div className="cs-sheet max-w-3xl divide-y divide-rule">
          <section className="p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <input
                id={portfolioId}
                type="checkbox"
                className="mt-1 size-5 shrink-0 accent-action"
                checked={profile.public_portfolio_enabled}
                disabled={saving}
                aria-describedby={`${portfolioId}-text`}
                onChange={(e) => void update({ public_portfolio_enabled: e.target.checked })}
              />
              <div className="min-w-0 flex-1">
                <label htmlFor={portfolioId} className="block font-semibold">
                  Public portfolio
                </label>
                <p id={`${portfolioId}-text`} className="cs-muted mt-1">
                  Anyone with the link can see the title, issuer and date of your verified certificates. The page does not
                  show your name, your files or certificates that are not verified. The signed credentials behind it also
                  contain the descriptions you submitted.
                </p>
                {profile.public_portfolio_enabled && profile.id && (
                  <div className="mt-4">
                    <CopyField
                      label="Your portfolio link"
                      value={`${window.location.origin}/public/portfolio/${profile.id}`}
                      copyLabel="Copy portfolio link"
                    />
                    <a href={`/public/portfolio/${profile.id}`} target="_blank" rel="noopener noreferrer" className="cs-link text-sm">
                      Open your portfolio
                    </a>
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="flex items-start gap-3 p-5 sm:p-6">
            <input
              id={contactId}
              type="checkbox"
              className="mt-1 size-5 shrink-0 accent-action"
              checked={profile.recruiter_share_contact}
              disabled={saving}
              aria-describedby={`${contactId}-text`}
              onChange={(e) => void update({ recruiter_share_contact: e.target.checked })}
            />
            <div className="min-w-0 flex-1">
              <label htmlFor={contactId} className="block font-semibold">
                Share contact details with approved recruiters
              </label>
              <p id={`${contactId}-text`} className="cs-muted mt-1">
                Recruiters approved by your organization can see your email, phone, GPA and profile links. When this is off
                they see only your verified certificates and basic profile.
              </p>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
