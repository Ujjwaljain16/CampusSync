// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
const h = vi.hoisted(() => ({ roles: [] as Array<{ role: string; approval_status: string }>, user: { id: 'u1', email: 'a@b.test' } as { id: string; email: string } | null, profile: null as null | { full_name: string } }));
function query(table: string) {
  let rows = h.roles;
  const q: Record<string, unknown> = {
    select: () => q,
    eq: (c: string, v: string) => { if (c === 'role') rows = rows.filter((r) => r.role === v); return q; },
    maybeSingle: async () => table === 'profiles' ? { data: h.profile, error: null }
      : rows.length > 1 ? { data: null, error: { code: 'PGRST116' } } : { data: rows[0] ?? null, error: null },
    then: (ok: (v: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(ok),
  };
  return q;
}
vi.mock('@/lib/supabase/middleware', () => ({ updateSession: async (req: NextRequest) => {
  const supabaseResponse = NextResponse.next({ request: req });
  supabaseResponse.cookies.set('sb-auth', 'refreshed', { httpOnly: true, path: '/' });
  return { supabaseResponse, user: h.user, supabase: { from: query } };
} }));
vi.mock('next/navigation', () => ({ redirect: (to: string) => { throw Object.assign(new Error('NEXT_REDIRECT'), { to }); } }));
vi.mock('@/lib/supabaseServer', () => ({
  getServerUserWithRole: async () => ({ user: h.user, role: 'student', approvalStatus: h.roles[0]?.approval_status, organizationId: h.roles[0] ? 'o1' : undefined }),
  createSupabaseServerClient: async () => ({ from: query }),
}));
import { middleware } from '@/middleware';
import Dashboard from '@/app/dashboard/page';
const go = (p: string) => middleware(new NextRequest(`http://localhost${p}`));
const dash = async () => { try { await Dashboard(); return 'rendered'; } catch (e) { return (e as { to?: string }).to; } };
beforeEach(() => { vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://x.test'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'k'); h.roles = []; h.user = { id: 'u1', email: 'a@b.test' }; h.profile = null; });
describe('where a signed-in visitor is sent', () => {
  it('redirect keeps the refreshed session cookie', async () => {
    h.roles = [{ role: 'student', approval_status: 'approved' }];
    const r = await go('/login');
    expect(r.headers.get('location')).toBe('http://localhost/dashboard');
    expect(r.cookies.get('sb-auth')?.value).toBe('refreshed');
  });
  it('a signed-in user with no role can open /signup', async () => { expect((await go('/signup?oauth=true')).headers.get('location')).toBeNull(); });
  it('a recruiter with two pending rows is sent to waiting', async () => {
    h.roles = [{ role: 'recruiter', approval_status: 'pending' }, { role: 'recruiter', approval_status: 'pending' }];
    expect((await go('/recruiter/dashboard')).headers.get('location')).toBe('http://localhost/recruiter/waiting');
  });
  it('an approved student with a pending faculty row is not locked out', async () => {
    h.roles = [{ role: 'student', approval_status: 'approved' }, { role: 'faculty', approval_status: 'pending' }];
    expect((await go('/login')).headers.get('location')).toBe('http://localhost/dashboard');
  });
  it('dashboard sends a user without a role to signup', async () => { expect(await dash()).toMatch(/^\/signup\?/); });
  it('dashboard sends a student without a profile name to onboarding', async () => { h.roles = [{ role: 'student', approval_status: 'approved' }]; expect(await dash()).toBe('/onboarding'); });
  it('dashboard sends a complete student to the student dashboard', async () => { h.roles = [{ role: 'student', approval_status: 'approved' }]; h.profile = { full_name: 'A' }; expect(await dash()).toBe('/student/dashboard'); });
});
