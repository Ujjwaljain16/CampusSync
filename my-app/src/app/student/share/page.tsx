'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { AppShell } from '@/components/app';
import { CopyField } from '@/components/features/student/CopyField';
import { formatDate } from '@/components/features/student/format';
import { apiFetchJson, ApiError } from '@/lib/apiClient';
import { generateHolderKey, present } from '@/lib/sdjwt';

interface CertRow {
  id: string;
  title: string;
  institution: string;
  date_issued: string;
  verification_status: string;
}

interface IssueResponse {
  sdJwt: string;
  disclosable: string[];
  expiresAt: string;
}

interface ShareResult {
  url: string;
  revealed: string[];
  expiresAt: string;
  bound: boolean;
}

const CLAIM_OPTIONS: Array<{ name: string; label: string; hint: string }> = [
  { name: 'title', label: 'Credential title', hint: 'e.g. "BSc Computer Science"' },
  { name: 'institution', label: 'Institution', hint: 'The issuing institution' },
  { name: 'date_issued', label: 'Date issued', hint: 'When the certificate was issued' },
  { name: 'certificate_id', label: 'Certificate reference id', hint: 'The internal id of this certificate' },
];

function randomNonce(): string {
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Student-controlled selective disclosure. The full SD-JWT (with every
 * disclosure) is fetched from the server over the authenticated session and
 * lives only in this tab. The presentation is built HERE in the browser from
 * the claims the student ticks, and the share link carries it in the URL
 * fragment, which browsers never send to any server.
 */
export default function StudentSharePage() {
  const baseId = useId();
  const [certs, setCerts] = useState<CertRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string>('');
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [bind, setBind] = useState(false);
  const [audience, setAudience] = useState('');
  const [nonce, setNonce] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ShareResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await apiFetchJson<CertRow[]>('/api/certificates/mine');
      const verified = (Array.isArray(rows) ? rows : []).filter((r) => r.verification_status === 'verified');
      setCerts(verified);
      const preselect = new URLSearchParams(window.location.search).get('cert');
      if (preselect && verified.some((c) => c.id === preselect)) setSelected(preselect);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load your certificates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const chosen = CLAIM_OPTIONS.filter((c) => reveal[c.name]).map((c) => c.name);

  async function createLink() {
    setError(null);
    setResult(null);
    if (!selected) {
      setError('Choose a certificate first.');
      return;
    }
    setBusy(true);
    try {
      const holder = bind ? await generateHolderKey() : null;
      const issued = await apiFetchJson<IssueResponse>('/api/credentials/sd/issue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ certificateId: selected, ...(holder ? { holderPublicJwk: holder.publicJwk } : {}) }),
      });
      const available = new Set(issued.disclosable);
      const revealNow = chosen.filter((n) => available.has(n));
      const aud = audience.trim() || undefined;
      const non = bind ? nonce.trim() || randomNonce() : undefined;
      const presentation = await present(issued.sdJwt, {
        reveal: revealNow,
        holderKey: holder?.privateKey,
        audience: bind ? aud : undefined,
        nonce: non,
      });
      // The full SD-JWT (all disclosures) is dropped here; only the presentation is kept.
      setResult({
        url: `${window.location.origin}/verify/sd#${presentation}`,
        revealed: revealNow,
        expiresAt: issued.expiresAt,
        bound: Boolean(holder),
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the share link. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const labelOf = (name: string) => CLAIM_OPTIONS.find((c) => c.name === name)?.label ?? name;

  return (
    <AppShell
      role="student"
      title="Share selected facts"
      description="Choose what the recipient can see. Anything you leave unticked is not in the link, so it cannot be recovered from it. The recipient can check that the issuer signed what you reveal."
    >
      <div className="max-w-3xl">
        {error && (
          <p role="alert" className="cs-note cs-note-bad mb-5">
            {error}
          </p>
        )}

        {loading ? (
          <p role="status">Loading your certificates…</p>
        ) : certs.length === 0 ? (
          !error && <p>You have no verified certificates to share. A certificate can be shared once a faculty member approves it.</p>
        ) : (
          <form
            className="cs-sheet space-y-7 p-5 sm:p-7"
            onSubmit={(e) => {
              e.preventDefault();
              void createLink();
            }}
          >
            <div>
              <label htmlFor={`${baseId}-cert`} className="cs-label">
                Certificate
              </label>
              <select
                id={`${baseId}-cert`}
                className="cs-input"
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setResult(null);
                }}
              >
                <option value="">Select a verified certificate</option>
                {certs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}, {c.institution}
                  </option>
                ))}
              </select>
            </div>

            <fieldset>
              <legend className="font-semibold">Facts to reveal</legend>
              <p className="cs-muted mt-1 text-sm">Your name, email and phone are never part of this credential.</p>
              <div className="mt-3 space-y-3">
                {CLAIM_OPTIONS.map((c) => (
                  <div key={c.name} className="flex items-start gap-3">
                    <input
                      id={`${baseId}-${c.name}`}
                      type="checkbox"
                      className="mt-1 size-5 shrink-0 accent-action"
                      checked={Boolean(reveal[c.name])}
                      onChange={(e) => {
                        setReveal((prev) => ({ ...prev, [c.name]: e.target.checked }));
                        setResult(null);
                      }}
                    />
                    <label htmlFor={`${baseId}-${c.name}`}>
                      {c.label}
                      <span className="cs-muted block text-sm">{c.hint}</span>
                    </label>
                  </div>
                ))}
              </div>
            </fieldset>

            <fieldset>
              <legend className="font-semibold">Recipient label (optional)</legend>
              <div className="mt-3 flex items-start gap-3">
                <input
                  id={`${baseId}-bind`}
                  type="checkbox"
                  className="mt-1 size-5 shrink-0 accent-action"
                  checked={bind}
                  onChange={(e) => {
                    setBind(e.target.checked);
                    setResult(null);
                  }}
                />
                <label htmlFor={`${baseId}-bind`}>
                  Sign a recipient label into the link
                  <span className="cs-muted block text-sm">
                    A one-time key made in this browser signs the audience and nonce below together with what you reveal.
                    It is a label, not a lock: anyone who has the link can still open it.
                  </span>
                </label>
              </div>
              {bind && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${baseId}-aud`} className="cs-label">
                      Audience, for example a company
                    </label>
                    <input
                      id={`${baseId}-aud`}
                      className="cs-input"
                      value={audience}
                      maxLength={200}
                      onChange={(e) => {
                        setAudience(e.target.value);
                        setResult(null);
                      }}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-nonce`} className="cs-label">
                      Nonce (generated if left empty)
                    </label>
                    <input
                      id={`${baseId}-nonce`}
                      className="cs-input"
                      value={nonce}
                      maxLength={200}
                      onChange={(e) => {
                        setNonce(e.target.value);
                        setResult(null);
                      }}
                    />
                  </div>
                </div>
              )}
            </fieldset>

            <button type="submit" disabled={busy || !selected} className="cs-btn cs-btn-primary">
              {busy ? 'Creating link…' : 'Create share link'}
            </button>
          </form>
        )}

        {result && (
          <section aria-labelledby={`${baseId}-result`} className="cs-sheet mt-6 p-5 sm:p-7">
            <h2 id={`${baseId}-result`} className="cs-h2">
              Your share link
            </h2>
            <p className="mb-4 mt-2">
              Reveals: {result.revealed.length > 0 ? result.revealed.map(labelOf).join(', ') : 'only that a valid credential exists'}.
              {result.bound ? ' Signed with a recipient label.' : ''} Expires {formatDate(result.expiresAt)}.
            </p>
            <CopyField key={result.url} label="Link" value={result.url} copyLabel="Copy link" />
            <ul className="cs-muted mt-3 list-disc space-y-1 pl-5 text-sm">
              <li>The revealed facts are in the part of the link after the # sign, which browsers never send to a server.</li>
              <li>Anyone with the link can read the revealed facts, even after it expires or the credential is revoked. After that the check fails.</li>
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
