// @vitest-environment node
import { harness, req } from '../helpers/supabaseHarness';
import { uuid } from '../helpers/fakeSupabase';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as recruiterPOST } from '@/app/api/auth/signup/recruiter/route';
import { POST as studentPOST } from '@/app/api/auth/signup/student-faculty/route';

const ORG = uuid(1);
const USER = uuid(20);
const recruiterBody = { email: 'r@x.test', password: 'longenough1', full_name: 'Rec', company_name: 'Acme' };
const studentBody = { email: 'kid@a.edu', password: 'longenough1', full_name: 'Kid', role: 'student', organization_id: ORG };
const recruiter = (body: object = recruiterBody) => recruiterPOST(req('/api/auth/signup/recruiter', { method: 'POST', body }));
const student = (body: object = studentBody) => studentPOST(req('/api/auth/signup/student-faculty', { method: 'POST', body }));

beforeEach(() => {
  harness.reset();
  harness.db.authUsers.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  harness.db.seed('organizations', [{ id: ORG, name: 'A', is_active: true, settings: { allowed_email_domains: ['a.edu'] } }]);
});

describe('recruiter signup', () => {
  it('sets up the role and profile of a signed-in account that has no role', async () => {
    harness.db.authUsers.push({ id: USER, email: 'r@x.test' });
    harness.signIn(USER);
    expect((await recruiter()).status).toBe(200);
    expect(harness.db.rows('user_roles')).toMatchObject([{ user_id: USER, role: 'recruiter', organization_id: null, approval_status: 'pending' }]);
    expect(harness.db.rows('profiles')).toMatchObject([{ id: USER, company_name: 'Acme' }]);
  });

  it.each(['profiles.upsert', 'user_roles.insert'])('removes the new account when %s fails', async (op) => {
    harness.db.failures[op] = { code: 'XX000', message: 'down' };
    expect((await recruiter()).status).toBe(500);
    expect(harness.db.authUsers).toHaveLength(0);
  });

  it('keeps an existing account when setup fails', async () => {
    harness.db.authUsers.push({ id: USER, email: 'r@x.test' });
    harness.signIn(USER);
    harness.db.failures['user_roles.insert'] = { code: 'XX000', message: 'down' };
    expect((await recruiter()).status).toBe(500);
    expect(harness.db.authUsers).toHaveLength(1);
  });
});

describe('student signup', () => {
  it.each([{ gpa: 11 }, { gpa: 'high' }, { graduation_year: 1800 }, { graduation_year: 2027.5 }])('refuses %o', async (extra) => {
    expect((await student({ ...studentBody, ...extra })).status).toBe(400);
    expect(harness.db.authUsers).toHaveLength(0);
  });

  it('stores a GPA of 0', async () => {
    expect((await student({ ...studentBody, gpa: 0, graduation_year: '2028' })).status).toBe(201);
    expect(harness.db.rows('profiles')[0]).toMatchObject({ gpa: 0, graduation_year: 2028 });
  });

  it('removes the new account when the profile cannot be saved', async () => {
    harness.db.failures['profiles.upsert'] = { code: 'XX000', message: 'down' };
    expect((await student()).status).toBe(500);
    expect(harness.db.authUsers).toHaveLength(0);
  });
});
