import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';
import { logger } from '@/lib/logger';

export async function middleware(req: NextRequest) {
	const isDev = process.env.NODE_ENV !== 'production';

	// Dev-only diagnostic pages must never be reachable in production
	if (!isDev && (req.nextUrl.pathname.startsWith('/test-') || req.nextUrl.pathname.startsWith('/debug-'))) {
		return new NextResponse(null, { status: 404 });
	}

	// NOTE: only the Supabase URL / anon key are critical for the site as a whole
	// (checked below). Feature-level keys (Gemini, VC issuer, SMTP) must degrade
	// the specific feature, never take the whole site (including /login) offline.
	// /api/* is excluded by the matcher: every API route enforces its own auth.

	// Check if environment variables are set
	if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
		logger.error('Missing Supabase environment variables', { 
			message: 'Please set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY' 
		});
		// Redirect to setup page if environment is not configured
		if (!req.nextUrl.pathname.startsWith('/setup')) {
			return NextResponse.redirect(new URL('/setup', req.url));
		}
		return NextResponse.next();
	}

	// Determine route type early and short-circuit public routes BEFORE creating Supabase client
	const isAuthRoute = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/signup');
	const isPasswordResetRoute = req.nextUrl.pathname.startsWith('/reset-password');
	const isAuthCallbackRoute = req.nextUrl.pathname.startsWith('/auth/confirm');
	const isSetupRoute = req.nextUrl.pathname.startsWith('/setup') || req.nextUrl.pathname.startsWith('/admin/setup');
	const isWaitingRoute = req.nextUrl.pathname.startsWith('/waiting') || req.nextUrl.pathname.startsWith('/faculty/waiting') || req.nextUrl.pathname.startsWith('/recruiter/waiting');
	const isHome = req.nextUrl.pathname === '/';
	const isWellKnown = req.nextUrl.pathname === '/.well-known' || req.nextUrl.pathname.startsWith('/.well-known/');
	const isPublic = isWellKnown || isAuthRoute || isPasswordResetRoute || isAuthCallbackRoute || isHome || req.nextUrl.pathname.startsWith('/public') || req.nextUrl.pathname === '/verify' || req.nextUrl.pathname === '/verify/sd' || isSetupRoute || isWaitingRoute;

	if (req.nextUrl.pathname === '/transparency' || req.nextUrl.pathname.startsWith('/transparency/')) return NextResponse.next(); // public transparency log page
	const { supabaseResponse, user, supabase } = await updateSession(req);

	// A refreshed session lives only on supabaseResponse, so every redirect has to carry its cookies.
	const redirectTo = (target: string | URL) => {
		const response = NextResponse.redirect(new URL(target, req.url));
		supabaseResponse.cookies.getAll().forEach((cookie) => response.cookies.set(cookie));
		return response;
	};

	const path = req.nextUrl.pathname;

	if (!user) {
		if (isPublic) return supabaseResponse;
		const loginUrl = new URL('/login', req.url);
		loginUrl.searchParams.set('redirectedFrom', path);
		return redirectTo(loginUrl);
	}

	const inFaculty = path.startsWith('/faculty/') && !isWaitingRoute;
	const inRecruiter = path.startsWith('/recruiter/') && !isWaitingRoute;
	if (!isAuthRoute && !inFaculty && !inRecruiter && path !== '/dashboard') return supabaseResponse;

	// A user may hold several rows (one per organization), so never read this with maybeSingle().
	const { data: roles, error: roleError } = await supabase
		.from('user_roles')
		.select('role, approval_status')
		.eq('user_id', user.id);
	if (roleError) {
		// Pages and API routes authorize on their own; this is only navigation.
		logger.error('Middleware could not load roles', roleError);
		return supabaseResponse;
	}

	const rows = roles ?? [];
	const isBlocked = (role: string) => {
		const own = rows.filter((r) => r.role === role);
		return own.length > 0 && !own.some((r) => r.approval_status === 'approved');
	};
	const hasApprovedRole = rows.some((r) => r.approval_status === 'approved');

	if (inFaculty && isBlocked('faculty')) return redirectTo('/faculty/waiting');
	if (inRecruiter && isBlocked('recruiter')) return redirectTo('/recruiter/waiting');

	if (isAuthRoute || path === '/dashboard') {
		// Signed in without any role yet (first Google sign-in): let them finish signup.
		if (rows.length === 0 && path.startsWith('/signup')) return supabaseResponse;
		if (!hasApprovedRole && isBlocked('faculty')) return redirectTo('/faculty/waiting');
		if (!hasApprovedRole && isBlocked('recruiter')) return redirectTo('/recruiter/waiting');
		if (isAuthRoute) return redirectTo('/dashboard');
	}

	return supabaseResponse;
}

// Run on every page route, including dynamic segments that contain a dot
// (e.g. /recruiter/student/a.b). Skipped: Next internals (_next/static,
// _next/image), favicon, /api/* (each API route self-enforces auth), and
// well-known static file extensions at the END of the path. /.well-known/* is
// always matched (and treated as public above) even when it ends in .json.
export const config = {
	matcher: [
		'/((?!_next/static|_next/image|favicon\\.ico|api/|(?!\\.well-known/).*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|css|js|map|txt|xml|json|woff2?|ttf|pdf)$).*)',
	],
};
