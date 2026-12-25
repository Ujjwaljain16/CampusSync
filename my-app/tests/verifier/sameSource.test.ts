// @vitest-environment node
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8').replace(/\r\n/g, '\n');

it('the app and the standalone verifier ship the same code', () => {
  expect(read('src/lib/offlineVerify/verify.mjs')).toBe(read('../verifier/src/verify.mjs'));
});
