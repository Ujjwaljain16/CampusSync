'use client';

import { useState } from 'react';
import { callApi, messageOf } from './api';

interface Figures {
  overview: { totalCertificates: number; pending: number; verified: number; rejected: number; averageConfidence: number | null };
  confidenceDistribution: { high: number; medium: number; low: number };
  topInstitutions: Array<{ institution: string; count: number }>;
}

/** Counts for the reviewer's organization, loaded when opened. */
export function FacultyFigures() {
  const [figures, setFigures] = useState<Figures | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setFigures(await callApi<Figures>('/api/analytics/faculty'));
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setLoading(false);
    }
  }

  const o = figures?.overview;
  const d = figures?.confidenceDistribution;
  const scored = d ? d.high + d.medium + d.low : 0;

  return (
    <details
      className="mt-10 border-t border-rule pt-4"
      onToggle={(e) => {
        if (e.currentTarget.open && !figures && !loading) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">Figures for your organization</summary>
      {loading && !figures && <p role="status" className="cs-muted mt-4">Loading figures</p>}
      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-4">
          The figures could not be loaded. {error}
        </p>
      )}
      {o && d && figures && (
        <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-3">
          <Counts
            caption="Certificates by state"
            rows={[
              ['Waiting for review', o.pending],
              ['Verified', o.verified],
              ['Rejected', o.rejected],
              ['All', o.totalCertificates],
            ]}
          />
          <div>
            <Counts
              caption="Gemini's own confidence"
              rows={[
                ['90% or more', d.high],
                ['70% to 89%', d.medium],
                ['Under 70%', d.low],
                ['Average', o.averageConfidence === null ? 'Not given' : `${Math.round(o.averageConfidence * 100)}%`],
              ]}
            />
            <p className="cs-muted mt-2 text-sm">
              From {scored} of {o.totalCertificates} certificates that have a value. It says how sure Gemini was, not whether it was right.
            </p>
          </div>
          {figures.topInstitutions.length > 0 && (
            <Counts caption="Most frequent institutions" rows={figures.topInstitutions.map((i) => [i.institution, i.count])} />
          )}
        </div>
      )}
      {(figures || error) && (
        <button type="button" className="cs-btn cs-btn-quiet cs-btn-small mt-4" onClick={() => void load()} disabled={loading}>
          {loading ? 'Refreshing' : 'Refresh figures'}
        </button>
      )}
    </details>
  );
}

function Counts({ caption, rows }: { caption: string; rows: Array<[string, number | string]> }) {
  return (
    <table className="w-full text-[0.95rem]">
      <caption className="mb-1 text-left font-semibold">{caption}</caption>
      <tbody>
        {rows.map(([label, value]) => (
          <tr key={label} className="border-b border-rule">
            <th scope="row" className="break-words py-1.5 pr-4 text-left font-normal">
              {label}
            </th>
            <td className="py-1.5 text-right tabular-nums">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
