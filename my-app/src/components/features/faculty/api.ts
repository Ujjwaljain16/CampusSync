import { ApiError } from '@/lib/apiClient';

/** fetch + `{ data }` envelope, without X-Organization-ID: the queue ignores it, so history and figures must not follow another organization. */
export async function callApi<T>(url: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(
      url,
      body === undefined
        ? undefined
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    );
  } catch {
    throw new ApiError('The server could not be reached. Check your connection and try again.', 0);
  }
  const json = (await res.json().catch(() => null)) as { data?: T; error?: unknown } | null;
  if (!res.ok) {
    throw new ApiError(typeof json?.error === 'string' ? json.error : `The request failed (${res.status}).`, res.status);
  }
  return json?.data as T;
}

export const messageOf = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

/** Date-only values are calendar days, so they must not shift with the reader's time zone. */
export function formatDate(value: string | null | undefined, missing = 'Not recorded'): string {
  if (!value || Number.isNaN(Date.parse(value))) return missing;
  const dayOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium', ...(dayOnly ? { timeZone: 'UTC' } : {}) });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value || Number.isNaN(Date.parse(value))) return 'Not recorded';
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
