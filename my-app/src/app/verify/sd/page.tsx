'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { Header, Footer } from '@/components/layout';

interface VerifyData {
  valid: boolean;
  reason: string;
  claims: Record<string, unknown>;
  disclosed: string[];
  notDisclosed: string[];
  keyBound: boolean;
  keyBinding?: { audience?: string; nonce?: string; iat: number } | null;
  issuer: string | null;
  expiresAt: number | null;
  credentialStatus: string;
}

const LABELS: Record<string, string> = {
  title: 'Credential title',
  institution: 'Institution',
  date_issued: 'Date issued',
  certificate_id: 'Certificate reference id',
  degree_level: 'Degree level',
  description: 'Description',
};

const REASONS: Record<string, string> = {
  bad_signature: 'The issuer signature does not match the content.',
  expired: 'This credential has expired.',
  not_yet_valid: 'This credential is not valid yet.',
  credential_revoked: 'The issuer has revoked the underlying credential.',
  credential_inactive: 'The underlying credential is not active.',
  credential_not_found: 'The underlying credential could not be found.',
  revocation_check_failed: 'The revocation status could not be checked, so the credential is treated as not valid.',
  unknown_disclosure_digest: 'A revealed claim was altered or does not belong to this credential.',
  duplicate_disclosure: 'A revealed claim appears more than once.',
  malformed_presentation: 'This link does not contain a readable presentation.',
  key_binding_required: 'The link carries no recipient signature, but you asked for one.',
  kb_audience_mismatch: 'The link was signed for a different audience.',
  kb_nonce_mismatch: 'The link was signed with a different nonce.',
  no_matching_key: 'The signing key is not one this service trusts.',
  issuer_mismatch: 'The credential was not issued by this service.',
  verifier_not_configured: 'Verification is not configured on this server.',
};

function label(name: string): string {
  return LABELS[name] ?? name;
}

function display(value: unknown): string {
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

/**
 * Public verification of a shared credential. The presentation is read from
 * the URL fragment (never sent to a server by the browser); only an explicit
 * POST from this page sends it to the verification endpoint, which does not
 * store or log it.
 */
export default function VerifySdPage() {
  const baseId = useId();
  const [presentation, setPresentation] = useState<string | null>(null);
  const [audience, setAudience] = useState('');
  const [nonce, setNonce] = useState('');
  const [data, setData] = useState<VerifyData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let last: string | null = null;
    const read = () => {
      const raw = window.location.hash.replace(/^#/, '');
      if (raw === last) return; // ignore no-op hashchange events
      last = raw;
      setPresentation(raw);
      setData(null);
      setError(null);
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);

  const verify = useCallback(
    async (p: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/credentials/sd/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            presentation: p,
            ...(audience.trim() ? { audience: audience.trim() } : {}),
            ...(nonce.trim() ? { nonce: nonce.trim() } : {}),
          }),
          cache: 'no-store',
          referrerPolicy: 'no-referrer',
        });
        const json = (await res.json().catch(() => null)) as { data?: VerifyData; error?: string } | null;
        if (!res.ok || !json?.data) {
          setData(null);
          setError(res.status === 429 ? 'Too many checks from here. Wait a minute and try again.' : json?.error ?? 'The check could not be completed. Try again.');
          return;
        }
        setData(json.data);
      } catch {
        setData(null);
        setError('The verification service could not be reached. Try again.');
      } finally {
        setLoading(false);
      }
    },
    [audience, nonce]
  );

  // Verify automatically once a presentation is present in the fragment.
  useEffect(() => {
    if (presentation) void verify(presentation);
    // Intentionally only re-run when the presentation changes; audience/nonce use the button.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presentation]);

  return (
    <div className="cs-page flex flex-col">
      <Header />
      <main className="cs-wrap flex-1 py-10">
        <div className="mx-auto max-w-3xl">
          <h1 className="cs-h1">Verify a shared credential</h1>
          <p className="cs-muted mt-2 max-w-2xl">
            The holder chose which facts to reveal. This page checks the issuer&apos;s signature on those facts and whether
            the credential is still active. Withheld facts are not in the link and cannot be recovered.
          </p>

          {error && (
            <p role="alert" className="cs-note cs-note-bad mt-6">
              {error}
            </p>
          )}

          {presentation === null ? (
            <p className="mt-6">Loading…</p>
          ) : presentation === '' ? (
            <p className="cs-note mt-6">No credential found in this link. Ask the holder to send the full share link.</p>
          ) : (
            <>
              <div role="status" aria-live="polite" className="mt-6">
                {loading && <p>Checking the credential…</p>}
                {!loading && data && <SharedResult data={data} headingId={`${baseId}-result`} />}
              </div>

              <details className="mt-8 border-t border-rule pt-4">
                <summary className="cursor-pointer font-semibold">Check the recipient label (optional)</summary>
                <p className="cs-muted mt-2 text-sm">
                  If the holder agreed an audience or nonce with you, enter it here. The check fails when the link was signed
                  for someone else.
                </p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor={`${baseId}-aud`} className="cs-label">
                      Expected audience
                    </label>
                    <input id={`${baseId}-aud`} className="cs-input" value={audience} onChange={(e) => setAudience(e.target.value)} />
                  </div>
                  <div>
                    <label htmlFor={`${baseId}-nonce`} className="cs-label">
                      Expected nonce
                    </label>
                    <input id={`${baseId}-nonce`} className="cs-input" value={nonce} onChange={(e) => setNonce(e.target.value)} />
                  </div>
                </div>
                <button type="button" className="cs-btn cs-btn-quiet mt-4" disabled={loading} onClick={() => void verify(presentation)}>
                  Verify again
                </button>
              </details>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function SharedResult({ data, headingId }: { data: VerifyData; headingId: string }) {
  const recipientLabel = data.keyBound
    ? `Signed by the holder${data.keyBinding?.audience ? ` for "${data.keyBinding.audience}"` : ''}${data.keyBinding?.nonce ? ` (nonce ${data.keyBinding.nonce})` : ''}`
    : 'None';

  return (
    <section aria-labelledby={headingId} className="cs-sheet overflow-hidden">
      <div className={`p-5 ${data.valid ? 'bg-verified-wash text-verified' : 'bg-refused-wash text-refused'}`}>
        <h2 id={headingId} className="cs-h2">
          {data.valid ? 'Valid: signed by the issuer and not revoked' : 'Not valid'}
        </h2>
        {!data.valid && <p className="mt-1">{REASONS[data.reason] ?? `Reason code: ${data.reason}`}</p>}
      </div>

      {data.valid && (
        <div className="space-y-6 p-5">
          <div>
            <h3 className="font-semibold">Facts the holder revealed</h3>
            {data.disclosed.length === 0 ? (
              <p className="mt-1">None. Only the existence of a valid credential is confirmed.</p>
            ) : (
              <Facts rows={data.disclosed.map((name) => [label(name), display(data.claims[name])])} />
            )}
          </div>

          <div>
            <h3 className="font-semibold">Withheld by the holder</h3>
            {data.notDisclosed.length === 0 ? (
              <p className="mt-1">All standard facts were revealed.</p>
            ) : (
              <ul className="mt-2 list-disc pl-5">
                {data.notDisclosed.map((name) => (
                  <li key={name}>{label(name)}</li>
                ))}
              </ul>
            )}
            <p className="cs-muted mt-1 text-sm">
              These are the standard fields of this credential type. The link does not reveal what else exists.
            </p>
          </div>

          <div>
            <h3 className="font-semibold">Details</h3>
            <Facts
              rows={[
                ['Issuer', data.issuer ?? 'Unknown'],
                ['Credential status', data.credentialStatus],
                ...(data.expiresAt ? [['This link expires', new Date(data.expiresAt * 1000).toLocaleDateString()] as [string, string]] : []),
                ['Recipient label', recipientLabel],
              ]}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function Facts({ rows }: { rows: Array<[string, string]> }) {
  return (
    <dl className="mt-2 divide-y divide-rule border-y border-rule">
      {rows.map(([name, value]) => (
        <div key={name} className="grid gap-x-4 py-2.5 sm:grid-cols-3">
          <dt className="cs-muted">{name}</dt>
          <dd className="break-words sm:col-span-2">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
