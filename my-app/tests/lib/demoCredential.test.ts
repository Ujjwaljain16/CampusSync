// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { checkDemo, createDemoCredential, DEMO_FIELDS } from '@/lib/demoCredential';
import { sealPaths } from '@/lib/seal';

describe('landing page sample credential', () => {
  it('is valid as signed, invalid after any edit, and valid again when restored', async () => {
    const credential = await createDemoCredential();
    expect(await checkDemo(credential, DEMO_FIELDS)).toBe(true);
    expect(await checkDemo(credential, { ...DEMO_FIELDS, title: 'Cloud Computin' })).toBe(false);
    expect(await checkDemo(credential, { ...DEMO_FIELDS, institution: 'Universität Łódź' })).toBe(false);
    expect(await checkDemo(credential, DEMO_FIELDS)).toBe(true);
  });
});

describe('sealPaths', () => {
  it('is stable for one credential and different for another', () => {
    expect(sealPaths('signature-a')).toEqual(sealPaths('signature-a'));
    expect(sealPaths('signature-a')).not.toEqual(sealPaths('signature-b'));
  });
});
