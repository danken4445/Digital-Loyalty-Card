import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  ROUTES,
  type AddCardResponse,
  type AddCardResultCode,
  type ApiResponse,
  type DeleteCardResponse,
  type StampResultCode,
} from '@/lib/contracts';
import { parseStampCardPayload } from '@/lib/nfc/stampOutcome';
import { verifyTap } from '@/lib/nfc/verifyTap';
import { verifySameOriginRequest } from '@/lib/security/csrf';
import { checkPublicEndpointRateLimit, getClientIp } from '@/lib/security/ratelimit';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { getVerifiedUser } from '@/lib/supabase/server';
import { getTenantBySlug } from '@/lib/tenants/context';

const addCardBodySchema = z.object({
  tenantSlug: z.string().trim().min(3).max(40),
  tagId: z.string().trim().min(1).max(256).optional(),
  consentVersion: z.string().trim().min(1).max(32).default('v1'),
  c: z.string().trim().optional(),
  m: z.string().trim().optional(),
  tapCounter: z.number().int().min(0).max(16777215).optional().nullable(),
  hardwareUid: z.string().trim().optional().nullable(),
});

function fail(
  status: number,
  error: Extract<ApiResponse<AddCardResponse>, { ok: false }>['error'],
  message: string,
): NextResponse<ApiResponse<AddCardResponse>> {
  return NextResponse.json<ApiResponse<AddCardResponse>>({ ok: false, error, message }, { status });
}

const deleteCardBodySchema = z.object({
  tenantSlug: z.string().trim().min(3).max(40),
});

function isAddCardResult(value: unknown): value is AddCardResultCode {
  return value === 'added' || value === 'already-added' || value === 'tenant-unavailable';
}

export async function POST(
  request: Request,
): Promise<NextResponse<ApiResponse<AddCardResponse>>> {
  const csrf = verifySameOriginRequest(request);
  if (!csrf.allowed) {
    return fail(403, 'forbidden', 'Cross-origin request blocked.');
  }

  const user = await getVerifiedUser();
  if (!user) {
    return fail(401, 'unauthenticated', 'Active session required to add a card.');
  }

  const rl = await checkPublicEndpointRateLimit({
    endpoint: 'cards',
    ip: getClientIp(request),
    customerId: user.id,
  });
  if (!rl.allowed) {
    return fail(429, 'rate_limited', 'Too many requests. Please wait a moment.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, 'invalid_input', 'Invalid request payload.');
  }

  const parsed = addCardBodySchema.safeParse(body);
  if (!parsed.success) {
    return fail(400, 'invalid_input', 'Invalid request payload.');
  }
  const { tenantSlug, tagId, consentVersion } = parsed.data;

  try {
    const tenant = await getTenantBySlug(tenantSlug);
    if (!tenant) {
      return fail(404, 'invalid_input', 'Shop not found.');
    }

    const admin = createSupabaseAdminClient();
    const { data: addData, error: addError } = await admin.rpc('add_card', {
      p_customer: user.id,
      p_tenant: tenant.id,
      p_consent_version: consentVersion,
    });
    if (addError || !isAddCardResult(addData)) {
      return fail(500, 'internal_error', 'Unable to add this card.');
    }

    const shopPath = ROUTES.shop(tenant.slug);
    if (addData === 'tenant-unavailable') {
      return NextResponse.json<ApiResponse<AddCardResponse>>(
        {
          ok: true,
          data: { result: addData, redirectTo: shopPath },
        },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    let stampResult: StampResultCode | undefined;
    let stampedOtherShop = false;
    if (tagId) {
      const tap = verifyTap({
        tagId,
        query: {
          c: parsed.data.c,
          m: parsed.data.m,
        },
      });
      if (!tap.valid) {
        stampResult = 'invalid-tag';
      } else {
        const tapCounter =
          tap.tapCounter !== null && tap.tapCounter !== undefined
            ? tap.tapCounter
            : (parsed.data.tapCounter ?? null);
        const hardwareUid = tap.hardwareUid ?? parsed.data.hardwareUid ?? null;

        // The card is already added at this point, so a stamping failure only drops the stamp result.
        const { data: stampData, error: stampError } = await admin.rpc('stamp_card_nfc', {
          p_customer: user.id,
          p_tag: tap.normalizedTagId,
          ...(tapCounter !== null ? { p_tap_counter: tapCounter } : {}),
          ...(hardwareUid ? { p_hardware_uid: hardwareUid } : {}),
        });
        if (!stampError) {
          const outcome = parseStampCardPayload(stampData);
          stampResult = outcome.result;
          stampedOtherShop = outcome.tenantSlug !== null && outcome.tenantSlug !== tenant.slug;
        }
      }
    }

    return NextResponse.json<ApiResponse<AddCardResponse>>(
      {
        ok: true,
        data: {
          result: addData,
          ...(stampResult ? { stampResult } : {}),
          // A tag from another shop acted on that shop's card, so its result must not show on this page.
          redirectTo:
            stampResult && !stampedOtherShop
              ? ROUTES.shopWithResult(tenant.slug, stampResult)
              : shopPath,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return fail(500, 'internal_error', 'Unable to add this card.');
  }
}

/** Removes only the caller's card at one shop (and its stamps). Other shops' cards are untouched. */
export async function DELETE(
  request: Request,
): Promise<NextResponse<ApiResponse<DeleteCardResponse>>> {
  const failDelete = (
    status: number,
    error: Extract<ApiResponse<DeleteCardResponse>, { ok: false }>['error'],
    message: string,
  ) => NextResponse.json<ApiResponse<DeleteCardResponse>>({ ok: false, error, message }, { status });

  const csrf = verifySameOriginRequest(request);
  if (!csrf.allowed) {
    return failDelete(403, 'forbidden', 'Cross-origin request blocked.');
  }

  const user = await getVerifiedUser();
  if (!user) {
    return failDelete(401, 'unauthenticated', 'Active session required to remove a card.');
  }

  const rl = await checkPublicEndpointRateLimit({
    endpoint: 'cards',
    ip: getClientIp(request),
    customerId: user.id,
  });
  if (!rl.allowed) {
    return failDelete(429, 'rate_limited', 'Too many requests. Please wait a moment.');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return failDelete(400, 'invalid_input', 'Invalid request payload.');
  }
  const parsed = deleteCardBodySchema.safeParse(body);
  if (!parsed.success) {
    return failDelete(400, 'invalid_input', 'Invalid request payload.');
  }

  try {
    const tenant = await getTenantBySlug(parsed.data.tenantSlug);
    if (!tenant) {
      return failDelete(404, 'invalid_input', 'Shop not found.');
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin.rpc('remove_card', {
      p_customer: user.id,
      p_tenant: tenant.id,
    });
    if (error) {
      return failDelete(500, 'internal_error', 'Unable to remove this card.');
    }

    return NextResponse.json<ApiResponse<DeleteCardResponse>>(
      { ok: true, data: { removed: data === true, redirectTo: ROUTES.wallet } },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return failDelete(500, 'internal_error', 'Unable to remove this card.');
  }
}
