import { NextResponse } from 'next/server';
import { ACTIVITY_WARNINGS_CLEARED_ACTION, requireStaffSession } from '@/lib/auth/staff';
import type { ApiResponse } from '@/lib/contracts';
import { verifySameOriginRequest } from '@/lib/security/csrf';
import { checkPublicEndpointRateLimit, getClientIp } from '@/lib/security/ratelimit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export interface ClearActivityWarningsResponse {
  clearedAt: string;
}

export async function POST(
  request: Request,
): Promise<NextResponse<ApiResponse<ClearActivityWarningsResponse>>> {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.allowed) {
    return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
      {
        ok: false,
        error: 'forbidden',
        message: 'Cross-origin request blocked.',
      },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const auth = await requireStaffSession();
    if (!auth.authorized) {
      return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
        {
          ok: false,
          error: auth.reason === 'unauthenticated' ? 'unauthenticated' : 'forbidden',
          message:
            auth.reason === 'unauthenticated'
              ? 'Staff authentication required.'
              : 'Forbidden. Active staff credentials required.',
        },
        { status: auth.reason === 'unauthenticated' ? 401 : 403, headers: NO_STORE_HEADERS },
      );
    }

    const ip = getClientIp(request);
    const rl = await checkPublicEndpointRateLimit({
      endpoint: 'staff-tenant',
      ip,
      customerId: auth.staff.userId,
    });
    if (!rl.allowed) {
      return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
        {
          ok: false,
          error: 'rate_limited',
          message: 'Too many requests. Please wait a moment.',
        },
        { status: 429, headers: NO_STORE_HEADERS },
      );
    }

    const clearedAt = new Date().toISOString();
    const admin = createSupabaseAdminClient();
    const { error } = await admin.rpc('log_audit_event', {
      p_tenant: auth.staff.tenantId,
      p_actor: auth.staff.userId,
      p_action: ACTIVITY_WARNINGS_CLEARED_ACTION,
      p_target: auth.staff.tenantId,
      p_detail: { cleared_at: clearedAt },
    });

    if (error) {
      return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
        {
          ok: false,
          error: 'internal_error',
          message: 'Unable to clear activity warnings right now.',
        },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
      {
        ok: true,
        data: { clearedAt },
      },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json<ApiResponse<ClearActivityWarningsResponse>>(
      {
        ok: false,
        error: 'internal_error',
        message: 'An unexpected error occurred while clearing activity warnings.',
      },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
