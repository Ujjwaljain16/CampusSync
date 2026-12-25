'use client';

import { useCallback, useEffect, useState } from 'react';
import { Dialog } from '@/components/app';
import { formatDateTime, messageOf } from '@/components/features/faculty/api';
import { apiFetchJson } from '@/lib/apiClient';
import { safeEmail } from '@/lib/privacy/safeUrl';
import { emailCandidate, jsonBody } from './contact';
import { METHODS, type Candidate, type ContactEntry } from './types';

interface ContactDialogProps {
  /** null while closed */
  candidate: Candidate | null;
  onClose: () => void;
  /** Logging a contact can move the candidate to "Contacted" on the server. */
  onContacted: () => void;
}

/** Contact log of one candidate. */
export function ContactDialog({ candidate, onClose, onContacted }: ContactDialogProps) {
  return (
    <Dialog open={candidate !== null} title={`Contact with ${candidate?.name}`} onClose={onClose}>
      {candidate && <ContactLog candidate={candidate} onClose={onClose} onContacted={onContacted} />}
    </Dialog>
  );
}

function ContactLog({ candidate, onClose, onContacted }: ContactDialogProps & { candidate: Candidate }) {
  const [entries, setEntries] = useState<ContactEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = safeEmail(candidate.email);

  const load = useCallback(async () => {
    const data = await apiFetchJson<{ contacts?: ContactEntry[] }>(
      `/api/recruiter/contacts?studentId=${encodeURIComponent(candidate.id)}`
    );
    setEntries(data.contacts ?? []);
  }, [candidate.id]);

  useEffect(() => {
    load().catch((e) => setError(`The contact log could not be loaded. ${messageOf(e)}`));
  }, [load]);

  async function run(task: () => Promise<unknown>, failure: string) {
    setBusy(true);
    setError(null);
    try {
      await task();
      await load();
    } catch (e) {
      setError(`${failure} ${messageOf(e)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p className="cs-muted break-words">
        {email
          ? `${email}. Writing an email opens your mail app and adds an entry here.`
          : 'This student has not shared contact details, so you cannot write to them from here.'}
      </p>
      {error && <p role="alert" className="cs-note cs-note-bad mt-4">{error}</p>}
      {!entries && !error && <p role="status" className="cs-muted mt-4">Loading the contact log</p>}
      {entries?.length === 0 && <p className="mt-4">No contact logged yet.</p>}
      {entries && entries.length > 0 && (
        <ul className="mt-4 max-h-[50vh] overflow-y-auto border-t border-rule">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-start justify-between gap-2 border-b border-rule py-3">
              <div className="min-w-0">
                <p>
                  <strong>{METHODS[entry.method] ?? entry.method}</strong>, {formatDateTime(entry.contacted_at)}
                </p>
                {entry.notes && <p className="cs-muted break-words text-sm">{entry.notes}</p>}
                {entry.response_received && <p className="text-sm">Answered {formatDateTime(entry.response_at)}</p>}
              </div>
              {!entry.response_received && (
                <button
                  type="button"
                  className="cs-btn cs-btn-quiet cs-btn-small"
                  disabled={busy}
                  onClick={() =>
                    void run(
                      () => apiFetchJson('/api/recruiter/contacts', jsonBody('PATCH', { contactId: entry.id, responseReceived: true })),
                      'The entry was not changed.'
                    )
                  }
                >
                  Mark as answered
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="cs-btn cs-btn-quiet" onClick={onClose}>
          Close
        </button>
        {email && (
          <button
            type="button"
            className="cs-btn cs-btn-primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await emailCandidate(candidate);
                onContacted();
              }, 'The contact was not added to the log.')
            }
          >
            Write an email
          </button>
        )}
      </div>
    </>
  );
}
