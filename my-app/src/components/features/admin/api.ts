import { ApiError, unwrapData } from '@/lib/apiClient';

export { formatDate, formatDateTime, messageOf } from '@/components/features/faculty/api';

/** Without X-Organization-ID: these screens act on the administrator's own organization, not on one picked elsewhere. */
export async function request<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      cache: 'no-store',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('The server could not be reached. Check your connection and try again.', 0);
  }
  const json = (await res.json().catch(() => null)) as { error?: unknown } | null;
  if (!res.ok) {
    throw new ApiError(typeof json?.error === 'string' ? json.error : `The request failed (${res.status}).`, res.status, json);
  }
  if (json === null) throw new ApiError('The server sent an answer that could not be read.', res.status);
  return unwrapData<T>(json);
}
