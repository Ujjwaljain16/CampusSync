// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { FakeDb, uuid } from '../helpers/fakeSupabase';

const state = vi.hoisted(() => ({ db: null as unknown as FakeDb }));
vi.mock('@/lib/supabaseServer', () => ({ createSupabaseAdminClient: async () => state.db.client(null) }));
const verifyOtp = vi.hoisted(() => ({ result: { data: { user: null as { id: string } | null }, error: null as { message: string } | null }, types: [] as string[] }));
vi.mock('@supabase/ssr', () => ({
  createServerClient: (_url: string, _key: string, opts: { cookies: { setAll: (c: unknown[]) => void } }) => ({
    auth: {
      verifyOtp: async ({ type }: { type: string }) => {
        verifyOtp.types.push(type);
        opts.cookies.setAll([{ name: 'sb-auth', value: 'session', options: { path: '/' } }]);
        return verifyOtp.result;
      },
    },
  }),
}));

import { GET as confirmGET } from '@/app/auth/confirm/route';

const ORG = uuid(1);
const USER = uuid(20);
const ADMIN = uuid(13);

describe('invitation link', () => {
  const open = (type: string) => confirmGET(new NextRequest(`http://localhost/auth/confirm?token_hash=t&type=${type}`));
  const roles = (assigned_by: string | null) =>
    state.db.seed('user_roles', [{ id: uuid(600), user_id: USER, organization_id: ORG, role: 'faculty', approval_status: 'pending', assigned_by }]);

  beforeEach(() => {
    state.db = new FakeDb();
    verifyOtp.types.length = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'log').mockImplementation(() => {});
    verifyOtp.result = { data: { user: { id: USER } }, error: null };
  });

  it('approves the role the admin recorded and lets the person choose a password', async () => {
    roles(ADMIN);
    const res = await open('invite');
    expect(res.headers.get('location')).toBe('http://localhost/reset-password');
    expect(res.cookies.get('sb-auth')?.value).toBe('session');
    expect(state.db.rows('user_roles')[0].approval_status).toBe('approved');
  });

  it('leaves a role nobody assigned pending', async () => {
    roles(null);
    await open('invite');
    expect(state.db.rows('user_roles')[0].approval_status).toBe('pending');
  });

  it('does not approve anything for a signup confirmation or an unknown type', async () => {
    roles(ADMIN);
    expect((await open('signup')).headers.get('location')).toContain('/login?message=');
    expect((await open('recovery')).headers.get('location')).toContain('/login?error=');
    expect(verifyOtp.types).toEqual(['signup']);
    expect(state.db.rows('user_roles')[0].approval_status).toBe('pending');
  });

  it('answers an expired link with fixed text', async () => {
    verifyOtp.result = { data: { user: null }, error: { message: 'internal detail' } };
    const location = (await open('invite')).headers.get('location')!;
    expect(location).toContain('/login?error=');
    expect(location).not.toContain('internal');
  });
});
