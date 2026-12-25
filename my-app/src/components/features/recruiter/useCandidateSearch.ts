'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiFetchJson } from '@/lib/apiClient';
import type { Candidate } from './types';

export const PAGE_SIZE = 20;
const DEBOUNCE_MS = 300;

/** Named after the query parameters of GET /api/recruiter/search-students. */
export interface Filters {
  q: string;
  certification: string;
  institution: string;
  graduation_year: string;
  min_gpa: string;
  has_certificates: boolean;
}

export const NO_FILTERS: Filters = {
  q: '',
  certification: '',
  institution: '',
  graduation_year: '',
  min_gpa: '',
  has_certificates: false,
};

export interface SearchPage {
  total: number;
  total_exact?: boolean;
  limit: number;
  offset: number;
  has_more: boolean;
}

export function toQuery(filters: Filters, offset: number): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    const text = typeof value === 'string' ? value.trim() : value ? 'true' : '';
    // The server reads a half-typed year as 1950.
    if (!text || (key === 'graduation_year' && !/^\d{4}$/.test(text))) continue;
    params.set(key, text);
  }
  if (offset > 0) params.set('offset', String(offset));
  return params;
}

function fromQuery(params: URLSearchParams): { filters: Filters; offset: number } {
  const text = (key: keyof Filters) => params.get(key) ?? '';
  return {
    filters: {
      q: text('q'),
      certification: text('certification'),
      institution: text('institution'),
      graduation_year: text('graduation_year'),
      min_gpa: text('min_gpa'),
      has_certificates: params.get('has_certificates') === 'true',
    },
    offset: Math.max(0, Number.parseInt(params.get('offset') ?? '0', 10) || 0),
  };
}

/** Search state. It is mirrored in the address so that coming back from a candidate keeps the results. */
export function useCandidateSearch(ready: boolean) {
  const [search, setSearch] = useState({ filters: NO_FILTERS, offset: 0 });
  const [restored, setRestored] = useState(false);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [page, setPage] = useState<SearchPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceNext = useRef(false);

  useEffect(() => {
    if (!ready) return;
    setSearch(fromQuery(new URLSearchParams(window.location.search)));
    setRestored(true);
  }, [ready]);

  const run = useCallback(async (filters: Filters, offset: number) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(null);
    try {
      const query = toQuery(filters, offset);
      window.history.replaceState(null, '', query.size ? `?${query}` : window.location.pathname);
      query.set('limit', String(PAGE_SIZE));
      const data = await apiFetchJson<{ students?: Candidate[]; pagination?: SearchPage }>(
        `/api/recruiter/search-students?${query}`,
        { signal: controller.signal }
      );
      if (controller.signal.aborted) return;
      setCandidates(data.students ?? []);
      setPage(data.pagination ?? null);
    } catch (e) {
      if (controller.signal.aborted) return;
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!restored) return;
    const delay = debounceNext.current ? DEBOUNCE_MS : 0;
    debounceNext.current = false;
    const timer = setTimeout(() => void run(search.filters, search.offset), delay);
    return () => clearTimeout(timer);
  }, [restored, search, run]);

  useEffect(() => () => abortRef.current?.abort(), []);

  return {
    filters: search.filters,
    candidates,
    page,
    loading,
    error,
    setFilters: (filters: Filters) => {
      debounceNext.current = true;
      setSearch({ filters, offset: 0 });
    },
    setOffset: (offset: number) => setSearch((prev) => ({ ...prev, offset: Math.max(0, offset) })),
    searchNow: () => void run(search.filters, search.offset),
  };
}
