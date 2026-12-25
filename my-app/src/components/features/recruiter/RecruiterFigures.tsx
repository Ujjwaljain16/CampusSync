'use client';

import { useState } from 'react';
import { messageOf } from '@/components/features/faculty/api';
import { apiFetchJson } from '@/lib/apiClient';

interface Figures {
  total_students: number;
  verified_certifications: number;
  contacted_students: number;
  active_pipeline_count: number;
  response_rate: number;
}

/** Counts for the selected organization, loaded each time the section is opened. */
export function RecruiterFigures() {
  const [figures, setFigures] = useState<Figures | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      setFigures(await apiFetchJson<Figures>('/api/recruiter/analytics'));
    } catch (e) {
      setError(messageOf(e));
    }
  }

  // The API's "contacted_students" counts log entries, so one student can be in it several times.
  const rows: Array<[string, number | string]> = figures
    ? [
        ['Students you can search', figures.total_students],
        ['Their verified certificates', figures.verified_certifications],
        ['Candidates with a stage, without "Not a match"', figures.active_pipeline_count],
        ['Contacts in your log', figures.contacted_students],
        ['Contacts marked as answered', figures.contacted_students > 0 ? `${figures.response_rate}%` : 'No contacts yet'],
      ]
    : [];

  return (
    <details
      className="mt-10 border-t border-rule pt-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">Your figures</summary>
      {error && <p role="alert" className="cs-note cs-note-bad mt-4">The figures could not be loaded. {error}</p>}
      {!figures && !error && <p role="status" className="cs-muted mt-4">Loading figures</p>}
      {figures && (
        <table className="mt-4 w-full max-w-md text-[0.95rem]">
          <tbody>
            {rows.map(([label, value]) => (
              <tr key={label} className="border-b border-rule">
                <th scope="row" className="py-1.5 pr-4 text-left font-normal">{label}</th>
                <td className="py-1.5 text-right tabular-nums">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </details>
  );
}
