import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/faculty/dashboard', useRouter: () => ({ push: () => undefined }) }));

import FacultyDashboardPage from '@/app/faculty/dashboard/page';
import FacultyHistoryPage from '@/app/faculty/history/page';

const cert = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id,
  title,
  institution: 'Northfield',
  date_issued: '2026-01-05',
  description: '',
  student_id: 'student-1',
  student_name: 'Asha Rao',
  student_email: 'asha@example.edu',
  name_check: true,
  created_at: '2026-02-01T10:00:00Z',
  confidence_score: 0.95,
  ...extra,
});

type Handler = (body: Record<string, unknown> | null, url: string) => { status?: number; json: unknown };
let queue: ReturnType<typeof cert>[];
let handlers: Record<string, Handler>;
let calls: Array<{ url: string; body: Record<string, unknown> | null }>;

const callsTo = (path: string) => calls.filter((c) => c.url.startsWith(path));
const current = () => within(screen.getByRole('region', { name: 'Open certificate' })).getByRole('heading', { level: 2 }).textContent;
const press = (key: string, target: Element | Window = window) => fireEvent.keyDown(target, { key });

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  queue = [cert('c1', 'Algebra'), cert('c2', 'Biology', { confidence_score: null }), cert('c3', 'Chemistry', { confidence_score: 0.6 })];
  calls = [];
  handlers = {
    '/api/certificates/pending': () => ({ json: { data: queue } }),
    '/api/certificates/unissued': () => ({ json: { data: { items: [], total: 0 } } }),
    '/api/certificates/approve': (body) => ({
      json: { data: body?.status === 'verified' ? { issuance: { ok: true, reused: false, credentialId: 'vc1' } } : {} },
    }),
    '/api/certificates/issue': () => ({ status: 201, json: { data: { id: 'vc1' } } }),
  };
  vi.stubGlobal('fetch', vi.fn(async (input: string, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    calls.push({ url, body });
    if (/\/file$/.test(url)) {
      return new Response(JSON.stringify({ data: { url: 'https://files.example/u/scan.png?token=t' } }), { status: 200 });
    }
    const key = Object.keys(handlers).find((k) => url.split('?')[0] === k);
    const { status = 200, json } = key ? handlers[key](body, url) : { status: 404, json: { error: `no handler for ${url}` } };
    return new Response(JSON.stringify(json), { status });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('review desk', () => {
  it('shows the original beside the fields, and a missing confidence as not given', async () => {
    render(<FacultyDashboardPage />);
    await screen.findByRole('region', { name: 'Open certificate' });
    expect(current()).toBe('Algebra');
    expect(await screen.findByRole('img', { name: 'Original document: Algebra' })).toHaveProperty('src', 'https://files.example/u/scan.png?token=t');
    press('j');
    expect(current()).toBe('Biology');
    expect(within(screen.getByRole('region', { name: 'Open certificate' })).getByText('Not given')).toBeTruthy();
    expect(callsTo('/api/certificates/metadata')).toHaveLength(0);
  });

  it('warns when the file names someone else, in the queue and beside the document', async () => {
    queue = [
      cert('c1', 'Algebra', { certificate_name: { name: 'Kabir Nair', comparison: 'different' } }),
      cert('c2', 'Biology', { certificate_name: { name: 'Asha Rao', comparison: 'same' } }),
      cert('c3', 'Chemistry', { certificate_name: { name: null, comparison: null } }),
    ];
    render(<FacultyDashboardPage />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/Gemini read Kabir Nair\. The account belongs to Asha Rao/);
    expect(screen.getAllByText('Name does not match')).toHaveLength(1);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve selected' }));
    const bulk = within(await screen.findByRole('dialog', { name: 'Approve 3 certificates' }));
    expect(bulk.getByRole('alert').textContent).toMatch(/One of them seems to name someone other/);
    expect(bulk.getByText('Names Kabir Nair, uploaded by Asha Rao')).toBeTruthy();
    fireEvent.click(bulk.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: /Biology/ }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/the same name/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Chemistry/ }));
    expect(screen.getByText(/No name was read from this file/)).toBeTruthy();
  });

  it('shows who uploaded the certificate, and warns when the account has no name', async () => {
    queue = [cert('c1', 'Algebra'), cert('c2', 'Biology', { student_name: null, name_check: false })];
    render(<FacultyDashboardPage />);
    const uploader = () => within(screen.getByRole('region', { name: 'Uploaded by' }));
    await screen.findByRole('region', { name: 'Uploaded by' });
    expect(uploader().getByText('Asha Rao')).toBeTruthy();
    expect(uploader().getByText('asha@example.edu')).toBeTruthy();
    expect(uploader().getByText('Check that this is the name on the certificate.')).toBeTruthy();
    const list = within(screen.getByRole('list', { name: 'Certificates waiting for review' }));
    expect(list.getByText('Asha Rao')).toBeTruthy();
    expect(screen.getByText(/Approving binds the name Asha Rao/)).toBeTruthy();

    await waitFor(() => {
      press('j');
      expect(uploader().getByText(/cannot be matched to a person/)).toBeTruthy();
    });
    expect(list.getByText('No name on the account')).toBeTruthy();
    expect(screen.queryByText(/Approving binds the name/)).toBeNull();
  });

  it('approves with A, issues the credential and moves to the next certificate', async () => {
    render(<FacultyDashboardPage />);
    await screen.findByRole('region', { name: 'Open certificate' });
    await waitFor(() => {
      if (current() === 'Algebra') press('ArrowDown');
      expect(current()).toBe('Biology');
    });
    press('a');
    press('a'); // ignored: a request is running
    await waitFor(() => expect(current()).toBe('Chemistry'));
    expect(callsTo('/api/certificates/approve').map((c) => c.body)).toEqual([{ certificateId: 'c2', status: 'verified', issue: true }]);
    expect(screen.queryByText('Biology')).toBeNull();
  });

  it('asks for a reason before rejecting, sends it, and ignores shortcuts while the dialog is open', async () => {
    render(<FacultyDashboardPage />);
    await screen.findByRole('region', { name: 'Open certificate' });
    press('r');
    const reason = screen.getByLabelText('Reason');
    press('j');
    press('a', reason);
    expect(current()).toBe('Algebra');
    const reject = within(screen.getByRole('dialog')).getByRole('button', { name: 'Reject' });
    fireEvent.click(reject);
    expect(screen.getByText('Write a reason first.')).toBeTruthy();
    expect(callsTo('/api/certificates/approve')).toHaveLength(0);

    fireEvent.change(reason, { target: { value: ' The scan is cut off ' } });
    fireEvent.click(reject);
    await waitFor(() => expect(current()).toBe('Biology'));
    expect(callsTo('/api/certificates/approve')[0].body).toEqual({ certificateId: 'c1', status: 'rejected', rejectReason: 'The scan is cut off' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers to issue the credential again when only the issuing failed', async () => {
    handlers['/api/certificates/approve'] = () => ({ json: { data: { issuance: { ok: false, error: 'Failed to sign credential' } } } });
    render(<FacultyDashboardPage />);
    await screen.findByRole('region', { name: 'Open certificate' });
    fireEvent.click(screen.getByRole('button', { name: 'Approve and issue credential' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Issue credential for Algebra' }));
    await waitFor(() => expect(screen.queryByText(/approved without a credential/)).toBeNull());
    expect(callsTo('/api/certificates/issue')[0].body).toEqual({ certificateId: 'c1' });
    expect(callsTo('/api/certificates/approve')).toHaveLength(1);
  });

  it('lists approved certificates without a credential from an earlier visit, and drops each one once issued', async () => {
    let stored = [{ id: 'u1', title: 'Drawing', student_name: 'Asha Rao' }, { id: 'u2', title: 'Ethics', student_name: null }];
    handlers['/api/certificates/unissued'] = () => ({ json: { data: { items: stored, total: 150 + stored.length } } });
    handlers['/api/certificates/issue'] = (body) => {
      if (body?.certificateId === 'u2') return { status: 500, json: { error: 'Failed to sign credential' } };
      stored = stored.filter((c) => c.id !== body?.certificateId);
      return { status: 201, json: { data: { id: 'vc1' } } };
    };
    queue = [];
    render(<FacultyDashboardPage />);
    const note = within(await screen.findByRole('region', { name: '152 certificates approved without a credential' }));
    expect(note.getByText(/no credential was issued/)).toBeTruthy();
    expect(note.getByText(/shows 2 of 152/)).toBeTruthy();
    expect(note.getByText(/Asha Rao/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Issue credential for Drawing' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Issue credential for Drawing' })).toBeNull());
    expect(await screen.findByText('151 certificates approved without a credential')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Issue credential for Ethics' }));
    expect(await screen.findByText(/Failed to sign credential/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Issue credential for Ethics' })).toHaveLength(1);
  });

  it('lists a failed approval once when the server reports it as well', async () => {
    handlers['/api/certificates/approve'] = () => {
      handlers['/api/certificates/unissued'] = () => ({ json: { data: { items: [{ id: 'c1', title: 'Algebra', student_name: 'Asha Rao' }], total: 1 } } });
      return { json: { data: { issuance: { ok: false, error: 'Failed to sign credential' } } } };
    };
    render(<FacultyDashboardPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve and issue credential' }));
    await waitFor(() => expect(callsTo('/api/certificates/unissued')).toHaveLength(2));
    expect(await screen.findByText('1 certificate approved without a credential')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Issue credential for Algebra' })).toHaveLength(1);
    expect(screen.getByText(/Failed to sign credential/)).toBeTruthy();
  });

  it('says so when the list of certificates without a credential cannot be loaded', async () => {
    handlers['/api/certificates/unissued'] = () => ({ status: 500, json: { error: 'Database error.' } });
    render(<FacultyDashboardPage />);
    expect(await screen.findByText(/still need a credential could not be loaded. Database error./)).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Open certificate' })).toBeTruthy();
  });

  it('keeps bulk failures in the queue and lists certificates without a credential', async () => {
    handlers['/api/certificates/batch-approve'] = () => {
      queue = queue.filter((c) => c.id === 'c3');
      return {
        status: 207,
        json: { data: { status: 'verified', total: 3, succeeded: 2, failed: 1, issuanceFailed: 1, results: [
          { id: 'c1', ok: true, issuance: { ok: true, reused: false, credentialId: 'vc1' } },
          { id: 'c2', ok: true, issuance: { ok: false, error: 'Failed to sign credential' } },
          { id: 'c3', ok: false, error: 'You cannot review your own certificate' },
        ] } },
      };
    };
    render(<FacultyDashboardPage />);
    fireEvent.click(await screen.findByLabelText('Select all'));
    fireEvent.click(screen.getByRole('button', { name: 'Approve selected' }));
    fireEvent.click(screen.getByRole('button', { name: 'Approve and issue credentials' }));

    expect(await screen.findByText('1 certificate approved without a credential')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Issue credential for Biology' })).toBeTruthy();
    expect(screen.getByText(/You cannot review your own certificate/)).toBeTruthy();
    expect(callsTo('/api/certificates/batch-approve')[0].body).toEqual({ certificateIds: ['c1', 'c2', 'c3'], status: 'verified' });
    await waitFor(() => expect(current()).toBe('Chemistry'));
  });

  it('sends one reason for a bulk rejection', async () => {
    handlers['/api/certificates/batch-approve'] = (body) => ({
      json: { data: { status: 'rejected', total: 1, succeeded: 1, failed: 0, issuanceFailed: 0, results: (body!.certificateIds as string[]).map((id) => ({ id, ok: true })) } },
    });
    render(<FacultyDashboardPage />);
    fireEvent.click(await screen.findByLabelText('Select Biology'));
    fireEvent.click(screen.getByRole('button', { name: 'Reject selected' }));
    fireEvent.change(screen.getByLabelText('Reason for all of them'), { target: { value: 'Unreadable' } });
    fireEvent.click(screen.getByRole('button', { name: 'Reject 1 certificate' }));
    await waitFor(() => expect(screen.queryByText('Biology')).toBeNull());
    expect(callsTo('/api/certificates/batch-approve')[0].body).toEqual({ certificateIds: ['c2'], status: 'rejected', reason: 'Unreadable' });
  });
});

describe('review history', () => {
  const row = (id: string, verification_status: string) => ({
    id,
    action: 'manual_approve',
    certificateId: id,
    certificate: { id, title: `Title ${id}`, institution: 'Northfield', verification_status },
    details: {},
    createdAt: '2026-02-01T10:00:00Z',
    canRevert: true,
  });

  it('reverts only certificates that are still verified, after saying that the credential is revoked', async () => {
    handlers['/api/certificates/approval-history'] = () => ({
      json: { data: { approvals: [row('v1', 'verified'), row('x1', 'rejected')], pagination: { page: 1, limit: 20, total: 2, totalPages: 1 } } },
    });
    handlers['/api/certificates/revert-approval'] = () => ({ json: { data: {} } });
    render(<FacultyHistoryPage />);
    const buttons = await screen.findAllByRole('button', { name: /^Revert approval/ });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]);
    expect(screen.getByText(/This revokes the credential issued for it/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Wrong person' } });
    fireEvent.click(screen.getByRole('button', { name: 'Revert and revoke credential' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(callsTo('/api/certificates/revert-approval')[0].body).toEqual({ certificateId: 'v1', reason: 'Wrong person' });
  });
});
