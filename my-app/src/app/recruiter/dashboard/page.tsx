'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/app';
import { toast } from '@/components/ui/toast';
import { messageOf } from '@/components/features/faculty/api';
import { CandidateFilters } from '@/components/features/recruiter/CandidateFilters';
import { CandidateTable } from '@/components/features/recruiter/CandidateTable';
import { emailCandidates, jsonBody } from '@/components/features/recruiter/contact';
import { ContactDialog } from '@/components/features/recruiter/ContactDialog';
import { exportCandidates } from '@/components/features/recruiter/exportCandidates';
import { RecruiterFigures } from '@/components/features/recruiter/RecruiterFigures';
import { STAGES, type Candidate, type Stage } from '@/components/features/recruiter/types';
import { PAGE_SIZE, toQuery, useCandidateSearch } from '@/components/features/recruiter/useCandidateSearch';
import { useSelectedOrganization } from '@/components/features/recruiter/useSelectedOrganization';
import { apiFetchJson } from '@/lib/apiClient';
import { logger } from '@/lib/logger';
import { safeEmail } from '@/lib/privacy/safeUrl';

const favorite = (studentId: string, add: boolean) =>
  add
    ? apiFetchJson('/api/recruiter/favorites', jsonBody('POST', { studentId }))
    : apiFetchJson(`/api/recruiter/favorites?studentId=${encodeURIComponent(studentId)}`, { method: 'DELETE' });

export default function RecruiterDashboard() {
  const { ready, current, organizations, select } = useSelectedOrganization();
  const { filters, candidates, page, loading, error, setFilters, setOffset, searchNow } = useCandidateSearch(ready && organizations.length > 0);
  const noOrganization = ready && organizations.length === 0;

  const [shortlist, setShortlist] = useState<ReadonlySet<string>>(new Set());
  const [stages, setStages] = useState<Record<string, Stage>>({});
  const [saved, setSaved] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [contacting, setContacting] = useState<Candidate | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadStages = useCallback(async () => {
    const data = await apiFetchJson<{ pipeline?: Record<string, Stage> }>('/api/recruiter/pipeline');
    setStages(data.pipeline ?? {});
  }, []);

  const loadSaved = useCallback(async () => {
    setSaved('loading');
    try {
      const [favorites] = await Promise.all([
        apiFetchJson<{ favorites?: string[] }>('/api/recruiter/favorites'),
        loadStages(),
      ]);
      setShortlist(new Set(favorites.favorites ?? []));
      setSaved('ready');
    } catch (e) {
      logger.error('Failed to load shortlist and stages', e);
      setSaved('failed');
    }
  }, [loadStages]);

  useEffect(() => {
    if (ready && organizations.length > 0) void loadSaved();
  }, [ready, organizations.length, loadSaved]);

  // Bulk actions work on what is on screen.
  useEffect(() => setSelected(new Set()), [candidates]);

  const refreshStages = () => void loadStages().catch((e) => logger.error('Failed to refresh stages', e));

  async function toggleShortlist(c: Candidate) {
    const add = !shortlist.has(c.id);
    const apply = (on: boolean) =>
      setShortlist((prev) => {
        const next = new Set(prev);
        if (on) next.add(c.id);
        else next.delete(c.id);
        return next;
      });
    apply(add);
    try {
      await favorite(c.id, add);
    } catch (e) {
      apply(!add);
      toast.error('Shortlist not changed', `${c.name}: ${messageOf(e)}`);
    }
  }

  async function changeStage(c: Candidate, stage: Stage | null) {
    const before = stages[c.id];
    const apply = (value: Stage | null | undefined) =>
      setStages((prev) => {
        const next = { ...prev };
        if (value) next[c.id] = value;
        else delete next[c.id];
        return next;
      });
    apply(stage);
    try {
      if (stage) await apiFetchJson('/api/recruiter/pipeline', jsonBody('POST', { studentId: c.id, stage }));
      else await apiFetchJson(`/api/recruiter/pipeline?studentId=${encodeURIComponent(c.id)}`, { method: 'DELETE' });
      toast.success(stage ? `Stage: ${STAGES[stage]}` : 'Stage removed', c.name);
    } catch (e) {
      apply(before);
      toast.error('Stage not changed', `${c.name}: ${messageOf(e)}`);
    }
  }

  const list = candidates ?? [];
  const picked = list.filter((c) => selected.has(c.id));
  const reachable = picked.filter((c) => safeEmail(c.email));

  async function shortlistPicked() {
    setBulkBusy(true);
    const missing = picked.filter((c) => !shortlist.has(c.id));
    const results = await Promise.allSettled(missing.map((c) => favorite(c.id, true)));
    const added = missing.filter((_, i) => results[i].status === 'fulfilled').map((c) => c.id);
    setShortlist((prev) => new Set([...prev, ...added]));
    if (added.length === missing.length) toast.success('Added to shortlist', `${picked.length} on it now.`);
    else toast.error('Some were not added to the shortlist', `${missing.length - added.length} failed. Try again.`);
    setBulkBusy(false);
  }

  async function emailPicked() {
    setBulkBusy(true);
    const { failed } = await emailCandidates(reachable);
    if (failed > 0) toast.error('Some contacts were not logged', `${failed} of ${reachable.length}.`);
    refreshStages();
    setBulkBusy(false);
  }

  async function exportList() {
    try {
      await exportCandidates(picked.length > 0 ? picked : list, stages, shortlist);
    } catch (e) {
      logger.error('PDF export error', e);
      toast.error('The PDF could not be created', 'Try again.');
    }
  }

  const offset = page?.offset ?? 0;

  if (noOrganization) {
    return (
      <AppShell role="recruiter" title="Find candidates">
        <div className="cs-sheet max-w-2xl p-6">
          <h2 className="cs-h2">First, get access to an institution</h2>
          <p className="cs-muted mt-2">
            Each institution decides which recruiters may search its students. Send a request, and candidates appear here
            once one of its administrators approves it.
          </p>
          <Link href="/recruiter/organizations" className="cs-btn cs-btn-primary mt-5">
            Choose an institution
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      role="recruiter"
      title="Find candidates"
      description="Every certificate listed here was approved by a reviewer of the student's organization."
      actions={
        <button type="button" className="cs-btn cs-btn-quiet" disabled={list.length === 0} onClick={() => void exportList()}>
          {picked.length > 0 ? `Export ${picked.length} selected as PDF` : 'Export this page as PDF'}
        </button>
      }
    >
      {organizations.length > 1 && (
        <div className="mb-5 max-w-sm">
          <label className="cs-label" htmlFor="organization">Students of</label>
          <select id="organization" className="cs-input" value={current?.id ?? ''} onChange={(e) => select(e.target.value)}>
            {organizations.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        </div>
      )}
      {organizations.length === 1 && <p className="cs-muted mb-4">Students of {organizations[0].name}</p>}

      <CandidateFilters filters={filters} onChange={setFilters} onSubmit={searchNow} />

      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          The search did not work. {error} Use Search to try again.
        </p>
      )}
      {saved === 'failed' && (
        <p role="alert" className="cs-note cs-note-bad mb-5">
          Your shortlist and stages could not be loaded.{' '}
          <button type="button" className="cs-link cursor-pointer" onClick={() => void loadSaved()}>
            Load them again
          </button>
        </p>
      )}

      <div className="mb-3 flex min-h-9 flex-wrap items-center justify-between gap-2">
        <p role="status" className="cs-muted">
          {loading
            ? 'Searching'
            : list.length > 0 && page
              ? `Candidates ${offset + 1} to ${offset + list.length}${page.total_exact ? ` of ${page.total}` : page.has_more ? ', more on the next page' : ''}`
              : ''}
        </p>
        {picked.length > 0 && (
          <div role="group" aria-label="Selected candidates" className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{picked.length} selected</span>
            <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={bulkBusy || saved !== 'ready'} onClick={() => void shortlistPicked()}>
              Add to shortlist
            </button>
            <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={bulkBusy || reachable.length === 0} onClick={() => void emailPicked()}>
              Write to {reachable.length} who share an email
            </button>
          </div>
        )}
      </div>

      {candidates && list.length === 0 && !loading && !error && !noOrganization && (
        <div className="cs-sheet p-6">
          <h2 className="cs-h2">No candidates found</h2>
          <p className="cs-muted mt-1">
            {offset > 0
              ? 'There is nothing on this page. Go back to the previous one.'
              : toQuery(filters, 0).size > 0
                ? 'Use fewer words or clear a filter.'
                : 'No student of this organization has been approved yet.'}
          </p>
        </div>
      )}
      {list.length > 0 && (
        <CandidateTable
          candidates={list}
          selected={selected}
          shortlist={shortlist}
          stages={stages}
          savedReady={saved === 'ready'}
          busy={loading}
          onSelect={(ids) => setSelected(new Set(ids))}
          onShortlist={(c) => void toggleShortlist(c)}
          onStage={(c, stage) => void changeStage(c, stage)}
          onOpenLog={setContacting}
        />
      )}

      {page && (offset > 0 || (page.has_more && list.length > 0)) && (
        <nav aria-label="Pages" className="mt-5 flex gap-3">
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={loading || offset === 0} onClick={() => setOffset(offset - PAGE_SIZE)}>
            Previous
          </button>
          <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={loading || !page.has_more} onClick={() => setOffset(offset + PAGE_SIZE)}>
            Next
          </button>
        </nav>
      )}

      {ready && <RecruiterFigures />}

      <ContactDialog candidate={contacting} onClose={() => setContacting(null)} onContacted={refreshStages} />
    </AppShell>
  );
}
