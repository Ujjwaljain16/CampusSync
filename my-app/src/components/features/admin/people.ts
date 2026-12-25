import { checkRoleChange } from '@/lib/api/utils/roles';
import { request } from './api';

export interface Person {
  user_id: string;
  organization_id?: string | null;
  role: string;
  approval_status?: string | null;
  is_primary_admin?: boolean;
  created_at: string;
  updated_at?: string | null;
  auth_users: { email: string; created_at: string; full_name?: string | null } | null;
}

export const ROLE_LABEL: Record<string, string> = {
  student: 'Student',
  faculty: 'Faculty',
  recruiter: 'Recruiter',
  admin: 'Administrator',
  org_admin: 'Organization administrator',
  super_admin: 'Platform administrator',
};

/** Completes "will be able to …" and "will no longer be able to …". */
export const ROLE_ACCESS: Record<string, string> = {
  student: 'upload certificates for review and share the credentials issued for them',
  faculty: 'review student certificates and issue credentials by approving them',
  recruiter: 'search the students of this organization and see their verified certificates',
  admin: 'manage people and requests, revoke credentials and see analytics',
  org_admin: 'manage people and requests, appoint administrators, revoke credentials and see analytics',
};

/** Not recruiter: that also needs approval on the platform, so it starts with the recruiter's own request. */
const ASSIGNABLE = ['student', 'faculty', 'admin'];
const PAGE = 500;

export const roleLabel = (role: string) => ROLE_LABEL[role] ?? role;
export const nameOf = (p: Person) => p.auth_users?.full_name || p.auth_users?.email || 'Unknown person';
export const personKey = (p: Person) => `${p.user_id}/${p.organization_id ?? ''}`;
export const isAdminRole = (role: string) => role === 'admin' || role === 'org_admin';

/** The endpoint returns at most 500 rows, so larger organizations need several requests. */
export async function loadPeople(): Promise<Person[]> {
  const people: Person[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const batch = await request<Person[]>(`/api/admin/roles?limit=${PAGE}&offset=${offset}`);
    people.push(...batch);
    if (batch.length < PAGE) return people;
  }
}

interface Options {
  roles: string[];
  canRemove: boolean;
  /** Why nothing can be changed. */
  locked?: string;
}

/** What this administrator may do with this person, by the same rules the server applies. */
export function optionsFor(person: Person, me: { user_id: string; role: string | null } | null): Options {
  const none = (locked?: string): Options => ({ roles: [], canRemove: false, locked });
  if (!me?.role) return none();
  if (person.user_id === me.user_id) return none('You cannot change your own role.');
  if (person.role === 'super_admin') return none('A platform administrator cannot be changed here.');
  if (person.is_primary_admin) return none('Primary administrator. Another one has to be appointed first.');
  if (!person.organization_id) return none('This role is not tied to an organization and cannot be changed here.');

  const allowed = (newRole: string | null) =>
    checkRoleChange({
      actorRole: me.role as string,
      actorId: me.user_id,
      targetUserId: person.user_id,
      targetCurrentRole: person.role,
      newRole,
    }).ok;
  const roles = ASSIGNABLE.filter((role) => role !== person.role && allowed(role));
  if (roles.length === 0) return none('Your role cannot change this person.');
  return { roles, canRemove: !['student', 'recruiter'].includes(person.role) && allowed(null) };
}
