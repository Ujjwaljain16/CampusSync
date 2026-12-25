export interface Organization {
  id: string;
  name: string;
  slug: string;
  type: string;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  address?: unknown;
  is_active: boolean;
  is_verified?: boolean;
  created_at: string;
  updated_at: string;
  user_count?: number;
  student_count?: number;
  faculty_count?: number;
  certificate_count?: number;
}

export const ORGANIZATION_TYPES: Record<string, string> = {
  institute: 'Educational institute',
  university: 'University',
  college: 'College',
  school: 'School',
  company: 'Company',
  enterprise: 'Enterprise',
};

export const typeLabel = (type: string) => ORGANIZATION_TYPES[type] ?? type.charAt(0).toUpperCase() + type.slice(1);

export const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
