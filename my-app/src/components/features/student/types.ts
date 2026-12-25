export interface StudentCertificate {
  id: string;
  title: string;
  institution: string;
  date_issued: string | null;
  file_url?: string | null;
  verification_status: 'verified' | 'pending' | 'rejected';
  created_at: string;
  credential_revoked: boolean;
  credential: { id: string; issued_at: string | null } | null;
  rejection_reason: string | null;
}

export interface StudentProfile {
  id: string;
  full_name: string;
  university?: string | null;
  graduation_year?: number | null;
  major?: string | null;
  location?: string | null;
  gpa?: number | null;
}
