import { useId } from 'react';
import { NO_FILTERS, toQuery, type Filters } from './useCandidateSearch';

interface CandidateFiltersProps {
  filters: Filters;
  onChange: (filters: Filters) => void;
  onSubmit: () => void;
}

export function CandidateFilters({ filters, onChange, onSubmit }: CandidateFiltersProps) {
  const id = useId();
  const field = (key: Exclude<keyof Filters, 'has_certificates'>) => ({
    id: `${id}-${key}`,
    value: filters[key],
    className: 'cs-input',
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...filters, [key]: e.target.value }),
  });
  const label = (key: string, text: string) => (
    <label className="cs-label" htmlFor={`${id}-${key}`}>
      {text}
    </label>
  );

  return (
    <form
      role="search"
      aria-label="Candidates"
      className="cs-sheet mb-5 p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2">
          {label('q', 'Name, major or university')}
          <input type="search" {...field('q')} />
        </div>
        <div className="sm:col-span-2">
          {label('certification', 'Words in a verified certificate title')}
          <input type="search" {...field('certification')} />
        </div>
        <div className="sm:col-span-2">
          {label('institution', 'University')}
          <input type="search" {...field('institution')} />
        </div>
        <div>
          {label('graduation_year', 'Graduation year')}
          <input inputMode="numeric" maxLength={4} {...field('graduation_year')} />
        </div>
        <div>
          {label('min_gpa', 'Minimum GPA')}
          <input type="number" min={0} max={10} step={0.1} aria-describedby={`${id}-gpa-note`} {...field('min_gpa')} />
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
          <input
            type="checkbox"
            className="size-4 accent-action"
            checked={filters.has_certificates}
            onChange={(e) => onChange({ ...filters, has_certificates: e.target.checked })}
          />
          Only with verified certificates
        </label>
        <p id={`${id}-gpa-note`} className="cs-muted text-sm">
          A minimum GPA finds only students who share theirs.
        </p>
        <div className="flex gap-2">
          {toQuery(filters, 0).size > 0 && (
            <button type="button" className="cs-btn cs-btn-quiet" onClick={() => onChange(NO_FILTERS)}>
              Clear filters
            </button>
          )}
          <button type="submit" className="cs-btn cs-btn-primary">
            Search
          </button>
        </div>
      </div>
    </form>
  );
}
