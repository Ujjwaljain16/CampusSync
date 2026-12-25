'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell, Dialog } from '@/components/app';
import { CertificateFileLink } from '@/components/CertificateFileLink';
import { toast } from '@/components/ui/toast';
import { callApi, messageOf } from '@/components/features/faculty/api';
import { CertificateFields } from '@/components/features/faculty/CertificateFields';
import { DocumentPreview } from '@/components/features/faculty/DocumentPreview';
import { FacultyFigures } from '@/components/features/faculty/FacultyFigures';
import { ReasonDialog } from '@/components/features/faculty/ReasonDialog';
import { FailedDecisions, MissingCredentials } from '@/components/features/faculty/ResultNotes';
import { ReviewQueue } from '@/components/features/faculty/ReviewQueue';
import {
  confidenceOf,
  plural,
  type BatchResponse,
  type Issuance,
  type PendingCertificate,
  type ResultItem,
} from '@/components/features/faculty/types';
import { useUnissued, type UnissuedCertificate } from '@/components/features/faculty/useUnissued';

type OpenDialog = 'reject' | 'reject-many' | 'approve-many' | null;

/** The certificate to show once `gone` have left the list: the next one, else the one before. */
function neighbour(list: PendingCertificate[], openId: string | null, gone: ReadonlySet<string>): string | null {
  const at = Math.max(0, list.findIndex((c) => c.id === openId));
  const next = list.slice(at).find((c) => !gone.has(c.id)) ?? list.slice(0, at).reverse().find((c) => !gone.has(c.id));
  return next?.id ?? null;
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || el.matches('textarea, select, input:not([type="checkbox"])'));

export default function FacultyDashboardPage() {
  const [rows, setRows] = useState<PendingCertificate[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const [lowOnly, setLowOnly] = useState(false);
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const [busy, setBusy] = useState(false);
  const unissued = useUnissued();
  const [failures, setFailures] = useState<ResultItem[]>([]);
  // A second key press can arrive before the disabled state is rendered.
  const busyRef = useRef(false);
  const detailRef = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = (await callApi<PendingCertificate[] | null>('/api/certificates/pending')) ?? [];
      setRows(list);
      const ids = new Set(list.map((c) => c.id));
      setChecked((prev) => new Set([...prev].filter((id) => ids.has(id))));
      return list;
    } catch (e) {
      setLoadError(messageOf(e));
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = (rows ?? []).filter((c) => !lowOnly || (confidenceOf(c) ?? 0) < 0.9);
  const index = Math.max(0, visible.findIndex((c) => c.id === openId));
  const open = visible[index] ?? null;
  const checkedRows = visible.filter((c) => checked.has(c.id));
  const mismatched = checkedRows.filter((c) => c.certificate_name?.comparison === 'different');

  function settle(ids: string[]) {
    const gone = new Set(ids);
    setOpenId(neighbour(visible, open?.id ?? null, gone));
    setRows((prev) => (prev ?? []).filter((c) => !gone.has(c.id)));
    setChecked((prev) => new Set([...prev].filter((id) => !gone.has(id))));
  }

  /** Someone else may have decided, or the answer may have been lost: show what the server has. */
  async function resync() {
    void unissued.reload();
    const list = await load();
    if (!list) return;
    const ids = new Set(list.map((c) => c.id));
    setOpenId(neighbour(visible, open?.id ?? null, new Set(visible.filter((c) => !ids.has(c.id)).map((c) => c.id))));
  }

  async function run(task: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const decide = (cert: PendingCertificate, rejectReason?: string) =>
    run(async () => {
      try {
        if (rejectReason !== undefined) {
          await callApi('/api/certificates/approve', { certificateId: cert.id, status: 'rejected', rejectReason });
          toast.success('Rejected', `${cert.title}. The student can see your reason.`);
        } else {
          const data = await callApi<{ issuance?: Issuance }>('/api/certificates/approve', {
            certificateId: cert.id,
            status: 'verified',
            issue: true,
          });
          const issuance = data?.issuance;
          if (issuance?.ok === false) {
            unissued.addFailures([{ id: cert.id, title: cert.title, student_name: cert.student_name, error: issuance.error }]);
            toast.warning('Approved without a credential', cert.title);
          } else {
            toast.success('Approved and credential issued', cert.title);
          }
          void unissued.reload();
        }
        settle([cert.id]);
      } catch (e) {
        setError(`${cert.title} was not ${rejectReason === undefined ? 'approved' : 'rejected'}. ${messageOf(e)}`);
        await resync();
      }
      setDialog(null);
    });

  const decideMany = (certs: PendingCertificate[], reason?: string) =>
    run(async () => {
      const rejecting = reason !== undefined;
      const titles = new Map(certs.map((c) => [c.id, c.title]));
      const named = (id: string, message: string): ResultItem => ({ id, title: titles.get(id) ?? id, error: message });
      setFailures([]);
      try {
        const data = await callApi<BatchResponse>('/api/certificates/batch-approve', {
          certificateIds: certs.map((c) => c.id),
          status: rejecting ? 'rejected' : 'verified',
          ...(rejecting ? { reason } : {}),
        });
        const failed = data.results.filter((r) => !r.ok).map((r) => named(r.id, r.error ?? 'No reason was given.'));
        const missing = data.results.flatMap((r) => (r.issuance?.ok === false ? [named(r.id, r.issuance.error)] : []));
        setFailures(failed);
        unissued.addFailures(missing);
        if (!rejecting) void unissued.reload();
        settle(data.results.filter((r) => r.ok).map((r) => r.id));

        const done = rejecting ? 'rejected' : 'approved';
        if (failed.length === 0 && missing.length === 0) {
          toast.success(`${plural(data.succeeded)} ${done}`, rejecting ? 'The students can see your reason.' : 'Their credentials were issued.');
        } else {
          toast.warning(`${data.succeeded} of ${plural(data.total)} ${done}`, 'See the list on this page.');
        }
        if (failed.length > 0) await resync();
      } catch (e) {
        setError(`The selected certificates were not processed. ${messageOf(e)}`);
        await resync();
      }
      setDialog(null);
    });

  const retryIssue = (item: UnissuedCertificate) =>
    run(async () => {
      try {
        await callApi('/api/certificates/issue', { certificateId: item.id });
        unissued.markIssued(item.id);
        void unissued.reload();
        toast.success('Credential issued', item.title);
      } catch (e) {
        unissued.addFailures([{ ...item, error: messageOf(e) }]);
        toast.error('Credential not issued', item.title);
      }
    });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (busyRef.current || dialog || !open || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key.startsWith('arrow') && e.target instanceof HTMLElement && e.target.closest('[data-own-arrows]')) return;

      const step = key === 'j' || key === 'arrowdown' ? 1 : key === 'k' || key === 'arrowup' ? -1 : 0;
      if (step) {
        e.preventDefault();
        setOpenId(visible[Math.min(visible.length - 1, Math.max(0, index + step))].id);
      } else if (!e.repeat && key === 'a') {
        e.preventDefault();
        void decide(open);
      } else if (!e.repeat && key === 'r') {
        // otherwise the letter is typed into the reason field that receives focus
        e.preventDefault();
        setDialog('reject');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <AppShell
      role="faculty"
      title="Review certificates"
      description="Compare each original with the fields beside it. Approving signs those fields as a credential anyone can check."
      actions={
        <button type="button" className="cs-btn cs-btn-quiet" onClick={() => void resync()} disabled={loading || busy}>
          {loading && rows ? 'Refreshing' : 'Refresh queue'}
        </button>
      }
    >
      {loadError && (
        <p role="alert" className="cs-note cs-note-bad mb-6">
          The queue could not be loaded. {loadError} Use Refresh queue to try again.
        </p>
      )}
      {error && (
        <p role="alert" className="cs-note cs-note-bad mb-6">
          {error}
        </p>
      )}
      {unissued.loadError && (
        <p role="alert" className="cs-note cs-note-bad mb-6">
          Approved certificates that still need a credential could not be loaded. {unissued.loadError} Use Refresh queue to try again.
        </p>
      )}
      <MissingCredentials items={unissued.items} total={unissued.total} busy={busy} onRetry={(item) => void retryIssue(item)} />
      <FailedDecisions items={failures} onDismiss={() => setFailures([])} />

      {!rows && loading && <p role="status" className="cs-muted">Loading the queue</p>}

      {rows?.length === 0 && (
        <div className="cs-sheet p-6">
          <h2 className="cs-h2">Nothing is waiting for review</h2>
          <p className="cs-muted mt-1">New uploads from your students appear here. Past decisions are under History.</p>
        </div>
      )}

      {rows && rows.length > 0 && (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                className="size-4 accent-action"
                checked={lowOnly}
                disabled={busy}
                onChange={(e) => setLowOnly(e.target.checked)}
              />
              Only where Gemini&apos;s confidence is under 90% or not given
            </label>
            {checkedRows.length > 0 && (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Selected certificates">
                <span className="font-semibold">{checkedRows.length} selected</span>
                <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={busy} onClick={() => setDialog('approve-many')}>
                  Approve selected
                </button>
                <button type="button" className="cs-btn cs-btn-danger cs-btn-small" disabled={busy} onClick={() => setDialog('reject-many')}>
                  Reject selected
                </button>
                <button type="button" className="cs-btn cs-btn-quiet cs-btn-small" disabled={busy} onClick={() => setChecked(new Set())}>
                  Clear selection
                </button>
              </div>
            )}
          </div>

          {!open ? (
            <p className="cs-sheet p-6">No waiting certificate matches this filter. Clear it to see all {rows.length}.</p>
          ) : (
            <div className="grid items-start gap-5 lg:grid-cols-[17rem_minmax(0,1fr)]">
              <ReviewQueue
                certificates={visible}
                openId={open.id}
                checked={checked}
                disabled={busy}
                onCheck={(ids) => setChecked(new Set(ids))}
                onOpen={(id) => {
                  setOpenId(id);
                  if (window.innerWidth < 1024) detailRef.current?.scrollIntoView?.({ block: 'start' });
                }}
              />

              <section ref={detailRef} aria-label="Open certificate" className="cs-sheet p-4 sm:p-6">
                <p aria-live="polite" className="cs-muted text-sm">
                  {index + 1} of {visible.length} waiting<span className="sr-only">: {open.title}</span>
                </p>
                <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
                  <h2 className="cs-h2 min-w-0 break-words">{open.title}</h2>
                  <CertificateFileLink certificateId={open.id} className="cs-link cursor-pointer">
                    Open original in a new tab
                  </CertificateFileLink>
                </div>

                <div className="mt-4 grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
                  <DocumentPreview key={open.id} certificateId={open.id} title={open.title} />
                  <CertificateFields cert={open} />
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-rule pt-5">
                  <button type="button" className="cs-btn cs-btn-primary" disabled={busy} onClick={() => void decide(open)}>
                    {busy ? 'Saving' : 'Approve and issue credential'}
                  </button>
                  <button type="button" className="cs-btn cs-btn-danger" disabled={busy} onClick={() => setDialog('reject')}>
                    Reject
                  </button>
                </div>
                {open.name_check && (
                  <p className="mt-3 text-sm">
                    Approving binds the name {open.student_name} to the credential. Employers can check a typed name against it; the name itself is not shown.
                  </p>
                )}
                <p className="cs-muted mt-3 text-sm">
                  Keys: <Key>J</Key> or <Key>↓</Key> next, <Key>K</Key> or <Key>↑</Key> previous, <Key>A</Key> approve, <Key>R</Key> reject.
                  They act on the open certificate, not on the selected ones.
                </p>
              </section>
            </div>
          )}
        </>
      )}

      <FacultyFigures />

      <ReasonDialog
        open={dialog === 'reject' && open !== null}
        title="Reject this certificate"
        label="Reason"
        submitLabel="Reject"
        busyLabel="Rejecting"
        busy={busy}
        onClose={() => setDialog(null)}
        onSubmit={(reason) => open && void decide(open, reason)}
      >
        <p className="font-semibold">{open?.title}</p>
        <p className="cs-muted">The student sees this reason, so say what is wrong and what to upload instead.</p>
      </ReasonDialog>
      <ReasonDialog
        open={dialog === 'reject-many'}
        title={`Reject ${plural(checkedRows.length)}`}
        label="Reason for all of them"
        submitLabel={`Reject ${plural(checkedRows.length)}`}
        busyLabel="Rejecting"
        busy={busy}
        onClose={() => setDialog(null)}
        onSubmit={(reason) => void decideMany(checkedRows, reason)}
      >
        <p className="cs-muted">Every student concerned sees this same reason.</p>
      </ReasonDialog>
      <Dialog
        open={dialog === 'approve-many'}
        title={`Approve ${plural(checkedRows.length)}`}
        onClose={() => !busy && setDialog(null)}
        footer={
          <>
            <button type="button" className="cs-btn cs-btn-quiet" disabled={busy} onClick={() => setDialog(null)}>
              Cancel
            </button>
            <button type="button" className="cs-btn cs-btn-primary" disabled={busy} onClick={() => void decideMany(checkedRows)}>
              {busy ? 'Approving' : 'Approve and issue credentials'}
            </button>
          </>
        }
      >
        <p>A signed credential is issued for each one. Approve only certificates whose original you have checked.</p>
        {mismatched.length > 0 && (
          <p role="alert" className="cs-note cs-note-bad mt-3">
            {mismatched.length === 1 ? 'One of them seems' : `${mismatched.length} of them seem`} to name someone other than the
            student who uploaded it. Open the original first.
          </p>
        )}
        <ul className="mt-3 max-h-60 list-disc overflow-y-auto pl-5">
          {checkedRows.map((c) => (
            <li key={c.id} className="break-words">
              {c.title}
              {mismatched.includes(c) && (
                <span className="block text-sm font-semibold text-refused">
                  Names {c.certificate_name?.name}, uploaded by {c.student_name}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Dialog>
    </AppShell>
  );
}

function Key({ children }: { children: string }) {
  return <kbd className="rounded-[3px] border border-rule bg-paper px-1.5 font-sans text-xs font-semibold text-ink">{children}</kbd>;
}
