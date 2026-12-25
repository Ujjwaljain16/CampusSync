import React, { act, Suspense } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/student/privacy' }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@/components/ui/toast', () => ({ toast }));

import PrivacyPage from '@/app/student/privacy/page';
import PortfolioPage from '@/app/public/portfolio/[userId]/page';
import MultiStepSignup from '@/components/features/signup/MultiStepSignup';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const useFetch = (handler: (url: string, init?: RequestInit) => Response) => {
  const mock = vi.fn(async (url: string, init?: RequestInit) => handler(url, init));
  vi.stubGlobal('fetch', mock);
  return mock;
};
const bodyOf = (mock: ReturnType<typeof useFetch>, url: string) =>
  JSON.parse(mock.mock.calls.find((c) => c[0] === url && c[1]?.method === 'POST')![1]!.body as string);

beforeEach(() => window.history.pushState({}, '', '/'));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('privacy page', () => {
  it('gives the student the portfolio link only while the portfolio is public', async () => {
    useFetch((_url, init) =>
      init?.method === 'POST' ? json({ ok: true, data: {} }) : json({ data: { id: 'u1', full_name: 'Asha', public_portfolio_enabled: false } })
    );
    render(<PrivacyPage />);
    const toggle = await screen.findByLabelText('Public portfolio');
    expect(screen.queryByLabelText('Your portfolio link')).toBeNull();
    fireEvent.click(toggle);
    const link = (await screen.findByLabelText('Your portfolio link')) as HTMLInputElement;
    expect(link.value).toBe(`${window.location.origin}/public/portfolio/u1`);
  });

  it('does not show a link when the server could not store the setting', async () => {
    useFetch((_url, init) =>
      init?.method === 'POST' ? json({ ok: true, warnings: [{ message: 'x' }] }) : json({ data: { id: 'u1', full_name: 'Asha' } })
    );
    render(<PrivacyPage />);
    fireEvent.click(await screen.findByLabelText('Public portfolio'));
    await screen.findByText(/were not saved/);
    expect(screen.queryByLabelText('Your portfolio link')).toBeNull();
  });
});

describe('public portfolio', () => {
  it('shows a failed check as not valid and one that could not run as not checked', async () => {
    const cert = (id: string) => ({ id, title: id, institution: 'N', date_issued: '2026-01-15', credential: { id: `urn:${id}`, jws: id } });
    useFetch((url, init) => {
      if (url !== '/api/certificates/verify') return json({ data: { certificates: [cert('good'), cert('bad'), cert('busy')] } });
      const { jws } = JSON.parse(init!.body as string);
      return jws === 'busy' ? json({}, 429) : json({ data: { valid: jws === 'good' } });
    });
    const params = Promise.resolve({ userId: 'u1' });
    await act(async () => {
      render(<Suspense><PortfolioPage params={params} /></Suspense>);
    });
    await waitFor(() => expect(screen.getByText('Could not be checked')).toBeTruthy());
    expect(screen.getByText('Signature valid, not revoked')).toBeTruthy();
    expect(screen.getByText('Not valid')).toBeTruthy();
  });
});

describe('signup', () => {
  const type = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

  it('student: checks the email domain, requires an organization and posts to the student endpoint', async () => {
    const mock = useFetch((url) =>
      url === '/api/auth/check-email'
        ? json({ canSignup: true, matches: [{ id: 'o1', name: 'Northfield' }] })
        : json({ success: true, shouldSignIn: false }, 201)
    );
    const onComplete = vi.fn();
    render(<MultiStepSignup onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /^Student/ }));
    await screen.findByLabelText('University email address');
    type('University email address', 'a@northfield.edu');
    fireEvent.blur(screen.getByLabelText('University email address'));
    await screen.findByText('1 organization uses this email domain.');
    type('Full name', 'Asha Rao');
    type('Password', 'long-enough');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Northfield' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(bodyOf(mock, '/api/auth/signup/student-faculty')).toEqual({
      email: 'a@northfield.edu', password: 'long-enough', full_name: 'Asha Rao', role: 'student', organization_id: 'o1', university: 'Northfield',
    });
    expect(onComplete.mock.calls[0][0]).toMatchObject({ shouldSignIn: false, requiresEmailVerification: true });
  });

  it('recruiter from Google: any email domain, no domain check, signed in afterwards', async () => {
    window.history.pushState({}, '', '/signup?oauth=true&email=r%40gmail.com');
    const mock = useFetch(() => json({ success: true }));
    const onComplete = vi.fn();
    render(<MultiStepSignup onComplete={onComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /^Recruiter/ }));
    expect(((await screen.findByLabelText('Email address')) as HTMLInputElement).value).toBe('r@gmail.com');
    type('Full name', 'Ravi');
    type('Password', 'long-enough');
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    type('Company name (required)', 'Acme');
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(onComplete).toHaveBeenCalled());
    expect(mock.mock.calls.map((c) => c[0])).toEqual(['/api/auth/signup/recruiter']);
    expect(bodyOf(mock, '/api/auth/signup/recruiter')).toMatchObject({ email: 'r@gmail.com', company_name: 'Acme' });
    expect(onComplete.mock.calls[0][0]).toMatchObject({ role: 'recruiter', shouldSignIn: true });
  });
});
