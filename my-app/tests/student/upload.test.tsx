import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/student/upload' }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ toast }));

import StudentUploadPage from '@/app/student/upload/page';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const ocr = { title: 'BSc', institution: 'Northfield', recipient: 'Asha Rao', date_issued: null, description: 'd', raw_text: 'raw', confidence: null };

let fetchMock: ReturnType<typeof vi.fn>;
let created: Response;
const calls = (url: string) => fetchMock.mock.calls.filter((c) => c[0] === url);

function choose(type = 'image/png', name = 'a.png') {
  fireEvent.change(screen.getByLabelText('Certificate file'), { target: { files: [new File(['x'], name, { type })] } });
}
async function read() {
  choose();
  fireEvent.click(screen.getByRole('button', { name: 'Send to Gemini and read' }));
  await screen.findByLabelText('Certificate title');
}

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:local', revokeObjectURL: () => undefined }));
  created = json({ data: { status: 'created' } }, 201);
  fetchMock = vi.fn(async (url: string) => (url === '/api/certificates/ocr-gemini' ? json({ data: { ocr, publicUrl: 'https://files/x' } }) : created));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('student upload', () => {
  it('says where the file goes before it is sent', () => {
    render(<StudentUploadPage />);
    expect(screen.getByText(/Google Gemini can read .* type them yourself, and your file is not sent to Google/)).toBeTruthy();
    choose();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses an image type the server cannot read', () => {
    render(<StudentUploadPage />);
    choose('image/gif', 'a.gif');
    expect(screen.getByRole('alert').textContent).toMatch(/cannot be read/);
    expect((screen.getByRole('button', { name: 'Send to Gemini and read' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the original beside the fields, asks for the missing date, then submits once', async () => {
    render(<StudentUploadPage />);
    await read();
    expect(screen.getByAltText('Original: a.png').getAttribute('src')).toBe('blob:local');
    expect(screen.getByText('Not given')).toBeTruthy();

    const submit = screen.getByRole('button', { name: 'Submit for review' });
    fireEvent.click(submit);
    expect(screen.getByRole('alert').textContent).toMatch(/the date on the certificate/);
    expect(calls('/api/certificates/create')).toHaveLength(0);

    fireEvent.change(screen.getByLabelText('Date on certificate'), { target: { value: '2026-01-15' } });
    fireEvent.click(submit);
    fireEvent.click(submit);
    await screen.findByRole('heading', { name: 'Submitted for review' });
    expect(calls('/api/certificates/create')).toHaveLength(1);
    expect(JSON.parse(calls('/api/certificates/create')[0][1].body)).toEqual({
      publicUrl: 'https://files/x',
      ocr: { title: 'BSc', institution: 'Northfield', recipient: 'Asha Rao', date_issued: '2026-01-15', description: 'd', raw_text: 'raw' },
    });
  });

  it('keeps the corrected fields when submitting fails', async () => {
    created = json({ error: 'Invalid file URL' }, 400);
    render(<StudentUploadPage />);
    await read();
    fireEvent.change(screen.getByLabelText('Certificate title'), { target: { value: 'BSc Physics' } });
    fireEvent.change(screen.getByLabelText('Date on certificate'), { target: { value: '2026-01-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Invalid file URL'));
    expect((screen.getByLabelText('Certificate title') as HTMLInputElement).value).toBe('BSc Physics');
  });
});
