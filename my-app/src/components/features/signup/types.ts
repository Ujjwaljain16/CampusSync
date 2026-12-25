export interface Organization {
  id: string;
  name: string;
  slug: string;
  logo?: string;
  description?: string;
}

export type Role = 'student' | 'faculty' | 'recruiter';

export interface SignupData {
  role: Role | null;
  email: string;
  password: string;
  fullName: string;
  organization: Organization | null;
  // Student
  university?: string;
  major?: string;
  graduationYear?: number;
  location?: string;
  gpa?: number;
  // Recruiter
  companyName?: string;
  position?: string;
  // Flow control
  shouldSignIn?: boolean;
  requiresEmailVerification?: boolean;
}
