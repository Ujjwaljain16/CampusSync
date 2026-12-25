'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/apiClient';
import { toast } from '@/components/ui/toast';
import { messageOf, request } from './api';
import { ConfirmDialog } from './ConfirmDialog';
import { Labelled } from './Labelled';
import type { Organization } from './organization';

interface DomainList {
  allowedDomains: string[];
}

/** The server puts the reason a domain was refused in the details, for example that it is a public mail provider. */
function reasonOf(err: unknown): string {
  const answer = (err instanceof ApiError ? err.details : null) as {
    details?: { invalidDomains?: Array<{ error: string }> };
  } | null;
  return answer?.details?.invalidDomains?.[0]?.error ?? messageOf(err);
}

export function OrganizationDomains({ organization }: { organization: Pick<Organization, 'id' | 'name'> }) {
  const url = `/api/admin/organizations/${organization.id}/domains`;
  const [domains, setDomains] = useState<string[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [entry, setEntry] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setDomains((await request<DomainList>(url)).allowedDomains);
    } catch (err) {
      setLoadError(messageOf(err));
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  /** The endpoint replaces the whole list, so it is read again first to keep what someone else changed meanwhile. */
  async function save(change: (current: string[]) => string[]) {
    const { allowedDomains } = await request<DomainList>(url);
    const saved = await request<DomainList>(url, 'PUT', { domains: change(allowedDomains) });
    setDomains([...saved.allowedDomains].sort());
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (adding) return;
    const domain = entry.trim().toLowerCase().replace(/^@/, '');
    if (!domain) return setAddError('Write a domain first.');
    if (domains?.includes(domain)) return setAddError(`${domain} is already on the list.`);
    setAdding(true);
    setAddError(null);
    try {
      await save((current) => [...current, domain]);
      setEntry('');
      toast.success('Domain added', domain);
    } catch (err) {
      setAddError(`${domain} was not added. ${reasonOf(err)}`);
    } finally {
      setAdding(false);
    }
  }

  async function remove() {
    if (!removing) return;
    await save((current) => current.filter((d) => d !== removing));
    toast.success('Domain removed', removing);
    setRemoving(null);
  }

  const last = domains?.length === 1;

  return (
    <section aria-labelledby="domains-title">
      <h2 id="domains-title" className="cs-h2">
        Email domains
      </h2>
      <p className="cs-muted mb-4 mt-1 max-w-2xl">
        Decide who can sign up for {organization.name}. Students with an address at one of these domains get access as soon as they
        confirm it; faculty also wait for approval. Recruiters do not need a domain.
      </p>

      {loadError && (
        <p role="alert" className="cs-note cs-note-bad">
          The domains could not be loaded. {loadError}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {!domains && !loadError && <p role="status">Loading domains…</p>}

      {domains && (
        <>
          {domains.length === 0 ? (
            <p className="cs-note">No domain is listed, so no student or faculty member can sign up. Add one below.</p>
          ) : (
            <ul aria-labelledby="domains-title" className="cs-sheet max-w-2xl px-5">
              {domains.map((domain) => (
                <li key={domain} className="flex items-center justify-between gap-4 border-b border-rule py-3 last:border-b-0">
                  <span className="min-w-0 break-all font-semibold">{domain}</span>
                  <button
                    type="button"
                    className="cs-btn cs-btn-quiet cs-btn-small"
                    aria-label={`Remove ${domain}`}
                    onClick={() => setRemoving(domain)}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}

          <form onSubmit={add} aria-label="Add a domain" noValidate className="mt-5 max-w-2xl">
            <Labelled
              id="new-domain"
              label="New domain"
              hint="For example university.edu. Subdomains are not included: add *.university.edu for all of them."
            >
              <input
                id="new-domain"
                className="cs-input"
                value={entry}
                onChange={(e) => {
                  setEntry(e.target.value);
                  setAddError(null);
                }}
                aria-invalid={addError !== null}
                aria-describedby={addError ? 'new-domain-hint new-domain-error' : 'new-domain-hint'}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </Labelled>
            {addError && (
              <p id="new-domain-error" role="alert" className="cs-note cs-note-bad mt-3">
                {addError}
              </p>
            )}
            <button type="submit" className="cs-btn cs-btn-quiet mt-4" disabled={adding}>
              {adding ? 'Adding…' : 'Add domain'}
            </button>
          </form>
        </>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing ?? ''}?`}
        confirmLabel="Remove domain"
        busyLabel="Removing…"
        danger
        onConfirm={remove}
        onClose={() => setRemoving(null)}
      >
        {last && (
          <p className="cs-note cs-note-bad">
            This is the last domain. Without one, no student or faculty member can sign up for {organization.name}.
          </p>
        )}
        <p>
          New students and faculty can no longer sign up with an address at {removing}. People who already have an account keep it and
          can still sign in.
        </p>
      </ConfirmDialog>
    </section>
  );
}
