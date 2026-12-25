import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { safeRedirectPath } from '@/lib/safeRedirect';
import { authCookieOptions } from '@/lib/supabase/cookieOptions';
import { createSupabaseAdminClient } from '@/lib/supabaseServer';

const CONFIRM_TYPES = ['signup', 'email_change', 'invite'] as const;
type ConfirmType = (typeof CONFIRM_TYPES)[number];

/**
 * Accepting an invitation approves the role the inviting admin recorded. Only rows with
 * `assigned_by` count; the invited role in user_metadata is editable by the user and is not read.
 */
async function acceptInvitation(userId: string): Promise<boolean> {
  const admin = await createSupabaseAdminClient();
  const { error } = await admin
    .from('user_roles')
    .update({ approval_status: 'approved', updated_at: new Date().toISOString() })
    .eq('user_id', userId)
    .eq('approval_status', 'pending')
    .not('assigned_by', 'is', null);
  if (error) console.error('[AUTH_CONFIRM] Could not activate the invited role:', error.code);
  return !error;
}

/**
 * Email Confirmation Handler
 * 
 * This route handles email confirmation links sent by Supabase.
 * Used for:
 * - Signup email verification
 * - Email change confirmation
 * - Invitations sent by an administrator
 * 
 * Supabase email templates should link to:
 * {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=signup
 * (`type=email_change` and `type=invite` for the other two)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get('token_hash');
  const type = searchParams.get('type') as ConfirmType | null;
  const next = safeRedirectPath(searchParams.get('next'), '/login');

  console.log('[AUTH_CONFIRM] Received confirmation request:', { type, hasToken: !!token_hash });

  if (!token_hash || !type || !CONFIRM_TYPES.includes(type)) {
    console.error('[AUTH_CONFIRM] Missing token_hash or type parameter');
    return NextResponse.redirect(
      new URL('/login?error=Invalid+confirmation+link', request.url)
    );
  }

  // Create Supabase client with cookie handling
  const cookieStore: Array<{ name: string; value: string; options?: Record<string, unknown> }> = [];
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: authCookieOptions(),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach((cookie) => {
            cookieStore.push(cookie);
          });
        },
      },
    }
  );

  try {
    // Verify the token hash with Supabase
    const { data, error } = await supabase.auth.verifyOtp({
      token_hash,
      type,
    });

    if (error) {
      console.error('[AUTH_CONFIRM] Verification failed:', error.message);
      return NextResponse.redirect(
        new URL('/login?error=This+link+is+invalid+or+has+expired', request.url)
      );
    }

    if (!data.user) {
      console.error('[AUTH_CONFIRM] No user returned after verification');
      return NextResponse.redirect(
        new URL('/login?error=Verification+failed', request.url)
      );
    }

    console.log('[AUTH_CONFIRM] Email confirmed successfully for user:', data.user.id);

    // Create response with cookies
    // An invited person has no password yet and chooses one with the session this link just created
    const redirectUrl = new URL(type === 'invite' ? '/reset-password' : next, request.url);
    if (type === 'invite' && !(await acceptInvitation(data.user.id))) {
      return NextResponse.redirect(new URL('/login?error=The+invitation+could+not+be+accepted', request.url));
    }
    
    // Add success message
    if (type === 'signup') {
      redirectUrl.searchParams.set('message', 'Email confirmed! You can now sign in.');
    } else if (type === 'email_change') {
      redirectUrl.searchParams.set('message', 'Email changed successfully!');
    }

    const response = NextResponse.redirect(redirectUrl);

    // Apply cookies to response
    cookieStore.forEach(({ name, value, options }) => {
      response.cookies.set(name, value, options);
    });

    return response;
  } catch (err) {
    console.error('[AUTH_CONFIRM] Unexpected error:', err);
    return NextResponse.redirect(
      new URL('/login?error=An+unexpected+error+occurred', request.url)
    );
  }
}
