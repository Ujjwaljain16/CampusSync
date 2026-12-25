// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkHolderName, holderCode, normalizeHolderName } from '@/lib/holderName';

beforeEach(() => vi.stubEnv('HOLDER_NAME_SECRET', 'a'.repeat(32)));
afterEach(() => vi.unstubAllEnvs());

const subject = (name: string, certificateId = 'c1') => ({ certificateId, holderCode: holderCode(certificateId, name) });

describe('holder name check', () => {
  it('ignores case, accents, punctuation, spacing and order', () => {
    expect(normalizeHolderName('  José  O\u2019Neil-Díaz ')).toBe(normalizeHolderName('diaz neil O JOSE'));
    expect(checkHolderName(subject('Asha Verma'), 'VERMA, Asha')).toBe('match');
  });
  it('works for names outside the Latin alphabet and keeps them apart', () => {
    expect(checkHolderName(subject('आशा वर्मा'), 'आशा वर्मा')).toBe('match');
    expect(checkHolderName(subject('आशा वर्मा'), 'आशा वर्मी')).toBe('no_match');
  });
  it('refuses a partial name, another name and an empty one', () => {
    for (const typed of ['Asha', 'Asha Varma', '...']) expect(checkHolderName(subject('Asha Verma'), typed)).toBe('no_match');
  });
  it('gives the same person a different code on every certificate', () => {
    expect(subject('Asha Verma', 'c1').holderCode).not.toBe(subject('Asha Verma', 'c2').holderCode);
  });
  it('is unavailable without a proper secret or a bound name', () => {
    const bound = subject('Asha Verma');
    expect(checkHolderName({ certificateId: 'c1' }, 'Asha Verma')).toBe('unavailable');
    vi.stubEnv('HOLDER_NAME_SECRET', '');
    expect(checkHolderName(bound, 'Asha Verma')).toBe('unavailable');
    vi.stubEnv('HOLDER_NAME_SECRET', 'short');
    expect(holderCode('c1', 'Asha Verma')).toBeUndefined();
  });
});
