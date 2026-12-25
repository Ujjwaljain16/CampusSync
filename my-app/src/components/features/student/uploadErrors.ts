import { ApiError } from '@/lib/apiClient';

/** Turn API failures from the read and create routes into messages that say what to do. */
export function describeUploadError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return err instanceof Error ? err.message : fallback;
  const given = err.message && !err.message.startsWith('Request failed') ? err.message : null;
  switch (err.status) {
    case 400:
    case 413:
      return given ?? 'The file is invalid or larger than 10 MB. Choose another file.';
    case 401:
      return 'Your session has expired. Sign in again.';
    case 403:
      return given ?? 'Only approved students can upload certificates.';
    case 422:
      return given ?? 'The certificate could not be read. Try a clearer image or PDF.';
    case 429:
      return given ?? 'You have reached the upload limit. Wait a little and try again.';
    case 502:
      return 'Gemini could not read the file. Try again.';
    case 504:
      return 'Gemini took too long to answer. Try again.';
    default:
      return given ?? fallback;
  }
}
