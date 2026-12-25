// @vitest-environment node
/**
 * GET /api/certificates/unissued with the real supabase-js against a small PostgREST stand-in that applies the
 * filters found in the URL, so a dropped organization or credential filter changes the answer.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { COOKIE_PREFIX, calls, cookieJar, fakeSession, fakeUser, installFetchStub, json, sessionCookieValue, setEnv, type Handler } from '../helpers/gotrueStub';
import { uuid } from './fakeSupabase';

vi.mock('next/headers', () => ({ cookies: async () => cookieJar.store }));

import { GET } from '@/app/api/certificates/unissued/route';

const [ORG, OTHER_ORG, REVIEWER, STUDENT] = [uuid(100), uuid(101), uuid(1), uuid(2)];

interface Cert {
  id: string;
  title: string;
  student_id: string;
  organization_id: string;
  verification_status: string;
  updated_at: string;
  verifiable_credentials: Array<{ id: string; status: string }>;
}
const cert = (n: number, title: string, over: Partial<Cert> = {}): Cert => ({
  id: uuid(n),
  title,
  student_id: STUDENT,
  organization_id: ORG,
  verification_status: 'verified',
  updated_at: `2026-01-01T00:00:00.${String(n).padStart(3, '0')}Z`,
  verifiable_credentials: [],
  ...over,
});

let certs: Cert[];
let roles: Array<Record<string, unknown>>;

const certificates: Handler = ({ url, headers }) => {
  const q = url.searchParams;
  const orgs = q.get('organization_id')?.match(/^in\.\((.*)\)$/)?.[1].split(',');
  const status = q.get('verification_status')?.replace(/^eq\./, '');
  const rows = certs
    .filter((c) => !orgs || orgs.includes(c.organization_id))
    .filter((c) => !status || c.verification_status === status)
    .filter((c) => q.get('verifiable_credentials') !== 'is.null' || c.verifiable_credentials.length === 0)
    .sort((a, b) => (q.get('order') === 'updated_at.desc' ? b.updated_at.localeCompare(a.updated_at) : 0));
  const page = rows.slice(0, Number(q.get('limit') ?? 1000));
  const total = headers.get('prefer')?.includes('count=exact') ? rows.length : '*';
  return json(page, 200, { 'content-range': `0-${page.length - 1}/${total}` });
};

const get = async () => {
  const res = await GET(new NextRequest('http://localhost/api/certificates/unissued'));
  return { status: res.status, body: await res.json() };
};
const callsTo = (table: string) => calls.filter((c) => c.path === `/rest/v1/${table}`);
const role = (name: string, over: Record<string, unknown> = {}) => ({
  user_id: REVIEWER, role: name, organization_id: ORG, approval_status: 'approved', created_at: '2026-01-01', ...over,
});

beforeEach(() => {
  setEnv();
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  cookieJar.reset();
  const user = fakeUser(REVIEWER, 'reviewer@campus.test');
  cookieJar.jar.set(COOKIE_PREFIX, sessionCookieValue(fakeSession(user)));
  certs = [cert(10, 'Algebra')];
  roles = [role('faculty')];
  installFetchStub({
    'GET /auth/v1/user': () => json(user),
    'GET /rest/v1/user_roles': ({ headers }) => json(headers.get('accept')?.includes('pgrst.object') ? roles[0] : roles),
    'GET /rest/v1/certificates': certificates,
    'GET /rest/v1/profiles': () => json([{ id: STUDENT, full_name: 'Asha Rao' }]),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('GET /api/certificates/unissued', () => {
  it('lists only approved certificates that have no credential of any status, newest first', async () => {
    certs.push(
      cert(11, 'Biology'),
      cert(12, 'Issued', { verifiable_credentials: [{ id: 'vc1', status: 'active' }] }),
      cert(13, 'Withdrawn', { verifiable_credentials: [{ id: 'vc2', status: 'revoked' }] }),
      cert(14, 'Waiting', { verification_status: 'pending' }),
      cert(15, 'Refused', { verification_status: 'rejected' })
    );
    const { status, body } = await get();
    expect(status).toBe(200);
    expect(body.data).toEqual({
      items: [
        { id: uuid(11), title: 'Biology', student_name: 'Asha Rao' },
        { id: uuid(10), title: 'Algebra', student_name: 'Asha Rao' },
      ],
      total: 2,
    });
  });

  it("never lists another organization's certificates, even when that organization is asked for", async () => {
    certs.push(cert(20, 'Elsewhere', { organization_id: OTHER_ORG }));
    const res = await GET(
      new NextRequest(`http://localhost/api/certificates/unissued?organization_id=${OTHER_ORG}`, { headers: { 'x-organization-id': OTHER_ORG } })
    );
    expect((await res.json()).data).toMatchObject({ items: [{ title: 'Algebra' }], total: 1 });
    expect(callsTo('certificates')[0].url.searchParams.get('organization_id')).toBe(`in.(${ORG})`);
  });

  it('reads with the service role, so hidden credentials do not look missing', async () => {
    await get();
    expect(callsTo('certificates')[0].headers.get('apikey')).toBe('service-key');
  });

  it('reports the full number when there are more than it returns, without a query per row', async () => {
    certs = Array.from({ length: 130 }, (_, i) => cert(200 + i, `Certificate ${i}`));
    const { body } = await get();
    expect(body.data.items).toHaveLength(100);
    expect(body.data.total).toBe(130);
    expect(callsTo('certificates')).toHaveLength(1);
    expect(callsTo('profiles')).toHaveLength(1);
  });

  it.each(['student', 'recruiter'])('refuses a %s', async (name) => {
    roles = [role(name)];
    expect((await get()).status).toBe(403);
    expect(callsTo('certificates')).toHaveLength(0);
  });

  it('refuses a reviewer who is not approved yet', async () => {
    roles = [role('faculty', { approval_status: 'pending' })];
    expect((await get()).status).toBe(403);
    expect(callsTo('certificates')).toHaveLength(0);
  });

  it('answers 500 without database details when the lookup fails', async () => {
    installFetchStub({
      'GET /auth/v1/user': () => json(fakeUser(REVIEWER)),
      'GET /rest/v1/user_roles': ({ headers }) => json(headers.get('accept')?.includes('pgrst.object') ? roles[0] : roles),
      'GET /rest/v1/certificates': () => json({ code: 'PGRST200', message: 'secret detail' }, 400),
    });
    const { status, body } = await get();
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('secret detail');
  });
});
