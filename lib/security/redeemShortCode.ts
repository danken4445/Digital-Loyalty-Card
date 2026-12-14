import 'server-only';

import { Redis } from '@upstash/redis';
import QRCode from 'qrcode';
import type { IssuedRedeemToken } from '@/lib/contracts';
import { issueRedeemToken, type IssueRedeemTokenOptions } from '@/lib/security/redeemToken';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import type { createSupabaseServerClient } from '@/lib/supabase/server';

export const REDEEM_SHORT_CODE_AUDIT_ACTION = 'redeem_short_code_issued' as const;
export const COMPACT_QR_PREFIX = 'odc1:' as const;

const SHORT_CODE_ALPHABET_REGEX = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/;

let cachedRedis: Redis | null | undefined;

function getRedisClient(): Redis | null {
  if (cachedRedis !== undefined) {
    return cachedRedis;
  }
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    cachedRedis = null;
    return null;
  }
  cachedRedis = new Redis({ url, token });
  return cachedRedis;
}

function redisKey(tenantId: string, canonicalCode: string): string {
  return `odc:redeem_code:${tenantId}:${canonicalCode}`;
}

/**
 * Parses either a compact QR payload (`odc1:NQYJ-UVGV`) or a human-typed verification code
 * (`NQYJ-UVGV`, `nqyj uvgv`, `NQYJUVGV`) into canonical `XXXX-XXXX` uppercase form.
 * Returns null if the input does not match an 8-char redemption verification code.
 */
export function parseRedeemShortCodeInput(raw: string): string | null {
  let trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^odc1:/i.test(trimmed)) {
    trimmed = trimmed.slice(5).trim();
  }

  const compact = trimmed.replace(/[\s-]+/g, '').toUpperCase();
  if (!SHORT_CODE_ALPHABET_REGEX.test(compact)) {
    return null;
  }

  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}`;
}

export function formatCompactRedeemQrPayload(displayCode: string): string {
  return `${COMPACT_QR_PREFIX}${displayCode}`;
}

/**
 * Persists a 5-minute `(tenantId, displayCode) -> signedToken` mapping to Upstash Redis (when
 * configured) and `public.audit_log` (via service_role `log_audit_event` RPC) so staff can redeem
 * using either the compact QR (`odc1:XXXX-XXXX`) or by typing `XXXX-XXXX` manually.
 * Never throws; returns true if stored in at least one backend.
 */
export async function storeRedeemShortCode(
  issued: IssuedRedeemToken,
  tenantId: string,
): Promise<boolean> {
  let stored = false;

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.set(redisKey(tenantId, issued.displayCode), issued.token, {
        ex: Math.max(60, issued.ttlSeconds + 30),
      });
      stored = true;
    } catch {
      // Fall through to Postgres audit_log storage
    }
  }

  try {
    const admin = createSupabaseAdminClient();
    const { error } = await admin.rpc('log_audit_event', {
      p_tenant: tenantId,
      p_actor: issued.payload.customerId,
      p_action: REDEEM_SHORT_CODE_AUDIT_ACTION,
      p_target: issued.displayCode,
      p_detail: {
        token: issued.token,
        exp: issued.payload.exp,
        kind: issued.kind,
      },
    });
    if (!error) {
      stored = true;
    }
  } catch {
    // Best-effort persistence (e.g., unit tests without a DB)
  }

  return stored;
}

/**
 * Resolves a canonical `XXXX-XXXX` verification code for a shop back to its signed redemption token.
 * Checks Upstash Redis first, then falls back to RLS-scoped `public.audit_log` via the staff's
 * session client.
 */
export async function lookupRedeemShortCode(
  tenantId: string,
  canonicalCode: string,
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
): Promise<string | null> {
  const redis = getRedisClient();
  if (redis) {
    try {
      const hit = await redis.get<string>(redisKey(tenantId, canonicalCode));
      if (typeof hit === 'string' && hit.length > 0) {
        return hit;
      }
    } catch {
      // Fall back to Postgres audit_log
    }
  }

  try {
    const { data, error } = await supabase
      .from('audit_log')
      .select('detail')
      .eq('tenant_id', tenantId)
      .eq('action', REDEEM_SHORT_CODE_AUDIT_ACTION)
      .eq('target', canonicalCode)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ detail: unknown }>();

    if (error || !data || !data.detail || typeof data.detail !== 'object' || Array.isArray(data.detail)) {
      return null;
    }

    const token = (data.detail as Record<string, unknown>).token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
}

/**
 * Issues a signed redemption token, persists its 8-character short code server-side, and generates
 * a low-density compact QR code (`odc1:XXXX-XXXX`) when persisted (gracefully falling back to the
 * full token QR if persistence is unavailable).
 */
export async function issueCompactRedeemToken(
  customerId: string,
  tenantId: string,
  options: IssueRedeemTokenOptions = {},
): Promise<IssuedRedeemToken> {
  const issued = await issueRedeemToken(customerId, tenantId, options);
  const stored = await storeRedeemShortCode(issued, tenantId);
  if (!stored) {
    return issued;
  }

  const compactQrSvg = await QRCode.toString(formatCompactRedeemQrPayload(issued.displayCode), {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 280,
    color: {
      dark: '#0A0A0A',
      light: '#FFFFFF',
    },
  });

  return {
    ...issued,
    qrSvg: compactQrSvg,
  };
}
