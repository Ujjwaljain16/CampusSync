'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/app';

interface Diagnostics {
  environment?: { hasUrl: boolean; hasKey: boolean };
  supabase?: { database: boolean; error?: string | null };
}

const DOCS = 'https://github.com/Ujjwaljain16/CampusSync/blob/main/my-app';

/** NEXT_PUBLIC_* values are inlined at build time, so this also works in production, where the diagnostic endpoints answer 404. */
const configuredAtBuild = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

function Command({ children }: { children: string }) {
  return (
    <pre className="mt-2 overflow-x-auto rounded border border-rule bg-sheet p-3 text-sm">
      <code>{children}</code>
    </pre>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="pl-1">
      <h3 className="font-semibold">{title}</h3>
      <div className="mt-1">{children}</div>
    </li>
  );
}

export default function SetupPage() {
  const [state, setState] = useState<{ configured: boolean; diagnostics: Diagnostics | null } | null>(null);

  const check = useCallback(async () => {
    setState(null);
    try {
      const [environment, diagnose] = await Promise.all([fetch('/api/auth/check-env'), fetch('/api/diagnose')]);
      if (!environment.ok || !diagnose.ok) throw new Error('diagnostics unavailable');
      setState({
        configured: Boolean((await environment.json())?.data?.configured),
        diagnostics: (await diagnose.json())?.data ?? null,
      });
    } catch {
      setState({ configured: configuredAtBuild, diagnostics: null });
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const database = state?.diagnostics?.supabase;
  const databaseMissing = Boolean(state?.configured && database && !database.database);

  return (
    <div className="cs-page">
      <header className="border-b border-rule bg-sheet">
        <div className="cs-wrap py-3">
          <Brand />
        </div>
      </header>
      <main className="cs-wrap py-10">
        <div className="max-w-3xl">
          <h1 className="cs-h1">Set up CampusSync</h1>
          {!state && (
            <p role="status" className="mt-6">
              Checking the configuration…
            </p>
          )}

          {state && !state.configured && (
            <section className="mt-6">
              <p className="cs-note cs-note-bad">The Supabase address or key is missing, so nobody can sign in yet.</p>
              <ol className="cs-sheet mt-6 list-decimal space-y-6 p-6 pl-10">
                <Step title="Create the settings file">
                  <p>In the my-app folder, copy the template.</p>
                  <Command>cp .env.example .env.local</Command>
                </Step>
                <Step title="Fill in the Supabase values">
                  <p>
                    Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY. They are in the project settings of
                    the{' '}
                    <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer" className="cs-link">
                      Supabase dashboard
                    </a>
                    . Never share the service role key. The template explains the other values.
                  </p>
                </Step>
                <Step title="Restart the server">
                  <Command>npm run dev</Command>
                </Step>
              </ol>
              <p className="mt-6">To look around first, without Supabase, run the demo with invented data:</p>
              <Command>npm run demo</Command>
            </section>
          )}

          {databaseMissing && (
            <section className="mt-6">
              <p className="cs-note cs-note-bad">Supabase is configured, but the CampusSync tables could not be read.</p>
              {database?.error && <p className="mt-4 break-words">{database.error}</p>}
              <p className="mt-4">
                The migrations in this repository update an existing CampusSync database. They do not create the base tables in an empty project.
                Read the{' '}
                <a href={`${DOCS}/docs/DATABASE-SCHEMA.md`} className="cs-link">
                  schema
                </a>{' '}
                and the{' '}
                <a href={`${DOCS}/docs/MIGRATIONS.md`} className="cs-link">
                  migration guide
                </a>{' '}
                before you run anything.
              </p>
              <button type="button" className="cs-btn cs-btn-primary mt-6" onClick={() => void check()}>
                Check again
              </button>
            </section>
          )}

          {state?.configured && !databaseMissing && (
            <section className="mt-6">
              <p className="cs-note cs-note-good">{database ? 'The settings are in place and the database answers.' : 'The settings are in place.'}</p>
              <h2 className="cs-h2 mt-8">First platform administrator</h2>
              <p className="mt-2">Whoever runs this server creates that account from the my-app folder. The command asks for the email and password.</p>
              <Command>npm run admin:setup</Command>
              <p className="mt-4">The platform administrator then creates organizations and decides which email domains can sign up.</p>
              <div className="mt-8 flex flex-wrap gap-2">
                <Link href="/login" className="cs-btn cs-btn-primary">
                  Sign in
                </Link>
                <Link href="/signup" className="cs-btn cs-btn-quiet">
                  Create account
                </Link>
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
