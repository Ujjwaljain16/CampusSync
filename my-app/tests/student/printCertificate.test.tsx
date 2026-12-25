import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({ useParams: () => ({ id: 'c1' }) }));

import PrintCertificatePage from '@/app/student/certificate/[id]/page';

const SIGNED = {
  valid: true,
  issuer: 'did:web:campus.example',
  issuedAt: '2026-04-01T00:00:00Z',
  credentialSubject: { title: 'Signed title', institution: 'Example University', dateIssued: '2026-03-14' },
};

function serve({ verify = SIGNED as unknown, check = 'match', credential = { id: 'urn:uuid:1', issued_at: null } as unknown } = {}) {
  const answers: Record<string, unknown> = {
    '/api/certificates/mine': [{ id: 'c1', title: 'Title in the list', credential }],
    '/api/vcs/verify': verify,
    '/api/profile/complete': { full_name: 'Asha Verma' },
    '/api/vcs/check-name': { result: check },
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify({ data: answers[String(url).split('?')[0]] }), { status: 200 })));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('printable certificate', () => {
  it('prints what the public check answers, with a code and an optional name', async () => {
    serve();
    render(<PrintCertificatePage />);
    expect(await screen.findByRole('heading', { name: 'Signed title' })).toBeTruthy();
    expect(screen.queryByText('Title in the list')).toBeNull();
    expect(screen.getByRole('img', { name: /QR code/ })).toBeTruthy();
    expect(screen.getByText('Asha Verma')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Show my name' }));
    expect(screen.queryByText('Asha Verma')).toBeNull();
  });

  it('does not offer a name that the public check would not confirm', async () => {
    serve({ check: 'unavailable' });
    render(<PrintCertificatePage />);
    await screen.findByRole('heading', { name: 'Signed title' });
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText('Asha Verma')).toBeNull();
    expect(screen.queryByText(/Type the holder/)).toBeNull();
  });

  it.each([
    ['revoked', { verify: { valid: false, revoked: true } }, /was revoked/],
    ['missing', { credential: null }, /no valid credential/],
  ])('refuses a %s credential', async (_, answers, message) => {
    serve(answers);
    render(<PrintCertificatePage />);
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(screen.queryByRole('button', { name: /Print/ })).toBeNull();
  });
});
