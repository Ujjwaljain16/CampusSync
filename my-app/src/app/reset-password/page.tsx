"use client";

import React, { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { emitAuthEvent } from "@/lib/authEvents";
import { validateNewPassword } from "@/lib/auth/passwordRules";
import { Brand } from "@/components/app";
import { PasswordField } from "@/components/features/signup/PasswordField";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isValidating, setIsValidating] = useState(true);
  const [sessionEstablished, setSessionEstablished] = useState(false);

  // Make sure a recovery session exists (it lives in HttpOnly cookies; this page never sees it).
  //
  // Two ways to arrive:
  //  - from the email link `/reset-password?token_hash=...&type=recovery`: the token is posted to the server,
  //    which exchanges it and sets the session cookies;
  //  - via /api/auth/callback (PKCE code), which already exchanged the code and set the cookies before
  //    redirecting here: the server is asked whether a session exists.
  //
  // SECURITY: a legacy branch that adopted whatever `#access_token` / `#refresh_token` was present in the
  // URL has been removed: a crafted link could otherwise swap the visitor's session for an attacker's,
  // after which the visitor would set a password on the attacker's account.
  // Never log URLs, hashes or tokens here.
  useEffect(() => {
    const handlePasswordReset = async () => {
      try {
        const params = new URLSearchParams(window.location.search);

        // Check for error in URL params first
        const urlError = params.get('error');
        const errorDescription = params.get('error_description');

        if (urlError) {
          setError(errorDescription?.replace(/\+/g, ' ') || 'Invalid or expired reset link. Please request a new one.');
          setIsValidating(false);
          return;
        }

        // Legacy implicit-flow links (#access_token=...) are not supported.
        if (window.location.hash.includes('access_token')) {
          // Drop the fragment from the address bar so tokens do not linger in history
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          setError('This reset link is no longer supported. Please request a new password reset.');
          setIsValidating(false);
          return;
        }

        // Exchange the single-use token_hash for a recovery session (done by the server)
        const tokenHash = params.get('token_hash');
        const type = params.get('type');

        if (tokenHash && type === 'recovery') {
          const response = await fetch('/api/auth/password-reset/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token_hash: tokenHash, type: 'recovery' }),
          });

          // Remove the one-time token from the address bar either way
          window.history.replaceState(null, '', window.location.pathname);

          if (!response.ok) {
            const result = (await response.json().catch(() => ({}))) as { error?: string };
            setError(result.error || 'Invalid or expired reset link. Please request a new one.');
            setIsValidating(false);
            return;
          }

          setSessionEstablished(true);
          setIsValidating(false);
          return;
        }

        // Otherwise accept a recovery session that was already established (e.g. by /api/auth/callback)
        const sessionResponse = await fetch('/api/auth/me', { cache: 'no-store' });

        if (sessionResponse.ok) {
          setSessionEstablished(true);
          setIsValidating(false);
          return;
        }

        if (sessionResponse.status === 401) {
          setError('Could not establish session. Link may be expired or invalid. Please request a new password reset.');
        } else {
          setError('Failed to verify reset link. Please request a new one.');
        }
        setIsValidating(false);

      } catch (err) {
        console.error('[Reset Password] Exception during initialization:', err instanceof Error ? err.message : 'unknown');
        setError('An error occurred while verifying your reset link. Please try again.');
        setIsValidating(false);
      }
    };

    handlePasswordReset();
  }, []);

  const handleSubmit = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    // Validation (same rules the server applies)
    const passwordProblem = validateNewPassword(password);
    if (passwordProblem) {
      setError(passwordProblem);
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);

    try {
      // The server checks the recovery session, sets the password and ends every session
      const response = await fetch('/api/auth/password-reset/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(result.error || 'Failed to reset password');
      }

      setSuccess(true);
      emitAuthEvent('logout');

      // Redirect to login after 2 seconds
      setTimeout(() => {
        router.push('/login?message=Password reset successful. Please login with your new password.');
      }, 2000);

    } catch (err: unknown) {
      console.error('[Reset Password] Exception:', err instanceof Error ? err.message : 'unknown');
      const message = err instanceof Error ? err.message : "Failed to reset password";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [password, confirmPassword, router]);

  return (
    <div className="cs-page flex flex-col">
      <header className="cs-wrap py-5">
        <Brand />
      </header>
      <main className="cs-wrap flex flex-1 items-start justify-center py-6 sm:items-center">
        <div className="cs-sheet w-full max-w-md p-6 sm:p-8">
          <h1 className="cs-h1">Reset password</h1>

          {isValidating && (
            <p role="status" className="mt-5">
              Validating reset link…
            </p>
          )}

          {success && (
            <p role="status" className="cs-note cs-note-good mt-5">
              Password reset. Taking you to sign in.
            </p>
          )}

          {error && !success && (
            <p role="alert" className="cs-note cs-note-bad mt-5">
              {error}
            </p>
          )}

          {!isValidating && !sessionEstablished && (
            <p className="mt-5">To get a new link, go to sign in, enter your email address and choose Forgot password.</p>
          )}

          {sessionEstablished && !success && (
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <PasswordField
                id="password"
                label="New password"
                autoComplete="new-password"
                value={password}
                onChange={setPassword}
                hint="At least 8 characters."
              />
              <PasswordField
                id="confirmPassword"
                label="Confirm password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
              <button type="submit" disabled={loading} className="cs-btn cs-btn-primary w-full">
                {loading ? "Resetting password…" : "Reset password"}
              </button>
            </form>
          )}

          <p className="mt-7 border-t border-rule pt-5 text-sm">
            <Link href="/login" className="cs-link">
              Back to sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
