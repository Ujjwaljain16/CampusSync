/** Invented people and certificates for `npm run demo`. Nothing here refers to a real person. */

import { createHmac } from 'node:crypto';

export const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** The same signed reading that the upload route makes, for certificates that start in the demo. */
function reading(path, name) {
  const proof = createHmac('sha256', process.env.HOLDER_NAME_SECRET ?? '').update(JSON.stringify(['recipient', path, name])).digest('base64url');
  return { recipient: { name, proof } };
}
const daysAgo = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

const UNIVERSITY = id(900);
const COLLEGE = id(901);

export const PEOPLE = [
  { n: 1, email: 'student@demo.test', role: 'student', name: 'Asha Verma', org: UNIVERSITY },
  { n: 2, email: 'faculty@demo.test', role: 'faculty', name: 'Rohan Iyer', org: UNIVERSITY },
  { n: 3, email: 'recruiter@demo.test', role: 'recruiter', name: 'Mira Shah', org: null },
  { n: 4, email: 'admin@demo.test', role: 'admin', name: 'Dev Kapoor', org: UNIVERSITY },
  { n: 5, email: 'platform@demo.test', role: 'super_admin', name: 'Sam Lee', org: null },
  { n: 6, email: 'kabir@demo.test', role: 'student', name: 'Kabir Nair', org: UNIVERSITY },
  { n: 7, email: 'newfaculty@demo.test', role: 'faculty', name: 'Leena Das', org: UNIVERSITY, approval: 'pending' },
];

const SUBJECTS = {
  1: { major: 'Computer Science', graduation_year: 2027, gpa: 8.4, location: 'Pune' },
  6: { major: 'Electronics', graduation_year: 2026, gpa: 7.9, location: 'Chennai' },
};

const STUDENT_CERTIFICATES = [
  { n: 201, student: 1, title: 'Cloud Computing', institution: 'Example University', date: '2026-03-14', status: 'verified', confidence: 0.94, age: 20 },
  { n: 202, student: 1, title: 'Introduction to Machine Learning', institution: 'Example University', date: '2026-08-02', status: 'pending', confidence: 0.91, age: 3, reads: 'Asha Verma' },
  { n: 203, student: 1, title: 'Web Security Basics', institution: 'Second College', date: '2026-05-21', status: 'rejected', confidence: 0.58, age: 12 },
  { n: 204, student: 1, title: 'Database Systems', institution: 'Example University', date: '2025-12-10', status: 'verified', confidence: 0.88, age: 40 },
  { n: 205, student: 6, title: 'Operating Systems', institution: 'Example University', date: '2026-04-18', status: 'pending', confidence: null, age: 2 },
  { n: 206, student: 6, title: 'Digital Signal Processing', institution: 'Second College', date: '2026-06-30', status: 'pending', confidence: 0.62, age: 1, reads: 'Arjun Mehta' },
  { n: 207, student: 6, title: 'Embedded Systems', institution: 'Example University', date: '2026-02-11', status: 'verified', confidence: 0.9, age: 30 },
];

export const users = PEOPLE.map(({ n, email, name }) => ({
  id: id(n),
  aud: 'authenticated',
  role: 'authenticated',
  email,
  email_confirmed_at: daysAgo(90),
  created_at: daysAgo(90),
  app_metadata: {},
  user_metadata: { full_name: name },
}));

const organization = (orgId, name, slug, type, domain, age) => ({
  id: orgId,
  name,
  slug,
  type,
  is_active: true,
  settings: { allowed_email_domains: [domain] },
  branding: {},
  created_at: daysAgo(age),
  updated_at: daysAgo(age),
});

export const createTables = () => ({
  organizations: [
    organization(UNIVERSITY, 'Example University', 'example-university', 'university', 'demo.test', 90),
    organization(COLLEGE, 'Second College', 'second-college', 'college', 'second.test', 60),
  ],
  organization_domains: [
    { id: id(501), organization_id: UNIVERSITY, domain: 'demo.test', created_at: daysAgo(90) },
    { id: id(502), organization_id: COLLEGE, domain: 'second.test', created_at: daysAgo(60) },
  ],
  user_roles: [
    ...PEOPLE.map(({ n, role, org, approval = 'approved' }) => ({
    id: id(100 + n),
    user_id: id(n),
    role,
    organization_id: org,
    approval_status: approval,
    is_super_admin: role === 'super_admin',
    created_at: daysAgo(80),
    approved_at: approval === 'approved' ? daysAgo(79) : null,
    approval_notes: null,
  })),
    { id: id(401), user_id: id(3), role: 'recruiter', organization_id: UNIVERSITY, approval_status: 'approved', is_super_admin: false, created_at: daysAgo(20), approved_at: daysAgo(19), approval_notes: null },
  ],
  profiles: PEOPLE.map(({ n, email, role, name, org }) => ({
    id: id(n),
    email,
    full_name: name,
    role,
    organization_id: org,
    university: org ? 'Example University' : null,
    company_name: role === 'recruiter' ? 'Acme Hiring' : null,
    phone: null,
    ...(SUBJECTS[n] ?? { major: null, graduation_year: null, gpa: null, location: null }),
    created_at: daysAgo(80),
    updated_at: daysAgo(3),
  })),
  certificates: STUDENT_CERTIFICATES.map((c) => ({
    id: id(c.n),
    student_id: id(c.student),
    organization_id: UNIVERSITY,
    title: c.title,
    institution: c.institution,
    date_issued: c.date,
    description: null,
    file_url: `http://127.0.0.1:54399/storage/v1/object/certificates/${id(c.student)}/${c.n}.svg`,
    storage_path: `${id(c.student)}/${c.n}.svg`,
    fields: {},
    confidence_score: c.confidence,
    verification_method: c.status === 'verified' ? 'manual' : null,
    verification_details: c.reads ? reading(`${id(c.student)}/${c.n}.svg`, c.reads) : null,
    auto_approved: false,
    verification_status: c.status,
    faculty_id: c.status === 'pending' ? null : id(2),
    reviewed_at: c.status === 'pending' ? null : daysAgo(c.age - 1),
    created_at: daysAgo(c.age),
    updated_at: daysAgo(c.age - 1),
  })),
  verifiable_credentials: [],
  audit_logs: [
    {
      id: id(301),
      actor_id: id(2),
      action: 'manual_reject',
      target_type: 'certificate',
      target_id: id(203),
      organization_id: UNIVERSITY,
      details: { reason: 'The date you entered is not the date on the certificate.' },
      created_at: daysAgo(11),
    },
  ],
});
