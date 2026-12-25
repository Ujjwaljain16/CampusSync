'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppShell, StatusBadge } from '@/components/app';
import { formatDate, messageOf, request } from '@/components/features/admin/api';
import { useAdminSession } from '@/components/features/admin/useAdminSession';

interface Analytics {
  totalCertificates: number;
  verifiedCertificates: number;
  pendingCertificates: number;
  rejectedCertificates: number;
  averageConfidenceScore: number | null;
  dailyStats: Array<{ date: string; certificates: number; verified: number }>;
  topInstitutions: Array<{ institution: string; count: number; verified: number }>;
}

const RANGES = { '7d': 'Last 7 days', '30d': 'Last 30 days', '90d': 'Last 90 days' };
type Range = keyof typeof RANGES;

function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div aria-hidden="true" className="h-3 min-w-10 bg-paper">
      <div className="h-full bg-action" style={{ width: `${max > 0 ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

export default function AnalyticsPage() {
  const { shell } = useAdminSession();
  const [range, setRange] = useState<Range>('30d');
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const call = ++latest.current;
    setError(null);
    setData(null);
    try {
      const answer = await request<Analytics>(`/api/analytics/dashboard?range=${range}`);
      if (call === latest.current) setData(answer);
    } catch (e) {
      if (call === latest.current) setError(messageOf(e));
    }
  }, [range]);

  useEffect(() => {
    void load();
  }, [load]);

  const total = data?.totalCertificates ?? 0;
  const days = data?.dailyStats.filter((d) => d.certificates > 0).reverse() ?? [];
  const busiest = Math.max(0, ...days.map((d) => d.certificates));
  const largest = Math.max(0, ...(data?.topInstitutions.map((i) => i.count) ?? []));

  return (
    <AppShell
      role={shell}
      title="Analytics"
      description={`Certificates uploaded ${shell === 'super' ? 'in every organization' : 'in your organization'}, by their state today.`}
    >
      <div className="w-full sm:w-60">
        <label htmlFor="range" className="cs-label">
          Uploaded in
        </label>
        <select id="range" className="cs-input" value={range} onChange={(e) => setRange(e.target.value as Range)}>
          {Object.entries(RANGES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <p role="alert" className="cs-note cs-note-bad mt-6">
          The figures could not be loaded. {error}{' '}
          <button type="button" className="cs-link" onClick={() => void load()}>
            Try again
          </button>
        </p>
      )}
      {!data && !error && (
        <p role="status" className="mt-6">
          Loading figures…
        </p>
      )}
      {data && total === 0 && (
        <p className="cs-sheet mt-6 p-6">No certificates were uploaded in this period. Choose a longer one.</p>
      )}

      {data && total > 0 && (
        <div className="mt-8 grid grid-cols-1 gap-x-10 gap-y-10 lg:grid-cols-2">
          <section aria-labelledby="states-title">
            <h2 id="states-title" className="cs-h2 mb-3">
              {total === 1 ? '1 certificate' : `${total} certificates`}
            </h2>
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table" aria-labelledby="states-title">
                <thead>
                  <tr>
                    <th scope="col">State</th>
                    <th scope="col">Certificates</th>
                    <th scope="col" className="w-1/2">
                      <span className="sr-only">Share</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {(
                    [
                      ['verified', data.verifiedCertificates],
                      ['pending', data.pendingCertificates],
                      ['rejected', data.rejectedCertificates],
                    ] as const
                  ).map(([status, count]) => (
                    <tr key={status}>
                      <td>
                        <StatusBadge status={status} />
                      </td>
                      <td className="tabular-nums">{count}</td>
                      <td className="!align-middle">
                        <Bar value={count} max={total} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4">
              Gemini&apos;s own confidence, on average:{' '}
              <strong>{data.averageConfidenceScore === null ? 'Not given' : `${Math.round(data.averageConfidenceScore * 100)}%`}</strong>
            </p>
            <p className="cs-muted mt-1 text-sm">
              How sure Gemini said it was when reading the fields. It does not measure whether a certificate is genuine.
            </p>
          </section>

          <section aria-labelledby="institutions-title">
            <h2 id="institutions-title" className="cs-h2 mb-3">
              Institutions named most often
            </h2>
            {data.topInstitutions.length === 0 ? (
              <p className="cs-muted">No certificate in this period names an institution.</p>
            ) : (
              <div className="cs-sheet overflow-x-auto">
                <table className="cs-table" aria-labelledby="institutions-title">
                  <thead>
                    <tr>
                      <th scope="col">Institution</th>
                      <th scope="col">Uploaded</th>
                      <th scope="col">Verified</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topInstitutions.map((i) => (
                      <tr key={i.institution}>
                        <td>
                          <p className="mb-1.5 break-words">{i.institution}</p>
                          <Bar value={i.count} max={largest} />
                        </td>
                        <td className="tabular-nums">{i.count}</td>
                        <td className="tabular-nums">{i.verified}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-labelledby="days-title" className="lg:col-span-2">
            <h2 id="days-title" className="cs-h2">
              Uploads by day
            </h2>
            <p className="cs-muted mb-3 mt-1">Newest first. Days without uploads are left out.</p>
            <div className="cs-sheet overflow-x-auto">
              <table className="cs-table" aria-labelledby="days-title">
                <thead>
                  <tr>
                    <th scope="col">Day (UTC)</th>
                    <th scope="col">Uploaded</th>
                    <th scope="col">Verified</th>
                    <th scope="col" className="w-1/2 max-sm:hidden">
                      <span className="sr-only">Uploads compared</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d.date}>
                      <td className="whitespace-nowrap">{formatDate(d.date)}</td>
                      <td className="tabular-nums">{d.certificates}</td>
                      <td className="tabular-nums">{d.verified}</td>
                      <td className="!align-middle max-sm:hidden">
                        <Bar value={d.certificates} max={busiest} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </AppShell>
  );
}
