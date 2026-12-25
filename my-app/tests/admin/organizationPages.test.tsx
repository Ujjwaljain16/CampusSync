import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/super',
  useRouter: () => ({ push }),
  useParams: () => ({ orgId: 'o1' }),
}));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ toast }));

import AdminsPage from '@/app/admin/super/organizations/[orgId]/admins/page';
import AddAdminPage from '@/app/admin/super/organizations/[orgId]/admins/new/page';
import SettingsPage from '@/app/admin/super/organizations/[orgId]/settings/page';

const API = '/api/v2/admin/super/organizations/o1';
const org = {
  id: 'o1', name: 'Northfield', slug: 'north', type: 'college', email: 'c@n.test', phone: null, website: null, address: null,
  is_active: true, is_verified: true, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let answers: Record<string, () => Response>;
let fetchMock: ReturnType<typeof vi.fn>;
const sent = (method: string, url: string) => fetchMock.mock.calls.filter((c) => c[0] === url && (c[1]?.method ?? 'GET') === method);
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  vi.clearAllMocks();
  answers = { [`GET ${API}`]: () => reply({ data: org }) };
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => (answers[`${init?.method ?? 'GET'} ${url}`] ?? (() => reply({ error: 'unexpected' }, 500)))());
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('administrators', () => {
  const admin = (id: string, full_name: string, extra = {}) => ({
    id, full_name, email: `${id}@n.test`, role: 'org_admin', is_primary_admin: false, approval_status: 'approved', created_at: '2026-01-01T00:00:00Z', ...extra,
  });
  beforeEach(() => {
    answers[`GET ${API}/admins`] = () =>
      reply({ data: [admin('p', 'Pia Main', { is_primary_admin: true }), admin('a', 'Lin Ode', { role: 'admin' }), admin('w', 'Wes Wait', { approval_status: 'pending' })] });
  });

  it('protects the primary administrator and only promotes approved people', async () => {
    render(<AdminsPage />);
    await screen.findByText('Pia Main');
    expect(screen.queryByRole('button', { name: 'Remove Pia Main' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Make Wes Wait primary' })).toBeNull();
    answers[`POST ${API}/primary-admin`] = () => reply({ data: { success: true } });
    click('Make Lin Ode primary');
    expect(screen.getByRole('dialog').textContent).toMatch(/Pia Main loses that protection/);
    click('Make primary');
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(bodyOf(sent('POST', `${API}/primary-admin`)[0])).toEqual({ new_primary_admin_id: 'a' });
    expect(sent('GET', `${API}/admins`)).toHaveLength(2);
  });

  it('says what a removed administrator loses and keeps a refusal visible', async () => {
    answers[`DELETE ${API}/admins/a`] = () => reply({ error: 'Cannot remove the last admin' }, 409);
    render(<AdminsPage />);
    await screen.findByText('Lin Ode');
    click('Remove Lin Ode');
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toMatch(/loses their role in Northfield and will no longer be able to manage people/);
    expect(sent('DELETE', `${API}/admins/a`)).toHaveLength(0);
    click('Remove administrator');
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Cannot remove the last admin');
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('never asks for a primary administrator with the lower role', async () => {
    answers[`POST ${API}/admins`] = () => reply({ success: true, data: { is_primary_admin: false } }, 201);
    render(<AddAdminPage />);
    type('Name', 'Ada');
    type('Email', 'ada@n.test');
    type('Temporary password', 'long-enough');
    fireEvent.click(screen.getByRole('checkbox'));
    type('Role', 'admin');
    expect(screen.queryByRole('checkbox')).toBeNull();
    click('Add administrator');
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/super/organizations/o1/admins'));
    expect(bodyOf(sent('POST', `${API}/admins`)[0])).toEqual({
      email: 'ada@n.test', full_name: 'Ada', password: 'long-enough', role: 'admin', is_primary_admin: false,
    });
  });
});

describe('settings', () => {
  it('shows the stored type and sends only what was edited', async () => {
    answers[`PATCH ${API}`] = () => reply({ data: { ...org, phone: '123' } });
    render(<SettingsPage />);
    expect(((await screen.findByLabelText('Type')) as HTMLSelectElement).value).toBe('college');
    expect(screen.queryByText(/verified/i)).toBeNull();
    type('Phone (optional)', '123');
    click('Save changes');
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Changes saved', 'Northfield'));
    expect(bodyOf(sent('PATCH', API)[0])).toEqual({ phone: '123' });
  });

  it('keeps unsaved text when the organization is deactivated', async () => {
    answers[`PATCH ${API}`] = () => reply({ data: { ...org, is_active: false } });
    render(<SettingsPage />);
    await screen.findByLabelText('Name');
    type('Name', 'Northfield College');
    click('Deactivate organization');
    click('Deactivate');
    await screen.findByRole('button', { name: 'Activate organization' });
    expect(bodyOf(sent('PATCH', API)[0])).toEqual({ is_active: false });
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe('Northfield College');
  });

  it('refuses to delete an organization with certificates', async () => {
    answers[`GET ${API}/stats`] = () => reply({ data: { total_users: 3, total_certificates: 7 } });
    render(<SettingsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete organization' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByText(/has 7 certificates, so it cannot be deleted/);
    expect((within(dialog).getByRole('button', { name: 'Delete organization' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('deletes only after the name is typed', async () => {
    answers[`GET ${API}/stats`] = () => reply({ data: { total_users: 3, total_certificates: 0 } });
    answers[`DELETE ${API}`] = () => reply({ message: 'ok' });
    render(<SettingsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete organization' }));
    const dialog = screen.getByRole('dialog');
    await within(dialog).findByText(/3 people lose their roles here/);
    const confirm = within(dialog).getByRole('button', { name: 'Delete organization' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    type('Type Northfield to confirm', 'Northfield');
    fireEvent.click(confirm);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/admin/super'));
    expect(sent('DELETE', API)).toHaveLength(1);
  });
});

describe('email domains', () => {
  const DOMAINS = '/api/admin/organizations/o1/domains';

  it('adds to the list as it is now and shows why a domain is refused', async () => {
    let stored = ['n.test'];
    answers[`GET ${DOMAINS}`] = () => reply({ allowedDomains: stored });
    render(<SettingsPage />);
    await screen.findByText('n.test');
    stored = ['n.test', 'other.test'];
    answers[`PUT ${DOMAINS}`] = () =>
      reply({ error: 'Invalid domain format', details: { invalidDomains: [{ domain: 'gmail.com', error: 'Public e-mail provider domains cannot be used' }] } }, 400);
    type('New domain', '@Gmail.com');
    click('Add domain');
    expect((await screen.findByRole('alert')).textContent).toMatch(/gmail\.com was not added\. Public e-mail provider/);
    expect(bodyOf(sent('PUT', DOMAINS)[0])).toEqual({ domains: ['n.test', 'other.test', 'gmail.com'] });
  });

  it('warns before the last domain is removed', async () => {
    answers[`GET ${DOMAINS}`] = () => reply({ allowedDomains: ['n.test'] });
    answers[`PUT ${DOMAINS}`] = () => reply({ success: true, allowedDomains: [] });
    render(<SettingsPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove n.test' }));
    expect(screen.getByRole('dialog').textContent).toMatch(/last domain/);
    click('Remove domain');
    await screen.findByText(/No domain is listed/);
    expect(bodyOf(sent('PUT', DOMAINS)[0])).toEqual({ domains: [] });
  });
});
