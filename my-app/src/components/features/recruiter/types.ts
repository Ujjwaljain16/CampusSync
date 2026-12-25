export interface Certification {
  id: string;
  title: string;
  institution: string | null;
  date_issued: string | null;
}

/** Contact fields and GPA are only present when the student shares contact details (`contact_shared`). */
export interface Candidate {
  id: string;
  name: string;
  university: string | null;
  graduation_year: number | null;
  major: string | null;
  location: string | null;
  contact_shared: boolean;
  gpa?: number | null;
  email?: string;
  phone?: string;
  linkedin?: string;
  github?: string;
  portfolio?: string;
  /** Set when the student made the portfolio page public. */
  portfolio_url?: string | null;
  skills: string[];
  certifications: Certification[];
  verified_count: number;
}

export interface ContactEntry {
  id: string;
  contacted_at: string;
  method: 'email' | 'phone' | 'linkedin' | 'other';
  notes: string | null;
  response_received: boolean;
  response_at: string | null;
}

export type Stage = 'shortlisted' | 'contacted' | 'interviewed' | 'offered' | 'rejected';

/** The first stage is stored as "shortlisted"; the shortlist itself is a separate list, so it is named differently here. */
export const STAGES: Record<Stage, string> = {
  shortlisted: 'To contact',
  contacted: 'Contacted',
  interviewed: 'Interviewed',
  offered: 'Offered',
  rejected: 'Not a match',
};

export const METHODS: Record<ContactEntry['method'], string> = {
  email: 'Email',
  phone: 'Phone',
  linkedin: 'LinkedIn',
  other: 'Other',
};

export const studies = (c: Candidate) => [c.major, c.university].filter(Boolean).join(', ') || 'Studies not given';
