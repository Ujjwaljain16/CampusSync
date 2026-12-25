'use client';

import { useState, useCallback, useEffect, useId, useRef } from 'react';
import Link from 'next/link';
import { toast } from '@/components/ui/toast';
import { parseSignupParams } from '@/lib/signupQuery';
import { AccountStep, OrganizationStep, ProfileStep, RoleStep } from './SignupSteps';
import type { Organization, Role, SignupData } from './types';

interface EmailValidationResult {
  matches: Organization[];
  canSignup: boolean;
  userType: 'student' | 'faculty' | 'recruiter';
}

type Step = 1 | 2 | 3 | 4;

const STEPS = ['Role', 'Account', 'Organization', 'Profile'];

export default function MultiStepSignup({ onComplete }: { onComplete?: (data: SignupData) => void }) {
  const [currentStep, setCurrentStep] = useState<Step>(1);
  const [data, setData] = useState<SignupData>({
    role: null,
    email: '',
    password: '',
    fullName: '',
    organization: null
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validatingEmail, setValidatingEmail] = useState(false);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const uid = useId();
  // Monotonic counter: only the latest email validation may update state
  const validationReq = useRef(0);

  // Validate email and fetch organizations
  // validateEmail now accepts an optional role override so OAuth redirects
  // that include a role (e.g. recruiter) won't be subject to student/faculty checks
  const validateEmail = useCallback(async (email: string, roleOverride?: Role) => {
    if (!email || !email.includes('@')) return;

    const effectiveRole = roleOverride ?? data.role;
    const reqId = ++validationReq.current;
    const isStale = () => reqId !== validationReq.current;

    // IMPORTANT: Recruiters can use ANY email - skip validation entirely
    if (effectiveRole === 'recruiter') {
      setOrganizations([]);
      setError(null);
      setValidatingEmail(false);
      return;
    }

    // Only validate for students and faculty (they need university emails)
    setValidatingEmail(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });

      const result: EmailValidationResult = await res.json();
      if (isStale()) return;

      if (!res.ok) {
        throw new Error(result.canSignup === false ? 'Email not eligible for signup' : 'Validation failed');
      }

      setOrganizations(result.matches || []);

      // For students/faculty, require org match
      if (result.matches.length === 0) {
        const errorMsg = 'No organization uses this email domain. Use your university email address.';
        setError(errorMsg);
        toast.error(errorMsg);
      }
    } catch (err) {
      if (isStale()) return;
      const errorMsg = err instanceof Error ? err.message : 'Email validation failed';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      if (!isStale()) setValidatingEmail(false);
    }
  }, [data.role]);

  // Check for OAuth user on mount
  useEffect(() => {
    const { email: emailParam, oauth, role: roleParam } = parseSignupParams(window.location.search);

    if (emailParam && oauth) {
      // Only allow-listed roles are accepted from the query string
      if (roleParam) {
        setData(prev => ({ ...prev, role: roleParam }));
      }

      setData(prev => ({ ...prev, email: emailParam }));

      // IMPORTANT: Only auto-validate email if role is known
      // If no role, let user choose first (they might be a recruiter with non-org email)
      if (roleParam) {
        // Auto-validate email for OAuth users with known role
        setTimeout(() => {
          validateEmail(emailParam, roleParam);
        }, 500);
      }
    }
  }, [validateEmail]);

  // Handle role selection
  const selectRole = useCallback((role: Role) => {
    setData(prev => ({ ...prev, role }));
    setError(null);

    // For OAuth users who came without a role, validate email now that role is selected
    const { oauth: isOAuthUser, email: emailParam } = parseSignupParams(window.location.search);

    if (isOAuthUser && emailParam && (role === 'student' || role === 'faculty')) {
      // Validate email for student/faculty to check org match
      validateEmail(emailParam, role);
    }

    // Auto-advance to next step after brief delay
    setTimeout(() => setCurrentStep(2), 300);
  }, [validateEmail]);

  // Handle email blur
  const handleEmailBlur = useCallback(() => {
    if (data.email) {
      validateEmail(data.email);
    }
  }, [data.email, validateEmail]);

  // Navigate steps
  const nextStep = useCallback(() => {
    // Before moving to step 3 (organization), validate email for student/faculty if not done yet
    if (currentStep === 2 && (data.role === 'student' || data.role === 'faculty') && data.email) {
      // Trigger validation if organizations array is empty (means not validated yet)
      if (organizations.length === 0 && !validatingEmail && !error) {
        validateEmail(data.email, data.role);
      }
    }

    if (currentStep < 4) setCurrentStep((prev) => (prev + 1) as Step);
  }, [currentStep, data.role, data.email, organizations.length, validatingEmail, error, validateEmail]);

  const prevStep = () => {
    if (currentStep > 1) setCurrentStep((prev) => (prev - 1) as Step);
  };

  // Submit signup
  const handleSubmit = async () => {
    // Prevent double submission
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      // Validate required fields
      if (!data.role || !data.email || !data.password || !data.fullName) {
        throw new Error('Enter your email, name and password.');
      }

      // For students/faculty, organization is required
      if ((data.role === 'student' || data.role === 'faculty') && !data.organization) {
        throw new Error('Select your organization.');
      }

      // Call appropriate signup endpoint
      const endpoint = data.role === 'recruiter'
        ? '/api/auth/signup/recruiter'
        : '/api/auth/signup/student-faculty';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.email,
          password: data.password,
          full_name: data.fullName,
          role: data.role,
          organization_id: data.organization?.id,
          // Student/Faculty fields
          // The field shows the organization's name until the student types something else
          university: data.role === 'student' ? data.university ?? data.organization?.name : data.university,
          major: data.major,
          graduation_year: data.graduationYear,
          location: data.location,
          gpa: data.gpa,
          // Recruiter fields
          company_name: data.companyName,
          position: data.position
        })
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || 'Signup failed');
      }

      // Account created successfully!
      setLoading(false);

      // Check if this is an OAuth user or if account was already confirmed
      const isOAuthUser = parseSignupParams(window.location.search).oauth;
      const shouldSignInFromAPI = result.shouldSignIn === true;
      const shouldSignIn = shouldSignInFromAPI || isOAuthUser;

      if (shouldSignIn) {
        // OAuth users or existing users - redirect to appropriate page
        toast.success('Account ready. Taking you to the next step.');

        // If onComplete callback exists, call it with shouldSignIn flag
        if (onComplete) {
          onComplete({ ...data, shouldSignIn: true, requiresEmailVerification: false });
          return;
        }

        // For recruiters, redirect to waiting page (pending approval)
        if (data.role === 'recruiter') {
          setTimeout(() => {
            window.location.href = '/recruiter/waiting';
          }, 500);
        } else {
          // Other roles - redirect to login
          setTimeout(() => {
            window.location.href = '/login';
          }, 500);
        }
        return;
      } else {
        // Regular email/password users - need email verification
        toast.success('Account created. Check your email to verify it.');

        // If onComplete callback exists, call it with shouldSignIn flag
        if (onComplete) {
          onComplete({ ...data, shouldSignIn: false, requiresEmailVerification: true });
          return;
        }

        setTimeout(() => {
          window.location.href = '/signup/verify-email?email=' + encodeURIComponent(data.email);
        }, 500);
      }
    } catch (err) {
      console.error('[MultiStepSignup] Error during signup:', err);
      const errorMessage = err instanceof Error ? err.message : 'Signup failed';
      toast.error(errorMessage);
      setError(errorMessage);
      setLoading(false);
    }
  };

  const update = (change: Partial<SignupData>) => setData(prev => ({ ...prev, ...change }));

  // Steps replace each other, so keyboard and screen reader users are moved to the new step's heading
  const panel = useRef<HTMLDivElement>(null);
  const shownStep = useRef<Step>(1);
  useEffect(() => {
    if (shownStep.current === currentStep) return;
    shownStep.current = currentStep;
    panel.current?.querySelector('h2')?.focus();
  }, [currentStep]);

  return (
    <div>
      <ol aria-label="Progress" className="mb-6 grid grid-cols-4 gap-2">
        {STEPS.map((label, i) => {
          const step = i + 1;
          return (
            <li
              key={label}
              aria-current={step === currentStep ? 'step' : undefined}
              className={`border-t-4 pt-2 text-xs sm:text-sm ${
                step < currentStep ? 'border-verified' : step === currentStep ? 'border-action font-semibold' : 'cs-muted border-rule'
              }`}
            >
              {label}
              {step < currentStep && <span className="sr-only"> (done)</span>}
            </li>
          );
        })}
      </ol>

      <div ref={panel} className="cs-sheet p-6 sm:p-8">
        {error && (
          <p role="alert" className="cs-note cs-note-bad mb-6 whitespace-pre-line">
            {error}
          </p>
        )}

        {currentStep === 1 && <RoleStep selected={data.role} onSelect={selectRole} />}
        {currentStep === 2 && (
          <AccountStep
            uid={uid}
            data={data}
            organizationCount={organizations.length}
            validatingEmail={validatingEmail}
            onChange={update}
            onEmailBlur={handleEmailBlur}
            onBack={prevStep}
            onNext={nextStep}
          />
        )}
        {currentStep === 3 && (
          <OrganizationStep
            data={data}
            organizations={organizations}
            validatingEmail={validatingEmail}
            onSelect={(organization) => {
              update({ organization });
              setTimeout(nextStep, 300);
            }}
            onBack={prevStep}
            onNext={nextStep}
          />
        )}
        {currentStep === 4 && (
          <ProfileStep uid={uid} data={data} loading={loading} onChange={update} onBack={prevStep} onSubmit={handleSubmit} />
        )}
      </div>

      <p className="mt-6 text-sm">
        Already have an account?{' '}
        <Link href="/login" className="cs-link">
          Sign in
        </Link>
      </p>
    </div>
  );
}
