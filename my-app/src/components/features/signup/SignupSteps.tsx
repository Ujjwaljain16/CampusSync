'use client';

import type { InputHTMLAttributes, ReactNode } from 'react';
import { PasswordField } from './PasswordField';
import type { Organization, Role, SignupData } from './types';

type Change = (change: Partial<SignupData>) => void;

const ROLES: Array<{ role: Role; title: string; description: string }> = [
  { role: 'student', title: 'Student', description: 'Upload certificates and get signed credentials once they are approved.' },
  { role: 'recruiter', title: 'Recruiter', description: 'Find candidates and check their credentials. A platform admin approves your account.' },
  { role: 'faculty', title: 'Faculty', description: 'Review the certificates students upload. Your organization approves your account.' },
];

function StepHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6">
      <h2 tabIndex={-1} className="cs-h2 outline-none">
        {title}
      </h2>
      {children && <p className="cs-muted mt-1">{children}</p>}
    </div>
  );
}

function Field({ id, label, className, ...input }: { id: string; label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={className}>
      <label htmlFor={id} className="cs-label">
        {label}
      </label>
      <input id={id} className="cs-input" {...input} />
    </div>
  );
}

const choice = (selected: boolean) =>
  `block w-full rounded border p-4 text-left hover:border-ink ${selected ? 'border-action bg-paper' : 'border-[#a9b8c6]'}`;

export function RoleStep({ selected, onSelect }: { selected: Role | null; onSelect: (role: Role) => void }) {
  return (
    <>
      <StepHeading title="How will you use CampusSync?" />
      <div className="space-y-3">
        {ROLES.map(({ role, title, description }) => (
          <button key={role} type="button" aria-pressed={selected === role} onClick={() => onSelect(role)} className={choice(selected === role)}>
            <span className="block font-semibold">{title}</span>
            <span className="cs-muted block text-sm">{description}</span>
          </button>
        ))}
      </div>
    </>
  );
}

interface AccountStepProps {
  uid: string;
  data: SignupData;
  organizationCount: number;
  validatingEmail: boolean;
  onChange: Change;
  onEmailBlur: () => void;
  onBack: () => void;
  onNext: () => void;
}

export function AccountStep({ uid, data, organizationCount, validatingEmail, onChange, onEmailBlur, onBack, onNext }: AccountStepProps) {
  const recruiter = data.role === 'recruiter';
  return (
    <>
      <StepHeading title="Your account" />
      <div className="space-y-5">
        <div>
          <Field
            id={`${uid}-email`}
            label={recruiter ? 'Email address' : 'University email address'}
            type="email"
            autoComplete="email"
            required
            value={data.email}
            onChange={(e) => onChange({ email: e.target.value })}
            onBlur={onEmailBlur}
          />
          <p role="status" className="mt-1.5 text-sm">
            {validatingEmail
              ? 'Checking your email domain…'
              : organizationCount > 0 && `${organizationCount} ${organizationCount === 1 ? 'organization uses' : 'organizations use'} this email domain.`}
          </p>
        </div>
        <Field
          id={`${uid}-fullName`}
          label="Full name"
          type="text"
          autoComplete="name"
          required
          value={data.fullName}
          onChange={(e) => onChange({ fullName: e.target.value })}
        />
        <PasswordField
          id={`${uid}-password`}
          label="Password"
          autoComplete="new-password"
          value={data.password}
          onChange={(password) => onChange({ password })}
          hint="At least 8 characters."
        />
      </div>
      <div className="mt-7 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onNext}
          disabled={!data.email || !data.fullName || !data.password || validatingEmail}
          className="cs-btn cs-btn-primary"
        >
          Continue
        </button>
        <button type="button" onClick={onBack} className="cs-btn cs-btn-quiet">
          Back
        </button>
      </div>
    </>
  );
}

interface OrganizationStepProps {
  data: SignupData;
  organizations: Organization[];
  validatingEmail: boolean;
  onSelect: (organization: Organization) => void;
  onBack: () => void;
  onNext: () => void;
}

export function OrganizationStep({ data, organizations, validatingEmail, onSelect, onBack, onNext }: OrganizationStepProps) {
  if (data.role === 'recruiter') {
    return (
      <>
        <StepHeading title="Organization access">
          You choose organizations after signing up. Each one decides whether to give you access to its students.
        </StepHeading>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onNext} className="cs-btn cs-btn-primary">
            Continue
          </button>
          <button type="button" onClick={onBack} className="cs-btn cs-btn-quiet">
            Back
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <StepHeading title="Select your organization" />
      {organizations.length > 0 ? (
        <div className="space-y-3">
          {organizations.map((org) => (
            <button
              key={org.id}
              type="button"
              aria-pressed={data.organization?.id === org.id}
              onClick={() => onSelect(org)}
              className={choice(data.organization?.id === org.id)}
            >
              <span className="block font-semibold">{org.name}</span>
              {org.description && <span className="cs-muted block text-sm">{org.description}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p role="status">
          {validatingEmail
            ? 'Checking your email domain…'
            : `No organization was found for ${data.email}. Go back and use the email address your university gave you.`}
        </p>
      )}
      <button type="button" onClick={onBack} className="cs-btn cs-btn-quiet mt-7">
        Back
      </button>
    </>
  );
}

interface ProfileStepProps {
  uid: string;
  data: SignupData;
  loading: boolean;
  onChange: Change;
  onBack: () => void;
  onSubmit: () => void;
}

export function ProfileStep({ uid, data, loading, onChange, onBack, onSubmit }: ProfileStepProps) {
  return (
    <>
      {data.role === 'recruiter' ? (
        <>
          <StepHeading title="Your company" />
          <div className="space-y-5">
            <Field
              id={`${uid}-companyName`}
              label="Company name (required)"
              type="text"
              autoComplete="organization"
              value={data.companyName || ''}
              onChange={(e) => onChange({ companyName: e.target.value })}
            />
            <Field
              id={`${uid}-position`}
              label="Position"
              type="text"
              autoComplete="organization-title"
              value={data.position || ''}
              onChange={(e) => onChange({ position: e.target.value })}
            />
          </div>
        </>
      ) : data.role === 'student' ? (
        <>
          <StepHeading title="Your studies">Everything here is optional. You can change it later.</StepHeading>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              id={`${uid}-university`}
              label="University"
              className="sm:col-span-2"
              type="text"
              value={data.university ?? data.organization?.name ?? ''}
              onChange={(e) => onChange({ university: e.target.value })}
            />
            <Field
              id={`${uid}-major`}
              label="Major"
              type="text"
              value={data.major || ''}
              onChange={(e) => onChange({ major: e.target.value })}
            />
            <Field
              id={`${uid}-graduationYear`}
              label="Graduation year"
              type="number"
              min={1950}
              max={new Date().getFullYear() + 10}
              value={data.graduationYear || ''}
              onChange={(e) => onChange({ graduationYear: parseInt(e.target.value) || undefined })}
            />
            <Field
              id={`${uid}-location`}
              label="Location"
              type="text"
              value={data.location || ''}
              onChange={(e) => onChange({ location: e.target.value })}
            />
            <Field
              id={`${uid}-gpa`}
              label="GPA"
              type="number"
              step="0.01"
              min={0}
              max={10}
              value={data.gpa || ''}
              onChange={(e) => onChange({ gpa: parseFloat(e.target.value) || undefined })}
            />
          </div>
        </>
      ) : (
        <StepHeading title="Create your account">
          Nothing else is needed. An administrator of your organization approves faculty accounts before you can review
          certificates.
        </StepHeading>
      )}
      <div className="mt-7 flex flex-wrap gap-2">
        <button type="button" onClick={onSubmit} disabled={loading} className="cs-btn cs-btn-primary">
          {loading ? 'Creating account…' : 'Create account'}
        </button>
        <button type="button" onClick={onBack} disabled={loading} className="cs-btn cs-btn-quiet">
          Back
        </button>
      </div>
    </>
  );
}
