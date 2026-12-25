import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const org = { id: 'org-1', name: 'Northfield' };
const context = { currentOrganization: org, organizations: [org], switchOrganization: async () => undefined, isLoading: false };
vi.mock('@/contexts/OrganizationContext', () => ({ useOrganization: () => context }));
const router = { push: () => undefined, back: () => undefined };
vi.mock('next/navigation', () => ({
  usePathname: () => '/recruiter/dashboard',
  useRouter: () => router,
  useParams: () => ({ studentId: 's1' }),
}));

import RecruiterDashboard from '@/app/recruiter/dashboard/page';
import OrganizationsPage from '@/app/recruiter/organizations/page';
import StudentDetailPage from '@/app/recruiter/student/[studentId]/page';

const student = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  id,
  name,
  university: 'Northfield',
  graduation_year: 2027,
  major: 'Physics',
  location: null,
  contact_shared: false,
  skills: [],
  certifications: [{ id: `cert-${id}`, title: 'Python basics', institution: 'Coursera', date_issued: '2026-01-05' }],
  verified_count: 1,
  ...extra,
});

let routes: Record<string, (init: RequestInit | undefined, url: string) => { status?: number; json: unknown }>;
let calls: Array<{ method: string; url: string; body: unknown; org: string | null }>;
const callsTo = (method: string, path: string) => calls.filter((c) => c.method === method && c.url.startsWith(path));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  localStorage.clear();
  window.history.replaceState(null, '', '/recruiter/dashboard');
  calls = [];
  routes = {
    'GET /api/recruiter/search-students': (_i, url) => {
      const offset = Number(new URL(url, 'http://x').searchParams.get('offset') ?? 0);
      return { json: { data: {
        students: offset === 0 ? [student('s1', 'Asha Rao'), student('s2', 'Ben Ito')] : [student('s3', 'Cara Lee')],
        pagination: { total: 21, total_exact: offset > 0, limit: 20, offset, has_more: offset === 0 },
      } } };
    },
    'GET /api/recruiter/favorites': () => ({ json: { data: { favorites: ['s2'] } } }),
    'GET /api/recruiter/pipeline': () => ({ json: { data: { pipeline: { s1: 'contacted' } } } }),
  };
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : null, org: new Headers(init?.headers).get('X-Organization-ID') });
    const route = routes[`${method} ${url.split('?')[0]}`];
    const { status = 200, json } = route ? route(init, url) : { status: 200, json: { data: {} } };
    return new Response(JSON.stringify(json), { status });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const stageOf = (name: string) => screen.getByLabelText(`Stage of ${name}`) as HTMLSelectElement;
const savedLoaded = () => waitFor(() => expect(stageOf('Asha Rao').value).toBe('contacted'));

describe('candidate search', () => {
  it('sends the filters to the server for the selected organization, and pages through results', async () => {
    render(<RecruiterDashboard />);
    await screen.findByRole('link', { name: 'Asha Rao' });
    expect(callsTo('GET', '/api/recruiter/search-students')[0].org).toBe('org-1');

    fireEvent.change(screen.getByLabelText('Name, major or university'), { target: { value: 'rao' } });
    fireEvent.change(screen.getByLabelText('Graduation year'), { target: { value: '2027' } });
    fireEvent.click(screen.getByLabelText('Only with verified certificates'));
    await waitFor(() => expect(callsTo('GET', '/api/recruiter/search-students')).toHaveLength(2));
    const query = new URL(callsTo('GET', '/api/recruiter/search-students')[1].url, 'http://x').searchParams;
    expect(Object.fromEntries(query)).toEqual({ q: 'rao', graduation_year: '2027', has_certificates: 'true', limit: '20' });

    await waitFor(() => expect((screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await screen.findByRole('link', { name: 'Cara Lee' });
    expect(window.location.search).toContain('offset=20');
    expect(screen.getByText('Candidates 21 to 21 of 21')).toBeTruthy();
  });

  it('restores filters from the address when coming back', async () => {
    window.history.replaceState(null, '', '/recruiter/dashboard?q=ito&offset=20');
    render(<RecruiterDashboard />);
    await screen.findByRole('link', { name: 'Cara Lee' });
    expect((screen.getByLabelText('Name, major or university') as HTMLInputElement).value).toBe('ito');
    expect(callsTo('GET', '/api/recruiter/search-students')).toHaveLength(1);
  });

  it('puts a stage back when the server refuses it, and deletes it for "No stage"', async () => {
    render(<RecruiterDashboard />);
    await screen.findByRole('link', { name: 'Asha Rao' });
    await savedLoaded();
    routes['POST /api/recruiter/pipeline'] = () => ({ status: 500, json: { error: 'Failed to update pipeline' } });
    fireEvent.change(stageOf('Asha Rao'), { target: { value: 'offered' } });
    expect(stageOf('Asha Rao').value).toBe('offered');
    await savedLoaded();

    fireEvent.change(stageOf('Asha Rao'), { target: { value: '' } });
    await waitFor(() => expect(callsTo('DELETE', '/api/recruiter/pipeline?studentId=s1')).toHaveLength(1));
    expect(stageOf('Asha Rao').value).toBe('');
  });

  it('saves a bulk shortlist on the server', async () => {
    render(<RecruiterDashboard />);
    await screen.findByRole('link', { name: 'Asha Rao' });
    await savedLoaded();
    fireEvent.click(screen.getByLabelText('Select all on this page'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to shortlist' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Shortlist Asha Rao' }).getAttribute('aria-pressed')).toBe('true'));
    expect(callsTo('POST', '/api/recruiter/favorites').map((c) => c.body)).toEqual([{ studentId: 's1' }]);
  });

  it('opens the contact log from the row and offers no email when contact is not shared', async () => {
    routes['GET /api/recruiter/contacts'] = () => ({
      json: { data: { contacts: [{ id: 'k1', contacted_at: '2026-02-01T10:00:00Z', method: 'phone', notes: 'Called', response_received: false, response_at: null }] } },
    });
    render(<RecruiterDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Contact Asha Rao' }));
    const dialog = within(screen.getByRole('dialog'));
    expect(await dialog.findByText('Called')).toBeTruthy();
    expect(dialog.queryByRole('button', { name: 'Write an email' })).toBeNull();
    fireEvent.click(dialog.getByRole('button', { name: 'Mark as answered' }));
    await waitFor(() => expect(callsTo('PATCH', '/api/recruiter/contacts')[0].body).toEqual({ contactId: 'k1', responseReceived: true }));
  });
});

describe('candidate page', () => {
  it('says so when the student has not shared contact details', async () => {
    routes['GET /api/recruiter/student/s1'] = () => ({ json: { data: student('s1', 'Asha Rao') } });
    render(<StudentDetailPage />);
    expect(await screen.findByText(/has not shared contact details/)).toBeTruthy();
    expect(screen.getByText('Python basics')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /email|Export/ })).toBeNull();
  });

  it('shows contact details that the student shares', async () => {
    routes['GET /api/recruiter/student/s1'] = () => ({ json: { data: student('s1', 'Asha Rao', { contact_shared: true, email: 'asha@example.edu', gpa: 8.4, github: 'javascript:alert(1)' }) } });
    render(<StudentDetailPage />);
    expect(await screen.findByText('asha@example.edu')).toBeTruthy();
    expect(screen.getByText('8.4')).toBeTruthy();
    expect(screen.queryByText('GitHub')).toBeNull();
    expect(screen.getByRole('button', { name: 'Write an email' })).toBeTruthy();
  });
});

describe('organizations', () => {
  const orgs = ['None', 'Waiting', 'Approved', 'Denied'].map((name, i) => ({ id: `o${i}`, name: `${name} College`, type: 'college', email: null, student_count: i }));

  it('shows the access state of each and lets a denied recruiter ask again', async () => {
    routes['GET /api/recruiter/organizations'] = () => ({ json: { data: orgs } });
    routes['GET /api/recruiter/access-requests'] = () => ({
      json: { data: [['o1', 'pending'], ['o2', 'approved'], ['o3', 'denied']].map(([organization_id, status]) => ({ organization_id, status, requested_at: '2026-02-01T00:00:00Z' })) },
    });
    routes['POST /api/recruiter/access-requests'] = (init) => ({
      json: { data: { ...JSON.parse(String(init!.body)), status: 'pending', requested_at: '2026-02-02T00:00:00Z' } },
    });
    render(<OrganizationsPage />);
    const row = async (name: string) => within((await screen.findByText(name)).closest('tr')!);
    expect((await row('None College')).getByRole('button', { name: 'Request access to None College' })).toBeTruthy();
    expect((await row('Waiting College')).getByText('Waiting for approval')).toBeTruthy();
    expect((await row('Waiting College')).queryByRole('button')).toBeNull();
    expect((await row('Approved College')).getByRole('link').getAttribute('href')).toBe('/recruiter/dashboard?org=o2');
    fireEvent.click((await row('Denied College')).getByRole('button', { name: 'Request access again to Denied College' }));
    await waitFor(async () => expect((await row('Denied College')).getByText('Waiting for approval')).toBeTruthy());
  });

  it('offers no request button when the access state could not be loaded', async () => {
    routes['GET /api/recruiter/organizations'] = () => ({ json: { data: orgs } });
    routes['GET /api/recruiter/access-requests'] = () => ({ status: 500, json: { error: 'Failed to fetch access requests' } });
    render(<OrganizationsPage />);
    expect((await screen.findByRole('alert')).textContent).toContain('Your access requests could not be loaded');
    expect(screen.queryByRole('button', { name: /Request/ })).toBeNull();
  });
});
