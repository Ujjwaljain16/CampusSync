// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const h = vi.hoisted(() => ({
  user: { id: 'u1', email: 'a@b.test' } as { id: string; email: string } | null,
  roles: { data: [] as unknown, error: null as { message: string } | null },
}));
vi.mock('@supabase/ssr', () => ({
  createServerClient: () => {
    const q: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'order']) q[m] = () => q;
    q.then = (ok: (v: unknown) => unknown) => Promise.resolve(h.roles).then(ok);
    return { auth: { getUser: async () => ({ data: { user: h.user }, error: null }) }, from: () => q };
  },
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

import { withAuth, withRole } from '@/lib/api/middleware/auth';
import { getServerUserWithRole } from '@/lib/supabaseServer';
import { GET as meGET } from '@/app/api/auth/me/route';
import { POST as clientErrorPOST } from '@/app/api/client-error/route';

const request = new NextRequest('http://localhost/api/x');
const ok = async () => NextResponse.json({ ok: true });
const row = (role: string, organization_id: string, created_at: string) => ({ role, organization_id, approval_status: 'approved', created_at });
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'k');
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
  h.user = { id: 'u1', email: 'a@b.test' };
  h.roles = { data: [row('student', 'o1', '2026-01-01')], error: null };
});

describe('withRole', () => {
  it('answers 200, 403 or 401 depending on who asks', async () => {
    expect((await withRole(['student'], ok)(request)).status).toBe(200);
    expect((await withRole(['faculty'], ok)(request)).status).toBe(403);
    h.user = null;
    expect((await withRole(['student'], ok)(request)).status).toBe(401);
  });

  it('lets nobody through while the roles cannot be read', async () => {
    h.roles = { data: null, error: { message: 'secret detail' } };
    const res = await withRole(['student'], ok)(request);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('secret detail');
    const me = await meGET();
    expect(me.status).toBe(500);
    expect(await me.text()).not.toContain('secret detail');
  });
});

it('withAuth answers an unexpected error with fixed text', async () => {
  const res = await withAuth(async () => { throw new Error('secret detail'); })(request);
  expect(res.status).toBe(500);
  expect(await res.text()).not.toContain('secret detail');
});

it('reports the student organization next to a higher role elsewhere', async () => {
  h.roles = { data: [row('student', 'o1', '2026-01-01'), row('faculty', 'o2', '2026-01-02')], error: null };
  expect(await getServerUserWithRole()).toMatchObject({ role: 'faculty', organizationId: 'o2', studentOrganizationId: 'o1' });
});

describe('POST /api/client-error', () => {
  const send = (body: string, ip: string) =>
    clientErrorPOST(new NextRequest('http://localhost/api/client-error', { method: 'POST', body, headers: { 'x-real-ip': ip } }));

  it('writes one shortened line to the server log', async () => {
    expect((await send(JSON.stringify({ message: `a\nb${'x'.repeat(900)}`, path: '/p' }), '10.0.0.1')).status).toBe(204);
    const line = log.mock.calls.at(-1)![1] as string;
    expect(line).not.toContain('\n');
    expect(line.length).toBeLessThan(400);
  });

  it('refuses anything else', async () => {
    expect((await send('nope', '10.0.0.2')).status).toBe(400);
    expect((await send('{}', '10.0.0.2')).status).toBe(400);
    expect((await send(JSON.stringify({ message: 'x'.repeat(5000) }), '10.0.0.2')).status).toBe(400);
  });
});
