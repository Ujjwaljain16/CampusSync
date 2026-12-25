import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { certificateName, compareNames, readRecipient, signRecipient } from '@/lib/recipientName';
import { linkedInUrl } from '@/components/features/student/linkedIn';
import type { StudentCertificate } from '@/components/features/student/types';

const PATH = 'user-1/file.png';

describe('compareNames', () => {
  it.each([
    ['Asha Verma', 'VERMA, Asha', 'same'],
    ['José Álvarez', 'Jose Alvarez', 'same'],
    ['आशा वर्मा', 'आशा वर्मा', 'same'],
    ['Asha Verma', 'Ms. Asha Rani Verma', 'similar'],
    ['Asha Verma', 'A. Verma', 'similar'],
    ['Asha', 'Asha Verma', 'similar'],
    ['Asha Verma', 'Asha Nair', 'different'],
    ['Asha Verma', 'Kabir Nair', 'different'],
    ['A V', 'Asha Verma', 'different'],
    ['Asha Asha', 'Asha Verma', 'different'],
    ['Asha Verma', '', 'different'],
  ])('%s / %s is %s', (a, b, expected) => {
    expect(compareNames(a, b)).toBe(expected);
    expect(compareNames(b, a)).toBe(expected);
  });
});

describe('the reading of a name', () => {
  beforeEach(() => vi.stubEnv('HOLDER_NAME_SECRET', 's'.repeat(32)));
  afterEach(() => vi.unstubAllEnvs());

  it('is accepted only unchanged and for its own file', () => {
    const reading = signRecipient(PATH, 'Kabir Nair');
    expect(readRecipient(PATH, reading)).toBe('Kabir Nair');
    expect(readRecipient(PATH, { ...reading, name: 'Asha Verma' })).toBeNull();
    expect(readRecipient('user-1/other.png', reading)).toBeNull();
    for (const junk of [undefined, null, 'x', {}, { name: 'Asha Verma' }, { name: 1, proof: 2 }]) expect(readRecipient(PATH, junk)).toBeNull();
  });

  it('is not signed when no name was found', () => {
    expect(signRecipient(PATH, '')).toBeNull();
    expect(signRecipient(PATH, ' - ')).toBeNull();
  });

  it('is reported to the reviewer, and an edited one counts as not read', () => {
    const reading = signRecipient(PATH, 'Kabir Nair');
    expect(certificateName(PATH, reading, 'Asha Verma')).toEqual({ name: 'Kabir Nair', comparison: 'different' });
    expect(certificateName(PATH, { ...reading, name: 'Asha Verma' }, 'Asha Verma')).toEqual({ name: null, comparison: null });
    expect(certificateName(PATH, reading, null)).toEqual({ name: 'Kabir Nair', comparison: null });
  });

  it('is off without a long enough secret', () => {
    vi.stubEnv('HOLDER_NAME_SECRET', 'short');
    expect(signRecipient(PATH, 'Kabir Nair')).toBeNull();
    expect(certificateName(PATH, undefined, 'Asha Verma')).toBeNull();
  });
});

describe('linkedInUrl', () => {
  const certificate = { title: 'C++ & Algorithms', institution: 'Example University', date_issued: '2026-03-14' } as StudentCertificate;

  it('fills in the certification form', () => {
    vi.stubGlobal('window', { location: { origin: 'https://campus.example' } });
    const url = new URL(linkedInUrl(certificate, 'urn:uuid:1'));
    vi.unstubAllGlobals();
    expect(url.origin + url.pathname).toBe('https://www.linkedin.com/profile/add');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      startTask: 'CERTIFICATION_NAME',
      name: 'C++ & Algorithms',
      organizationName: 'Example University',
      issueYear: '2026',
      issueMonth: '3',
      certId: 'urn:uuid:1',
      certUrl: 'https://campus.example/verify?id=urn%3Auuid%3A1',
    });
  });
});
