import Link from 'next/link';
import { safeEmail } from '@/lib/privacy/safeUrl';
import { STAGES, studies, type Candidate, type Stage } from './types';

interface CandidateTableProps {
  candidates: Candidate[];
  selected: ReadonlySet<string>;
  shortlist: ReadonlySet<string>;
  stages: Record<string, Stage>;
  /** False until the saved shortlist and stages are known: editing them earlier could undo saved data. */
  savedReady: boolean;
  busy: boolean;
  onSelect: (ids: string[]) => void;
  onShortlist: (candidate: Candidate) => void;
  onStage: (candidate: Candidate, stage: Stage | null) => void;
  onOpenLog: (candidate: Candidate) => void;
}

// On phones each row becomes a block, so nothing has to be scrolled sideways.
const CELL = 'max-md:block max-md:border-b-0 max-md:px-4 max-md:py-1.5';

export function CandidateTable(props: CandidateTableProps) {
  const { candidates, selected, shortlist, stages, savedReady, busy, onSelect, onShortlist, onStage, onOpenLog } = props;
  const all = candidates.length > 0 && candidates.every((c) => selected.has(c.id));

  return (
    <div className="cs-sheet overflow-x-auto" aria-busy={busy}>
      <table className="cs-table max-md:block">
        <thead className="max-md:block">
          <tr className="max-md:block">
            <th scope="col" className="max-md:block">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-action"
                  checked={all}
                  onChange={() => onSelect(all ? [] : candidates.map((c) => c.id))}
                />
                <span className="md:sr-only">Select all on this page</span>
              </label>
            </th>
            {['Candidate', 'Graduation', 'Verified certificates', 'Stage', 'Actions'].map((h) => (
              <th key={h} scope="col" className="max-md:hidden">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="max-md:block">
          {candidates.map((c) => {
            const listed = shortlist.has(c.id);
            return (
              <tr key={c.id} className="max-md:relative max-md:block max-md:border-b max-md:border-rule max-md:py-3 max-md:last:border-b-0">
                <td className={`${CELL} max-md:absolute max-md:right-0 max-md:top-3`}>
                  <input
                    type="checkbox"
                    className="size-4 accent-action"
                    aria-label={`Select ${c.name}`}
                    checked={selected.has(c.id)}
                    onChange={() => onSelect(selected.has(c.id) ? [...selected].filter((id) => id !== c.id) : [...selected, c.id])}
                  />
                </td>
                <td className={`${CELL} md:min-w-48 max-md:pr-12`}>
                  <Link href={`/recruiter/student/${encodeURIComponent(c.id)}`} className="cs-link break-words">
                    {c.name}
                  </Link>
                  <span className="cs-muted block text-sm">{studies(c)}</span>
                  {c.location && <span className="cs-muted block text-sm">{c.location}</span>}
                </td>
                <td className={CELL}>
                  <span className="cs-muted text-sm md:hidden">Graduation: </span>
                  {c.graduation_year ?? 'Not given'}
                </td>
                <td className={`${CELL} md:min-w-52`}>
                  {c.verified_count === 0 ? (
                    <span className="cs-muted">No verified certificates</span>
                  ) : (
                    <>
                      <span className="font-semibold">
                        {c.verified_count}
                        <span className="md:sr-only"> verified</span>
                      </span>
                      <ul className="cs-muted text-sm">
                        {c.certifications.slice(0, 2).map((cert) => (
                          <li key={cert.id} className="break-words">
                            {cert.title}
                          </li>
                        ))}
                        {c.certifications.length > 2 && <li>and {c.certifications.length - 2} more</li>}
                      </ul>
                    </>
                  )}
                </td>
                <td className={CELL}>
                  <select
                    aria-label={`Stage of ${c.name}`}
                    className="cs-input min-h-9 w-40 py-1 text-sm"
                    value={stages[c.id] ?? ''}
                    disabled={!savedReady}
                    onChange={(e) => onStage(c, (e.target.value || null) as Stage | null)}
                  >
                    <option value="">No stage</option>
                    {Object.entries(STAGES).map(([value, text]) => (
                      <option key={value} value={value}>
                        {text}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={CELL}>
                  <div className="flex flex-wrap gap-2 lg:flex-nowrap">
                    <button
                      type="button"
                      aria-pressed={listed}
                      aria-label={`Shortlist ${c.name}`}
                      disabled={!savedReady}
                      className={`cs-btn cs-btn-quiet cs-btn-small whitespace-nowrap ${listed ? 'border-action bg-[#e6edfb]' : ''}`}
                      onClick={() => onShortlist(c)}
                    >
                      {listed ? 'On shortlist' : 'Shortlist'}
                    </button>
                    <button
                      type="button"
                      aria-label={`Contact ${c.name}`}
                      className="cs-btn cs-btn-quiet cs-btn-small whitespace-nowrap"
                      onClick={() => onOpenLog(c)}
                    >
                      Contact
                    </button>
                  </div>
                  {!safeEmail(c.email) && <span className="cs-muted mt-1 block text-sm">Contact details not shared</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
