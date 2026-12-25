/**
 * Dates without a time are parsed as UTC midnight, so they are also printed in UTC:
 * otherwise the date on a certificate moves back a day west of Greenwich.
 */
export function formatDate(value: string | null | undefined, fallback = 'Not given'): string {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return date.toLocaleDateString(undefined, { dateStyle: 'medium', ...(dateOnly ? { timeZone: 'UTC' } : {}) });
}

export function verificationUrl(credentialId: string): string {
  return `${window.location.origin}/verify?id=${encodeURIComponent(credentialId)}`;
}

export function credentialFileName(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
  return `credential-${slug || 'certificate'}.json`;
}
