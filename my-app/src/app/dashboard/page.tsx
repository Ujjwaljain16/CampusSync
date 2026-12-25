import { redirect } from 'next/navigation';
import { getServerUserWithRole, createSupabaseServerClient } from '@/lib/supabaseServer';

export default async function DashboardRedirectPage() {
  const result = await getServerUserWithRole();
  
  if (!result || !result.user) {
    redirect('/login');
  }

  const { user, role, approvalStatus, organizationId } = result;

  // Super admin gets their own dashboard
  if (role === 'super_admin') {
    redirect('/admin/super');
  }

  // Org admin and admin go to admin dashboard
  if (role === 'admin' || role === 'org_admin') {
    redirect('/admin/dashboard');
  }
  
  // Faculty - check approval status first
  if (role === 'faculty') {
    // If pending approval, redirect to waiting page
    if (approvalStatus === 'pending') {
      redirect('/faculty/waiting');
    }
    // If denied, redirect to waiting page (shows denied message)
    if (approvalStatus === 'denied') {
      redirect('/faculty/waiting');
    }
    // If approved, go to faculty dashboard
    redirect('/faculty/dashboard');
  }

  // Recruiter - check approval status first
  if (role === 'recruiter') {
    // If pending approval, redirect to waiting page
    if (approvalStatus === 'pending') {
      redirect('/recruiter/waiting');
    }
    // If denied, redirect to waiting page (shows denied message)
    if (approvalStatus === 'denied') {
      redirect('/recruiter/waiting');
    }
    // If approved, go to recruiter dashboard
    redirect('/recruiter/dashboard');
  }

  // For students, check if profile is complete (only full_name is required now)
  // Other fields (university, major, etc.) are collected during signup, so we don't require them here
  if (role === 'student') {
    // Signed in, but no role row yet (first Google sign-in): role and organization are picked in signup.
    if (!approvalStatus && !organizationId) {
      redirect(`/signup?${new URLSearchParams({ email: user.email ?? '', oauth: 'true' })}`);
    }

    // redirect() works by throwing, so it must stay outside any try/catch.
    const supabase = await createSupabaseServerClient();
    const { data: prof, error } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .maybeSingle();
    if (error) console.error('Error checking profile:', error);
    else if (!prof?.full_name) redirect('/onboarding');
    
    // Student with complete profile goes to student dashboard
    redirect('/student/dashboard');
  }

  // Fallback: if no role matched, redirect to login
  console.error('Unknown role or no role assigned:', role);
  redirect('/login');
}


