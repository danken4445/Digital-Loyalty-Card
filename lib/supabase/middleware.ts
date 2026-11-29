import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { ROUTES } from '@/lib/contracts';

export function hasSupabaseAuthCookie(
  cookieList: ReadonlyArray<{ name: string }>,
): boolean {
  for (let i = 0; i < cookieList.length; i++) {
    const name = cookieList[i]?.name ?? '';
    if (name.startsWith('sb-') || name.includes('supabase-auth-token')) {
      return true;
    }
  }
  return false;
}

/**
 * Refreshes the user's Supabase Auth session cookie on incoming requests using `@supabase/ssr`.
 * Always calls `supabase.auth.getUser()` to revalidate the token with Supabase Auth.
 */
export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse;
  }

  const { pathname } = request.nextUrl;
  const isProtectedStaffRoute =
    pathname.startsWith(ROUTES.staff.root) && pathname !== ROUTES.staff.login;

  // Fast path: on public / non-protected routes (including /staff/login, /start, /wallet, /s/*),
  // if the browser sent no Supabase auth cookies at all, there is no session to refresh.
  if (!isProtectedStaffRoute && !hasSupabaseAuthCookie(request.cookies.getAll())) {
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({
          request,
        });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // IMPORTANT: Always use getUser() to revalidate the session token.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // First-layer protection for /staff/* routes (except /staff/login).
  // Individual staff pages, route handlers, and server actions ALSO enforce getVerifiedUser() + an active tenant_members row.
  if (isProtectedStaffRoute) {
    if (!user || user.is_anonymous) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = ROUTES.staff.login;
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl, 303);
    }

    const { data: memberships, error: membershipError } = await supabase
      .from('tenant_members')
      .select('tenant_id')
      .eq('user_id', user.id)
      .eq('active', true)
      .limit(1);
    if (membershipError || !memberships || memberships.length === 0) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = ROUTES.staff.login;
      loginUrl.searchParams.set('error', 'forbidden');
      return NextResponse.redirect(loginUrl, 303);
    }
  }

  return supabaseResponse;
}
