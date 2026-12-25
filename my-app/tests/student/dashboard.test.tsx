import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/student/dashboard' }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ toast }));

import StudentDashboard from '@/app/student/dashboard/page';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ID = 'urn:uuid:1/2';

const base = { institution: 'Northfield University', date_issued: '2026-01-15', file_url: 'x', credential: null, rejection_reason: null };
const verified = { ...base, id: 'c1', title: 'Verified one', verification_status: 'verified', created_at: '2026-02-04T00:00:00Z', credential: { id: ID, issued_at: '2026-02-05T00:00:00Z' } };
const older = { ...base, id: 'c2', title: 'Older approval', verification_status: 'verified', created_at: '2026-02-03T00:00:00Z' };
const rejected = { ...base, id: 'c3', title: 'Blurry', verification_status: 'rejected', created_at: '2026-02-02T00:00:00Z', rejection_reason: 'The scan is unreadable' };
const rejectedSilently = { ...base, id: 'c4', title: 'No reason', verification_status: 'rejected', created_at: '2026-02-01T00:00:00Z' };

let certificates: unknown[];
let fetchMock: ReturnType<typeof vi.fn>;
let overrides: Record<string, () => Response>;
const calls = (url: string) => fetchMock.mock.calls.filter((c) => c[0] === url);
const row = (title: string) => within(screen.getByText(title).closest('tr')!);

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  certificates = [rejectedSilently, rejected, older, verified];
  overrides = {};
  fetchMock = vi.fn(async (url: string) => {
    if (overrides[url]) return overrides[url]();
    if (url === '/api/certificates/mine') return json({ data: certificates });
    if (url === '/api/profile/complete') return json({ data: { id: 'u1', full_name: 'Asha Rao', gpa: 8.5 } });
    if (url === '/api/certificates/issue') return json({ data: { id: ID, proof: { jws: 'a.b.c' }, reused: true } });
    if (url === '/api/certificates/delete') return json({ data: { success: true } });
    throw new Error(`unexpected fetch ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('student dashboard', () => {
  it('copies a verification link that carries the encoded credential id', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(window.navigator), { clipboard: { writeText } }));
    render(<StudentDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'View credential' }));
    const link = `${window.location.origin}/verify?id=${encodeURIComponent(ID)}`;
    expect(screen.getByRole('link', { name: 'Open verification page' }).getAttribute('href')).toBe(link);
    fireEvent.click(screen.getByRole('button', { name: 'Copy verification link' }));
    await screen.findByText('Link copied.');
    expect(writeText).toHaveBeenCalledWith(link);
  });

  it('downloads the signed credential as a JSON file', async () => {
    let saved: Blob | undefined;
    let name = '';
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => ((saved = b), 'blob:x'), revokeObjectURL: () => undefined }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    render(<StudentDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'View credential' }));
    fireEvent.click(screen.getByRole('button', { name: 'Download credential file' }));
    await screen.findByText('Credential downloaded.');
    expect(JSON.parse(calls('/api/certificates/issue')[0][1].body)).toEqual({ certificateId: 'c1' });
    expect(name).toBe('credential-verified-one.json');
    const text = await new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsText(saved!);
    });
    expect(JSON.parse(text as string)).toEqual({ id: ID, proof: { jws: 'a.b.c' } });
  });

  it('issues a missing credential and reloads the list', async () => {
    render(<StudentDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Issue credential' }));
    await waitFor(() => expect(calls('/api/certificates/mine')).toHaveLength(2));
    expect(JSON.parse(calls('/api/certificates/issue')[0][1].body)).toEqual({ certificateId: 'c2' });
  });

  it('keeps the list and says so when issuing fails', async () => {
    overrides['/api/certificates/issue'] = () => json({ error: 'Failed to sign credential' }, 500);
    render(<StudentDashboard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Issue credential' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/was not issued. Failed to sign credential/);
    expect(screen.getByText('Blurry')).toBeTruthy();
  });

  it('shows why a certificate was rejected, or that no reason was given', async () => {
    render(<StudentDashboard />);
    await screen.findByText('Blurry');
    expect(row('Blurry').getByText(/The scan is unreadable/)).toBeTruthy();
    expect(row('No reason').getByText('The reviewer gave no reason.')).toBeTruthy();
    expect(row('Blurry').getByRole('link', { name: /Upload a corrected/ }).getAttribute('href')).toBe('/student/upload');
  });

  it('deletes after confirmation, and offers no delete where the server refuses it', async () => {
    render(<StudentDashboard />);
    await screen.findByText('Blurry');
    expect(row('Verified one').queryByRole('button', { name: /^Delete/ })).toBeNull();
    fireEvent.click(row('Blurry').getByRole('button', { name: 'Delete Blurry' }));
    expect(calls('/api/certificates/delete')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Delete certificate' }));
    await waitFor(() => expect(screen.queryByText('Blurry')).toBeNull());
    expect(JSON.parse(calls('/api/certificates/delete')[0][1].body)).toEqual({ certificateId: 'c3' });
  });

  it('does not link to the share page, which production has switched off', async () => {
    render(<StudentDashboard />);
    await screen.findByText('Blurry');
    expect(document.querySelector('a[href^="/student/share"]')).toBeNull();
  });
});
