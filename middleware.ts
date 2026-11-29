import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all page request paths except static files, Next.js internals, API/tap routes,
     * offline viewer, service worker, and brand images.
     */
    '/((?!_next/static|_next/image|favicon.ico|sw.js|offline|api/|t/|brand/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|webmanifest)$).*)',
  ],
};
