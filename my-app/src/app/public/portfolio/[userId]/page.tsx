'use client';

import { use, useCallback, useEffect, useState } from 'react';
import { Header, Footer } from '@/components/layout';
import { Seal } from '@/components/app';
import { formatDate } from '@/components/features/student/format';

interface PortfolioCertificate {
  id: string;
  title: string | null;
  institution: string | null;
  date_issued: string | null;
  credential?: { id: string; jws?: string };
}

type PageState =
  | { kind: 'loading' }
  | { kind: 'ready'; certificates: PortfolioCertificate[] }
  | { kind: 'private' }
  | { kind: 'error'; message: string };

type VerifyState = 'checking' | 'valid' | 'invalid' | 'unavailable';

const MAX_AUTO_VERIFY = 20;

/**
 * Public portfolio. API contract: GET /api/public/portfolio/:id ->
 *   { data: { certificates: [{ id, title, institution, date_issued, credential?: { id, jws? } }] } }
 * 404 means private or unknown (deliberately indistinguishable).
 */
export default function PublicPortfolioPage({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = use(params);
  const [state, setState] = useState<PageState>({ kind: 'loading' });
  const [verify, setVerify] = useState<Record<string, VerifyState>>({});

  const verifyOne = useCallback(async (cert: PortfolioCertificate, signal?: AbortSignal) => {
    const jws = cert.credential?.jws;
    if (!jws) return;
    setVerify((prev) => ({ ...prev, [cert.id]: 'checking' }));
    try {
      const res = await fetch('/api/certificates/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jws }),
        signal,
      });
      if (!res.ok) {
        // e.g. 429 - could not be checked, which is different from "invalid"
        setVerify((prev) => ({ ...prev, [cert.id]: 'unavailable' }));
        return;
      }
      const json = await res.json();
      setVerify((prev) => ({ ...prev, [cert.id]: json?.data?.valid === true ? 'valid' : 'invalid' }));
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setVerify((prev) => ({ ...prev, [cert.id]: 'unavailable' }));
    }
  }, []);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    setState({ kind: 'loading' });
    setVerify({});

    (async () => {
      try {
        const res = await fetch(`/api/public/portfolio/${encodeURIComponent(userId)}`, { signal: controller.signal });
        if (res.status === 404) {
          setState({ kind: 'private' });
          return;
        }
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setState({ kind: 'error', message: (json && typeof json.error === 'string' && json.error) || 'The portfolio could not be loaded. Reload the page to try again.' });
          return;
        }
        // Envelope: { data: { certificates } }
        const certificates: PortfolioCertificate[] = Array.isArray(json?.data?.certificates) ? json.data.certificates : [];
        setState({ kind: 'ready', certificates });

        // Check signatures sequentially (the verify endpoint is rate limited).
        for (const cert of certificates.filter((c) => c.credential?.jws).slice(0, MAX_AUTO_VERIFY)) {
          if (controller.signal.aborted) return;
          await verifyOne(cert, controller.signal);
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
        setState({ kind: 'error', message: 'The portfolio could not be loaded. Reload the page to try again.' });
      }
    })();

    return () => controller.abort();
  }, [userId, verifyOne]);

  const count = state.kind === 'ready' ? state.certificates.length : 0;

  return (
    <div className="cs-page flex flex-col">
      <Header />
      <main className="cs-wrap flex-1 py-10">
        <div className="mx-auto max-w-4xl">
          <h1 className="cs-h1">Student portfolio</h1>

          <div role="status" aria-live="polite" className="cs-muted mt-2">
            {state.kind === 'loading' && 'Loading portfolio…'}
            {state.kind === 'ready' && count === 0 && 'This student has no verified certificates yet.'}
            {state.kind === 'ready' && count > 0 && `${count} verified ${count === 1 ? 'certificate' : 'certificates'}`}
          </div>
          {state.kind === 'private' && (
            <p role="status" className="cs-note mt-4">
              This portfolio is private or does not exist. Ask the student to turn on their public portfolio, or to send you
              the verification link of a single certificate.
            </p>
          )}
          {state.kind === 'error' && (
            <p role="alert" className="cs-note cs-note-bad mt-4">
              {state.message}
            </p>
          )}

          {state.kind === 'ready' && count > 0 && (
            <>
              <ul className="cs-sheet mt-6 divide-y divide-rule">
                {state.certificates.map((cert) => (
                  <PortfolioRow key={cert.id} cert={cert} check={verify[cert.id]} onCheck={() => void verifyOne(cert)} />
                ))}
              </ul>
              <p className="cs-muted mt-5 max-w-2xl text-sm">
                The credentials do not have a field for the student&apos;s name. Ask the person who sent you this link to confirm
                it is theirs.
              </p>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}

function PortfolioRow({ cert, check, onCheck }: { cert: PortfolioCertificate; check?: VerifyState; onCheck: () => void }) {
  const signed = Boolean(cert.credential?.jws);
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5">
      {cert.credential && (check === 'valid' || check === 'invalid') && (
        <Seal seed={cert.credential.id} size={64} broken={check === 'invalid'} className="shrink-0" />
      )}
      <div className="min-w-0 flex-1 basis-56">
        <p className="break-words font-semibold">{cert.title || 'Untitled certificate'}</p>
        {cert.institution && <p className="cs-muted break-words">{cert.institution}</p>}
        <p className="cs-muted text-sm">Date on certificate: {formatDate(cert.date_issued)}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <div aria-live="polite">
          {!signed && <span className="cs-muted text-sm">No signed credential</span>}
          {signed && check === 'checking' && <span className="cs-muted text-sm">Checking…</span>}
          {check === 'valid' && <span className="cs-status bg-verified-wash text-verified">Signature valid, not revoked</span>}
          {check === 'invalid' && <span className="cs-status bg-refused-wash text-refused">Not valid</span>}
          {check === 'unavailable' && <span className="cs-status bg-waiting-wash text-waiting">Could not be checked</span>}
        </div>
        {signed && (check === undefined || check === 'unavailable' || check === 'invalid') && (
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" onClick={onCheck}>
            {check === undefined ? 'Check credential' : 'Check again'}
          </button>
        )}
        {cert.credential && (
          <a href={`/verify?id=${encodeURIComponent(cert.credential.id)}`} className="cs-link text-sm">
            Details
          </a>
        )}
      </div>
    </li>
  );
}
