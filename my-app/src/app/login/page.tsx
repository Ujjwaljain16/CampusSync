"use client";

import React, { useState, useCallback, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { emitAuthEvent } from "@/lib/authEvents";
import { safeRedirectPath } from "@/lib/safeRedirect";
import { Eye, EyeOff } from "lucide-react";
import { Brand } from "@/components/app";
import { toast } from '@/components/ui/toast';

export default function LoginPage() {
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetEmailSent, setResetEmailSent] = useState(false);

  // Show success message if email was confirmed
  useEffect(() => {
    const message = searchParams?.get('message');
    const errorMsg = searchParams?.get('error');
    
    if (message) {
      toast.success(message);
    } else if (errorMsg) {
      toast.error(errorMsg);
    }
  }, [searchParams]);

  // Remove automatic redirect - let middleware handle it
  // This prevents infinite redirect loops

  const handleGoogleSignIn = useCallback(() => {
    const redirectTo = '/dashboard';
    window.location.href = `/api/auth/oauth/google?redirectTo=${encodeURIComponent(redirectTo)}`;
  }, []);

  const handleForgotPassword = useCallback(async () => {
    if (!email) {
      toast.error("Please enter your email address first");
      return;
    }

    setLoading(true);

    try {
      // The server answers the same way whether or not the address has an account
      const response = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };

      if (!response.ok) {
        throw new Error(result.error || 'Failed to send reset email');
      }

      setResetEmailSent(true);
      setError(null);
      toast.success('If an account exists for that email, a reset link is on its way.');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send reset email";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [email]);

  const handleSubmit = useCallback(async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // The server signs in and sets the session as HttpOnly cookies on this response
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const result = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; redirectTo?: string };

      if (!response.ok || !result.ok) {
        throw new Error(result.error || 'Authentication failed');
      }

      toast.success('Signed in');
      emitAuthEvent('login');
      // A full page load so every part of the app starts from the new session
      window.location.href = safeRedirectPath(result.redirectTo, '/dashboard');
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      toast.error(message);
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [email, password]);

  return (
    <div className="cs-page flex flex-col">
      <header className="cs-wrap py-5">
        <Brand />
      </header>
      <main className="cs-wrap flex flex-1 items-start justify-center py-6 sm:items-center">
        <div className="cs-sheet w-full max-w-md p-6 sm:p-8">
          <h1 className="cs-h1">Sign in</h1>

          <div aria-live="polite">
            {error && <p className="cs-note cs-note-bad mt-5">{error}</p>}
            {resetEmailSent && (
              <p className="cs-note cs-note-good mt-5">
                If an account exists for that email, a reset link is on its way.
              </p>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate id="login-panel" className="mt-6 space-y-5">
            <div>
              <label htmlFor="email" className="cs-label">
                Email address
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="cs-input"
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between">
                <label htmlFor="password" className="cs-label">
                  Password
                </label>
                <button type="button" onClick={handleForgotPassword} disabled={loading} className="cs-link text-sm">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="cs-input pr-12"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 grid w-11 place-items-center text-ink-soft hover:text-ink"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? "Hide characters" : "Show characters"}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <button type="submit" disabled={loading} className="cs-btn cs-btn-primary w-full">
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <button type="button" onClick={handleGoogleSignIn} className="cs-btn cs-btn-quiet mt-3 w-full">
            <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </button>

          <p className="mt-7 border-t border-rule pt-5 text-sm">
            New here?{" "}
            <Link href="/signup" className="cs-link">
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
