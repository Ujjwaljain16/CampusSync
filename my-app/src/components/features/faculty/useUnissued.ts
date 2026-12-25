import { useCallback, useEffect, useRef, useState } from 'react';
import { callApi, messageOf } from './api';

/** An approved certificate that has no credential. */
export interface UnissuedCertificate {
  id: string;
  title: string;
  student_name?: string | null;
  /** Why the last attempt on this page failed. */
  error?: string;
}

interface UnissuedResponse {
  items: UnissuedCertificate[];
  total: number;
}

const without = <T extends { id: string }>(list: T[], id: string) => list.filter((item) => item.id !== id);

/** The server's list, plus the failures seen on this page with their reasons. */
export function useUnissued() {
  const [stored, setStored] = useState<UnissuedResponse>({ items: [], total: 0 });
  const [failed, setFailed] = useState<UnissuedCertificate[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  // An answer requested before a decision must not overwrite the one requested after it.
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      const data = await callApi<UnissuedResponse>('/api/certificates/unissued');
      if (request !== latest.current) return;
      setStored(data);
      setLoadError(null);
    } catch (e) {
      if (request === latest.current) setLoadError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addFailures = useCallback((items: UnissuedCertificate[]) => {
    setFailed((prev) => [...items, ...prev.filter((old) => !items.some((item) => item.id === old.id))]);
  }, []);

  const markIssued = useCallback((id: string) => {
    setFailed((prev) => without(prev, id));
    setStored((prev) => {
      const items = without(prev.items, id);
      return { items, total: prev.total - (prev.items.length - items.length) };
    });
  }, []);

  const byId = new Map(stored.items.map((item) => [item.id, item]));
  const items = [
    ...failed.map((item) => ({ ...byId.get(item.id), ...item })),
    ...stored.items.filter((item) => !failed.some((f) => f.id === item.id)),
  ];
  return { items, total: Math.max(stored.total, items.length), loadError, reload, addFailures, markIssued };
}
