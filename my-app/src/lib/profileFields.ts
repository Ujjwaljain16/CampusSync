type Parsed = { value?: number; error?: string };

const isEmpty = (v: unknown) => v === undefined || v === null || v === '';
const toNumber = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.trim()) : NaN);

/** Whole year from 1950 to ten years ahead. An empty input gives neither a value nor an error. */
export function parseGraduationYear(input: unknown): Parsed {
  if (isEmpty(input)) return {};
  const n = toNumber(input);
  const maxYear = new Date().getFullYear() + 10;
  if (!Number.isInteger(n) || n < 1950 || n > maxYear) {
    return { error: `graduation_year must be a whole year between 1950 and ${maxYear}` };
  }
  return { value: n };
}

/** Number from 0 to 10. An empty input gives neither a value nor an error. */
export function parseGpa(input: unknown): Parsed {
  if (isEmpty(input)) return {};
  const n = toNumber(input);
  if (!Number.isFinite(n) || n < 0 || n > 10) return { error: 'gpa must be a number between 0 and 10' };
  return { value: n };
}
