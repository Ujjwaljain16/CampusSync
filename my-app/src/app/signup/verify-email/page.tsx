'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/app';

export default function VerifyEmailPage() {
  const searchParams = useSearchParams();
  const email = searchParams?.get('email') || '';
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleResendEmail = async () => {
    if (!email) return;
    
    setResending(true);
    setError(null);
    
    try {
      const response = await fetch('/api/auth/resend-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || 'The email could not be sent. Try again.');
      }

      // Check if already confirmed
      if (result.alreadyConfirmed) {
        setConfirmed(true);
        setTimeout(() => {
          window.location.href = '/login';
        }, 2000);
        return;
      }

      setResent(true);
      setTimeout(() => setResent(false), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The email could not be sent. Try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="cs-page flex flex-col">
      <header className="cs-wrap py-5">
        <Brand />
      </header>
      <main className="cs-wrap flex flex-1 items-start justify-center py-6 sm:items-center">
        <div className="cs-sheet w-full max-w-md p-6 sm:p-8">
          <h1 className="cs-h1">Check your email</h1>
          <p className="mt-3">
            Open the verification link sent to <strong className="break-all">{email || 'your email address'}</strong>. Your
            account works once the address is verified.
          </p>
          <p className="cs-muted mt-3">
            If it is not in your inbox, look in the spam folder. The link expires, so send a new one if it no longer works.
          </p>

          <div aria-live="polite">
            {confirmed && <p className="cs-note cs-note-good mt-5">This email is already verified. Taking you to sign in.</p>}
            {resent && <p className="cs-note cs-note-good mt-5">Verification email sent.</p>}
          </div>
          {error && (
            <p role="alert" className="cs-note cs-note-bad mt-5">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-col gap-3">
            <Link href="/login" className="cs-btn cs-btn-primary">
              Go to sign in
            </Link>
            {email && (
              <button type="button" onClick={handleResendEmail} disabled={resending || resent || confirmed} className="cs-btn cs-btn-quiet">
                {resending ? 'Sending…' : 'Send the email again'}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
