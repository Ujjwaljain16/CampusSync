import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/dashboard',
  useRouter: () => ({ push }),
  useParams: () => ({ orgId: 'o1' }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ toast }));

import PeoplePage from '@/app/admin/dashboard/page';
import ApprovalsPage from '@/app/admin/faculty-approvals/page';
import CredentialsPage from '@/app/admin/vc-management/page';
import AnalyticsPage from '@/app/admin/analytics/page';
import RoleRequestsPage from '@/app/admin/role-requests/page';
import OrganizationsPage from '@/app/admin/super/page';
import OrganizationPage from '@/app/admin/super/organizations/[orgId]/page';
import NewOrganizationPage from '@/app/admin/super/organizations/new/page';
import SetupPage from '@/app/setup/page';

type Handler = (url: string, body: Record<string, unknown> | null, method: string) => unknown;
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let role: string;
let handler: Handler;
let fetchMock: ReturnType<typeof vi.fn>;
const sent = (url: string, method = 'POST') =>
  fetchMock.mock.calls.filter((c) => String(c[0]).startsWith(url) && c[1]?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.history.pushState({}, '', '/');
  role = 'org_admin';
  handler = () => reply({ data: [] });
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/auth/me') return reply({ user_id: 'me', role });
    const answer = handler(url, init?.body ? JSON.parse(init.body as string) : null, init?.method ?? 'GET');
    return answer instanceof Response ? answer : reply(answer);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('people', () => {
  const person = (user_id: string, personRole: string, name: string, extra = {}) => ({
    user_id,
    role: personRole,
    organization_id: 'o1',
    approval_status: 'approved',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
    auth_users: { email: `${user_id}@x.test`, full_name: name, created_at: '2026-01-01T00:00:00Z' },
    ...extra,
  });
  const people = [
    person('me', 'org_admin', 'Dev Kapoor'),
    person('s1', 'student', 'Asha Verma'),
    person('f1', 'faculty', 'Rohan Iyer'),
    person('a1', 'admin', 'Lin Ode'),
    person('p1', 'org_admin', 'Pia Main', { is_primary_admin: true }),
  ];
  beforeEach(() => {
    handler = (url, _body, method) => {
      if (url.startsWith('/api/admin/roles') && method === 'GET') return { data: people };
      if (url.startsWith('/api/admin/faculty-approvals')) return { data: [{}, {}] };
      return { data: {} };
    };
  });

  it('filters by search and role, and names who is waiting', async () => {
    render(<PeoplePage />);
    await screen.findByText('Asha Verma');
    expect(await screen.findByText(/2 people are waiting for approval/)).toBeTruthy();
    type('Search by name or email', 'rohan');
    expect(screen.queryByText('Asha Verma')).toBeNull();
    type('Search by name or email', '');
    type('Role', 'student');
    expect(screen.queryByText('Rohan Iyer')).toBeNull();
    expect(screen.getByText('1 of 5')).toBeTruthy();
  });

  it('says what the person gains and loses, then changes the role in that organization', async () => {
    render(<PeoplePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change role of Rohan Iyer' }));
    expect(button('Change role').disabled).toBe(true);
    type('New role', 'student');
    expect(screen.getByText(/will be able to upload certificates/)).toBeTruthy();
    expect(screen.getByText(/will no longer be able to review student certificates/)).toBeTruthy();
    fireEvent.click(button('Change role'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Role changed', expect.any(String)));
    expect(bodyOf(sent('/api/admin/roles/change')[0])).toMatchObject({ user_id: 'f1', organization_id: 'o1', new_role: 'student' });
  });

  it('asks for a real reason before an administrator is demoted', async () => {
    render(<PeoplePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change role of Lin Ode' }));
    type('New role', 'faculty');
    type('Reason', 'left');
    fireEvent.click(button('Change role'));
    expect(await screen.findByText('Write at least 10 characters.')).toBeTruthy();
    expect(sent('/api/admin/roles/change')).toHaveLength(0);
    type('Reason', 'Left the department in May');
    fireEvent.click(button('Change role'));
    await waitFor(() => expect(sent('/api/admin/roles/change')).toHaveLength(1));
    expect(bodyOf(sent('/api/admin/roles/change')[0]).reason).toBe('Left the department in May');
  });

  it('offers nothing for yourself, the primary administrator, or roles the server would refuse', async () => {
    role = 'admin';
    render(<PeoplePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Change role of Asha Verma' }));
    const options = within(screen.getByLabelText('New role')).getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Choose a role', 'Faculty']);
    for (const name of ['Dev Kapoor', 'Lin Ode', 'Pia Main']) {
      expect(screen.queryByRole('button', { name: `Change role of ${name}` })).toBeNull();
    }
  });

  it('sends recruiter access to the approvals page instead of removing the role here', async () => {
    people.push(person('r1', 'recruiter', 'Mira Shah'));
    render(<PeoplePage />);
    const link = await screen.findByRole('link', { name: 'Manage access of Mira Shah' });
    expect(link.getAttribute('href')).toBe('/admin/faculty-approvals?status=all&role=recruiter');
    expect(screen.queryByRole('button', { name: 'Remove role of Mira Shah' })).toBeNull();
    people.pop();
  });

  it('keeps a refusal visible in the dialog', async () => {
    const base = handler;
    handler = (url, body, method) => (method === 'DELETE' ? reply({ error: 'Role assignment changed concurrently' }, 409) : base(url, body, method));
    render(<PeoplePage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove role of Rohan Iyer' }));
    fireEvent.click(button('Remove role'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/changed concurrently/);
    expect(sent('/api/admin/roles', 'DELETE')[0][0]).toBe('/api/admin/roles?user_id=f1&organization_id=o1');
  });

  it('loads every page of a large organization', async () => {
    const many = Array.from({ length: 500 }, (_, i) => person(`u${i}`, 'student', `Student ${i}`));
    handler = (url) => {
      if (url.includes('offset=0')) return { data: many };
      if (url.includes('offset=500')) return { data: [person('last', 'faculty', 'Last Person')] };
      return { data: [] };
    };
    render(<PeoplePage />);
    expect(await screen.findByText('501 in total')).toBeTruthy();
  });
});

describe('approvals', () => {
  const base = { approval_status: 'pending', created_at: '2026-01-01T00:00:00Z', approved_at: null, company_name: null };
  const faculty = { ...base, user_id: 'f', role: 'faculty', organization_id: 'o1', user_name: 'Leena Das', user_email: 'l@x.test', organization_name: 'Northfield' };
  const recruiter = { ...base, user_id: 'r', role: 'recruiter', organization_id: null, user_name: 'Mira Shah', user_email: 'm@x.test', organization_name: 'Acme', company_name: 'Acme' };

  it('separates faculty from recruiters and says what approval grants', async () => {
    handler = () => ({ success: true, data: [faculty, recruiter] });
    render(<ApprovalsPage />);
    expect(within(await screen.findByRole('table', { name: 'Faculty' })).getByText('Leena Das')).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Recruiters' })).getByText('Mira Shah')).toBeTruthy();
    fireEvent.click(button('Approve Mira Shah'));
    expect(screen.getByText(/ask organizations for access/)).toBeTruthy();
    fireEvent.click(button('Approve request'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Request approved', 'Mira Shah'));
    expect(bodyOf(sent('/api/admin/faculty-approvals')[0])).toEqual({ user_id: 'r', organization_id: null, approval_status: 'approved' });
  });

  it('sends the reason of a denial', async () => {
    handler = () => ({ success: true, data: [faculty] });
    render(<ApprovalsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Deny Leena Das' }));
    type('Reason (optional)', 'Not on our staff list');
    fireEvent.click(button('Deny request'));
    await waitFor(() => expect(sent('/api/admin/faculty-approvals')).toHaveLength(1));
    expect(bodyOf(sent('/api/admin/faculty-approvals')[0])).toMatchObject({ approval_status: 'denied', notes: 'Not on our staff list' });
  });

  it('lists recruiters with access and revokes with a reason, in the organization of the row', async () => {
    const open = { ...recruiter, organization_id: 'o1', organization_name: 'Northfield', approval_status: 'approved' };
    handler = (url, _body, method) => (method === 'POST' ? { success: true } : { data: url.includes('status=approved') ? [open] : [] });
    render(<ApprovalsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Show recruiters with access' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Revoke access of Mira Shah to Northfield' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/no longer search the students of Northfield/);
    type('Reason (optional)', 'Contract ended');
    fireEvent.click(button('Revoke access'));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Access revoked', 'Mira Shah'));
    const [call] = sent('/api/admin/org/revoke-access');
    expect(call[0]).toBe('/api/admin/org/revoke-access?organization_id=o1');
    expect(bodyOf(call)).toEqual({ recruiterId: 'r', reason: 'Contract ended' });
  });

  it('offers no revocation for access to the platform itself', async () => {
    handler = () => ({ data: [{ ...recruiter, approval_status: 'approved' }] });
    render(<ApprovalsPage />);
    await screen.findByText('Mira Shah');
    expect(screen.queryByRole('button', { name: /^Revoke/ })).toBeNull();
  });

  it('honours ?role= and asks the API for every status when "All" is chosen', async () => {
    window.history.pushState({}, '', '/admin/faculty-approvals?role=recruiter');
    render(<ApprovalsPage />);
    await waitFor(() => expect(sent('/api/admin/faculty-approvals?status=pending&role=recruiter', 'GET')).toHaveLength(1));
    type('Status', 'all');
    await waitFor(() => expect(sent('/api/admin/faculty-approvals?status=all&role=recruiter', 'GET')).toHaveLength(1));
  });
});

describe('credentials', () => {
  const UUID = '1b4e28ba-2fa1-41d2-883f-0016d3cca427';
  const URN = `urn:uuid:${UUID}`;
  const valid = { valid: true, revoked: false, credentialId: URN, issuedAt: '2026-01-02T00:00:00Z', credentialSubject: { title: 'BSc Physics', institution: 'Northfield', dateIssued: '2026-01-01' } };

  it('looks up a pasted link, then revokes with a reason after a warning', async () => {
    let revoked = false;
    handler = (url) => {
      if (url === '/api/vcs/revoke') {
        revoked = true;
        return { data: { status: 'revoked' } };
      }
      return { data: revoked ? { ...valid, valid: false, revoked: true, reason: 'revoked', revokedReason: 'Wrong grade' } : valid };
    };
    render(<CredentialsPage />);
    type('Credential id or verification link', `https://campus.example/verify?id=${encodeURIComponent(URN)}`);
    fireEvent.click(button('Look up credential'));
    await screen.findByRole('heading', { name: 'BSc Physics' });
    expect(fetchMock.mock.calls.some((c) => c[0] === `/api/vcs/verify?vcId=${encodeURIComponent(URN)}`)).toBe(true);

    fireEvent.click(button('Revoke credential'));
    const dialog = within(screen.getByRole('dialog'));
    expect(dialog.getByText(/cannot be undone/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Revoke credential' }));
    expect(await dialog.findByText('Write a reason first.')).toBeTruthy();
    expect(sent('/api/vcs/revoke')).toHaveLength(0);
    type('Reason', 'Wrong grade');
    fireEvent.click(dialog.getByRole('button', { name: 'Revoke credential' }));
    expect(await screen.findByText('Revoked')).toBeTruthy();
    expect(bodyOf(sent('/api/vcs/revoke')[0])).toEqual({ credentialId: URN, reason: 'Wrong grade' });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Revoke credential' })).toBeNull());
  });

  it('tries the bare id when the credential was signed without the urn prefix', async () => {
    handler = (url) => ({ data: url.includes('urn') ? { valid: false, reason: 'unknown_credential' } : { ...valid, credentialId: UUID } });
    render(<CredentialsPage />);
    type('Credential id or verification link', UUID);
    fireEvent.click(button('Look up credential'));
    expect(await screen.findByRole('heading', { name: 'BSc Physics' })).toBeTruthy();
  });

  it('refuses other text and offers no revocation for an unknown id', async () => {
    handler = () => ({ data: { valid: false, reason: 'unknown_credential' } });
    render(<CredentialsPage />);
    type('Credential id or verification link', 'hello');
    fireEvent.click(button('Look up credential'));
    expect(screen.getByRole('alert').textContent).toMatch(/not a credential id/);
    type('Credential id or verification link', UUID);
    fireEvent.click(button('Look up credential'));
    expect(await screen.findByText('Credential not found')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Revoke credential' })).toBeNull();
  });
});

describe('analytics', () => {
  it('shows the counted figures and nothing the API does not measure', async () => {
    handler = () => ({
      data: {
        totalCertificates: 3,
        verifiedCertificates: 2,
        pendingCertificates: 1,
        rejectedCertificates: 0,
        averageConfidenceScore: null,
        dailyStats: [{ date: '2026-01-01', certificates: 0, verified: 0 }, { date: '2026-01-02', certificates: 3, verified: 2 }],
        topInstitutions: [{ institution: 'Northfield', count: 3, verified: 2 }],
      },
    });
    render(<AnalyticsPage />);
    await screen.findByText('3 certificates');
    expect(screen.getByText('Not given')).toBeTruthy();
    expect(within(screen.getByRole('table', { name: 'Uploads by day' })).getAllByRole('row')).toHaveLength(2);
    expect(document.body.textContent).not.toMatch(/auto|uptime|success rate|NaN/i);
  });
});

describe('role requests', () => {
  it('reads the nested list the API returns', async () => {
    handler = () => ({ data: { data: [{ id: 'q1', requested_role: 'faculty', status: 'pending', created_at: '2026-01-01T00:00:00Z', requester_name: 'Ona', requester_email: 'o@x.test' }], pagination: {} } });
    render(<RoleRequestsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve Ona' }));
    fireEvent.click(button('Approve request'));
    await waitFor(() => expect(sent('/api/admin/role-requests/q1/approve')).toHaveLength(1));
  });
});

describe('organizations', () => {
  const org = (id: string, name: string, extra = {}) => ({ id, name, slug: id, type: 'university', is_active: true, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...extra });

  it('searches organizations, including ones without a contact email', async () => {
    handler = (url) => {
      if (url.endsWith('/organizations')) return { data: [org('north', 'Northfield'), org('second', 'Second College', { type: 'college' })] };
      if (url.endsWith('/stats')) return reply({ error: 'x' }, 500);
      return { data: [{}] };
    };
    render(<OrganizationsPage />);
    await screen.findByRole('link', { name: 'Northfield' });
    expect(screen.getByRole('link', { name: 'Review requests' }).getAttribute('href')).toBe('/admin/faculty-approvals?role=recruiter');
    type('Search by name, short name or email', 'second');
    expect(screen.queryByRole('link', { name: 'Northfield' })).toBeNull();
  });

  it('labels the figures by what the API really counts', async () => {
    handler = (url) =>
      url.endsWith('/stats')
        ? { data: { total_users: 9, total_students: 5, total_faculty: 2, total_recruiters: 1, total_certificates: 7, active_verifications: 4, pending_approvals: 3 } }
        : { data: org('o1', 'Northfield', { website: 'javascript:alert(1)' }) };
    render(<OrganizationPage />);
    expect((await screen.findByText('Verified certificates')).closest('tr')!.textContent).toContain('4');
    expect(screen.getByText('Certificates waiting for review').closest('tr')!.textContent).toContain('3');
    expect(screen.getByText('javascript:alert(1)').tagName).toBe('DD');
    expect(document.querySelector('a[href*="analytics"][href*="organizations"]')).toBeNull();
  });

  function fill() {
    type('Name', 'North Field');
    type('Contact email', 'c@n.test');
    type('Email domains that can sign up', 'n.test, s.n.test');
    type('Administrator name', 'Ada');
    type('Administrator email', 'ada@n.test');
    type('Temporary password', 'long-enough');
  }

  it('does not create the organization twice when only the administrator failed', async () => {
    let adminFails = true;
    handler = (url) => {
      if (url.endsWith('/admins')) return adminFails ? reply({ error: 'A valid email is required' }, 400) : reply({ admin: {} }, 201);
      return reply({ organization: { id: 'new1' } }, 201);
    };
    render(<NewOrganizationPage />);
    fill();
    fireEvent.click(button('Create organization'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/was created, but its administrator was not added/);
    adminFails = false;
    fireEvent.click(await screen.findByRole('button', { name: 'Add administrator' }));
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/super'));
    const creations = fetchMock.mock.calls.filter((c) => c[0] === '/api/v2/admin/super/organizations');
    expect(creations).toHaveLength(1);
    expect(bodyOf(creations[0])).toMatchObject({ slug: 'north-field', settings: { allowed_email_domains: ['n.test', 's.n.test'] } });
  });

  it('offers the suggested short names and invents no web address', async () => {
    handler = () => reply({ error: 'Organization slug already exists', suggestions: ['north-field-edu'] }, 409);
    render(<NewOrganizationPage />);
    fill();
    expect(document.body.textContent).not.toMatch(/campussync\.com/i);
    fireEvent.click(button('Create organization'));
    fireEvent.click(await screen.findByRole('button', { name: 'north-field-edu' }));
    expect((screen.getByLabelText('Short name') as HTMLInputElement).value).toBe('north-field-edu');
  });
});

describe('setup', () => {
  it('explains the missing settings and links nowhere that does not exist', async () => {
    handler = (url) => ({ data: url === '/api/auth/check-env' ? { configured: false } : {} });
    render(<SetupPage />);
    expect(await screen.findByText(/address or key is missing/)).toBeTruthy();
    expect(document.querySelector('a[href="/admin/setup"]')).toBeNull();
  });
});
