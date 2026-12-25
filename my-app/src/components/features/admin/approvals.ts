export interface Approval {
  user_id: string;
  role: 'faculty' | 'recruiter';
  /** null: a recruiter asking for access to the platform, not to one organization. */
  organization_id: string | null;
  approval_status: 'pending' | 'approved' | 'denied';
  created_at: string;
  approved_at: string | null;
  approval_notes?: string | null;
  user_email: string;
  user_name: string;
  organization_name: string;
  company_name?: string | null;
}

/** What approval allows, to complete "will be able to …", and what else follows from it. */
export function grantOf(a: Approval): { access: string; also: string } {
  if (a.role === 'faculty') {
    return {
      access: `approve and reject student certificates of ${a.organization_name}`,
      also: 'Each certificate they approve gets a signed credential.',
    };
  }
  return a.organization_id
    ? { access: `search the students of ${a.organization_name} and see their verified certificates`, also: '' }
    : {
        access: 'use the recruiter screens and ask organizations for access',
        also: 'They see no students until an organization approves them too.',
      };
}
