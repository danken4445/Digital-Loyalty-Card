import { cache } from 'react';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import type { User } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/database.types';
import { getPublicEnv } from '@/lib/config';
import { hasSupabaseAuthCookie } from '@/lib/supabase/middleware';

const withRequestCache = <T extends (...args: never[]) => unknown>(fn: T): T =>
  process.env.VITEST ? fn : cache(fn);

/**
 * Creates a cookie-backed Supabase client for Server Components, Server Actions, and Route Handlers.
 * Uses Next.js 15 async `cookies()` API and memoizes per RSC request render pass.
 */
export const createSupabaseServerClient = withRequestCache(async () => {
  const cookieStore = await cookies();
  const env = getPublicEnv();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          } catch {
            // Called from a Server Component where setting cookies is a no-op because
            // middleware is responsible for refreshing the session cookie.
          }
        },
      },
    },
  );
});

/**
 * Authoritatively validates the current session against Supabase Auth via `auth.getUser()`.
 * NEVER use `getSession()` for server-side authorization decisions.
 * Short-circuits when no Supabase auth cookie is present and memoizes per RSC render pass.
 */
export const getVerifiedUser = withRequestCache(async (): Promise<User | null> => {
  const cookieStore = await cookies();
  if (!hasSupabaseAuthCookie(cookieStore.getAll())) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    return null;
  }

  return user;
});
