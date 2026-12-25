// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/privacy/recruiterAccess', () => ({ getApprovedStudentOrgs: async () => new Map() }));
import { searchStudents } from '@/lib/privacy/studentSearch';

let profiles = 0;
const db = {
  from: () => {
    const q: Record<string, unknown> = {};
    let window = [0, 0];
    for (const m of ['select', 'in', 'order', 'or', 'gte', 'eq']) q[m] = () => q;
    q.range = (from: number, to: number) => { window = [from, to]; return q; };
    q.then = (ok: (v: unknown) => unknown) =>
      Promise.resolve({ data: Array.from({ length: Math.max(0, Math.min(profiles, window[1] + 1) - window[0]) }, (_, i) => ({ id: `p${window[0] + i}` })), error: null }).then(ok);
    return q;
  },
};
const search = () => searchStudents(db as never, ['org'], {}, { offset: 0, limit: 20 });

beforeEach(() => { profiles = 0; });

it('offers no next page when the scan limit is reached without a further match', async () => {
  profiles = 5000;
  expect(await search()).toMatchObject({ students: [], hasMore: false, truncated: true, totalExact: false });
});

it('reports a complete scan as complete', async () => {
  profiles = 30;
  expect(await search()).toMatchObject({ hasMore: false, truncated: false, totalExact: true });
});
