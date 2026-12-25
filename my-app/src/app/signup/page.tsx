'use client';

import MultiStepSignup from '@/components/features/signup/MultiStepSignup';
import { Brand } from '@/components/app';
import { parseSignupParams } from '@/lib/signupQuery';

export default function SignupPage() {
  const handleSignupComplete = (data: { role: string | null; email: string; shouldSignIn?: boolean }) => {
    // OAuth users and existing accounts can sign in at once; everyone else verifies their email first
    if (data.shouldSignIn || parseSignupParams(window.location.search).oauth) {
      window.location.href = data.role === 'recruiter' ? '/recruiter/waiting' : '/login';
    } else {
      window.location.href = `/signup/verify-email?email=${encodeURIComponent(data.email)}`;
    }
  };

  return (
    <div className="cs-page">
      <header className="cs-wrap py-5">
        <Brand />
      </header>
      <main className="cs-wrap py-6">
        <div className="mx-auto max-w-xl">
          <h1 className="cs-h1 mb-6">Create your account</h1>
          <MultiStepSignup onComplete={handleSignupComplete} />
        </div>
      </main>
    </div>
  );
}
