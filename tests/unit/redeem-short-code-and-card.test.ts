import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TENANT_ONE_ID, TENANT_ONE_SLUG, type TenantContext } from '@/lib/contracts';

const TEST_SECRET = 'd'.repeat(32);
process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.TURNSTILE_SECRET_KEY = '1x0000000000000000000000000000000AA';
process.env.REDEEM_TOKEN_SECRET = TEST_SECRET;

vi.mock('server-only', () => ({}));

const mockAdminRpc = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    rpc: mockAdminRpc,
  })),
}));

let tableHandlers: Record<string, { maybeSingle?: unknown; list?: unknown }> = {};

function makeServerQuery(table: string) {
  const query: Record<string, unknown> = {};
  query.select = vi.fn(() => query);
  query.eq = vi.fn(() => query);
  query.gte = vi.fn(() => query);
  query.lte = vi.fn(() => query);
  query.order = vi.fn(() => query);
  query.limit = vi.fn(() => query);
  query.maybeSingle = vi.fn(async () => ({
    data: tableHandlers[table]?.maybeSingle ?? null,
    error: null,
  }));
  query.then = (onResolve: (val: unknown) => unknown, onReject: (err: unknown) => unknown) =>
    Promise.resolve({ data: tableHandlers[table]?.list ?? [], error: null }).then(
      onResolve,
      onReject,
    );
  return query;
}

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: vi.fn(async () => ({
    from: vi.fn((table: string) => makeServerQuery(table)),
  })),
}));

vi.mock('@/lib/auth/staff', () => ({
  requireStaffSession: vi.fn(),
}));

vi.mock('@/lib/tenants/context', () => ({
  getTenantById: vi.fn(),
  getTenantBySlug: vi.fn(),
}));

vi.mock('@/lib/security/ratelimit', () => ({
  getClientIp: () => '127.0.0.1',
  checkPublicEndpointRateLimit: vi.fn().mockResolvedValue({
    allowed: true,
    limit: 30,
    remaining: 29,
    resetMs: 60_000,
  }),
}));

import { POST as staffRedeemPost } from '@/app/api/staff/redeem/route';
import { requireStaffSession } from '@/lib/auth/staff';
import {
  REDEEM_SHORT_CODE_AUDIT_ACTION,
  formatCompactRedeemQrPayload,
  issueCompactRedeemToken,
  parseRedeemShortCodeInput,
} from '@/lib/security/redeemShortCode';
import { issueRedeemToken } from '@/lib/security/redeemToken';
import { getTenantById } from '@/lib/tenants/context';

const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222';
const STAFF_ID = '99999999-9999-4999-8999-999999999999';

const TEST_TENANT: TenantContext = {
  id: TENANT_ONE_ID,
  slug: TENANT_ONE_SLUG,
  name: 'Test Shop',
  status: 'active',
  settings: {
    cooldownMinutes: 30,
    dailyCap: 2,
    rewardThreshold: 10,
    tagThrottleSeconds: 5,
    timezone: 'Asia/Manila',
    currency: 'PHP',
    rewardLabel: 'FREE COFFEE',
    milestoneStep: 5,
    milestoneRewardLabel: '50% OFF',
    brand: {},
    perks: {
      instagram_follow_upsize: { label: 'Free upsize', handle: '@testshop' },
    },
  },
};

describe('Redeem short code, compact QR, and Card Number fallback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    tableHandlers = {};
    mockAdminRpc.mockResolvedValue({ data: 'ok', error: null });
    vi.mocked(requireStaffSession).mockResolvedValue({
      authorized: true,
      staff: {
        userId: STAFF_ID,
        email: 'barista@test.local',
        displayName: 'Barista',
        role: 'staff',
        active: true,
        tenantId: TENANT_ONE_ID,
        tenantSlug: TENANT_ONE_SLUG,
        tenantName: 'Test Shop',
        memberships: [],
      },
    });
    vi.mocked(getTenantById).mockResolvedValue(TEST_TENANT);
  });

  it('parses human-typed short codes and compact odc1: QR payloads cleanly', () => {
    expect(parseRedeemShortCodeInput('NQYJ-UVGV')).toBe('NQYJ-UVGV');
    expect(parseRedeemShortCodeInput('nqyj uvgv')).toBe('NQYJ-UVGV');
    expect(parseRedeemShortCodeInput('nqyjuvgv')).toBe('NQYJ-UVGV');
    expect(parseRedeemShortCodeInput('odc1:NQYJ-UVGV')).toBe('NQYJ-UVGV');
    expect(parseRedeemShortCodeInput('ODC1:nqyjuvgv')).toBe('NQYJ-UVGV');
    expect(parseRedeemShortCodeInput('tcp2.payload.signature')).toBeNull();
    expect(parseRedeemShortCodeInput('0000-1111')).toBeNull();
    expect(formatCompactRedeemQrPayload('NQYJ-UVGV')).toBe('odc1:NQYJ-UVGV');
  });

  it('issueCompactRedeemToken stores short code and produces a lower-density SVG QR than raw token', async () => {
    const rawIssued = await issueRedeemToken(CUSTOMER_ID, TENANT_ONE_ID, {
      secretOverride: TEST_SECRET,
      nonceOverride: 'nonce_compare_1234',
    });
    const compactIssued = await issueCompactRedeemToken(CUSTOMER_ID, TENANT_ONE_ID, {
      secretOverride: TEST_SECRET,
      nonceOverride: 'nonce_compare_1234',
    });

    expect(mockAdminRpc).toHaveBeenCalledWith(
      'log_audit_event',
      expect.objectContaining({
        p_tenant: TENANT_ONE_ID,
        p_actor: CUSTOMER_ID,
        p_action: REDEEM_SHORT_CODE_AUDIT_ACTION,
        p_target: compactIssued.displayCode,
      }),
    );
    expect(compactIssued.qrSvg).toContain('<svg');
    expect(compactIssued.qrSvg.length).toBeLessThan(rawIssued.qrSvg.length);
  });

  it('POST /api/staff/redeem resolves short code (NQYJ-UVGV) and compact QR (odc1:...) on preview', async () => {
    const issued = await issueRedeemToken(CUSTOMER_ID, TENANT_ONE_ID, {
      secretOverride: TEST_SECRET,
    });

    // First audit_log query is short-code lookup; second is nonce-used check
    let auditCallCount = 0;
    const { createSupabaseServerClient } = await import('@/lib/supabase/server');
    vi.mocked(createSupabaseServerClient).mockResolvedValueOnce({
      from: vi.fn((table: string) => {
        if (table === 'audit_log') {
          auditCallCount += 1;
          const result =
            auditCallCount === 1
              ? { data: { detail: { token: issued.token } }, error: null }
              : { data: null, error: null };
          const q: Record<string, unknown> = {};
          q.select = vi.fn(() => q);
          q.eq = vi.fn(() => q);
          q.order = vi.fn(() => q);
          q.limit = vi.fn(() => q);
          q.maybeSingle = vi.fn(async () => result);
          return q;
        }
        return makeServerQuery(table);
      }),
    } as never);

    tableHandlers['card_balances'] = {
      maybeSingle: { total_stamps: 10, stamps_redeemed: 0, available_stamps: 10 },
    };

    const req = new Request('http://localhost:3000/api/staff/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
      body: JSON.stringify({
        action: 'preview',
        token: issued.displayCode.toLowerCase().replace('-', ''),
      }),
    });

    const res = await staffRedeemPost(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.data.mode).toBe('preview');
    expect(body.data.customerId).toBe(CUSTOMER_ID);
    expect(body.data.displayCode).toBe(issued.displayCode);
    expect(body.data.canRedeem).toBe(true);
  });

  it('POST /api/staff/redeem supports Card Number fallback preview and confirm', async () => {
    tableHandlers['customer_cards'] = { list: [{ customer_id: CUSTOMER_ID }] };
    tableHandlers['card_balances'] = {
      maybeSingle: { total_stamps: 15, stamps_redeemed: 0, available_stamps: 15 },
    };
    tableHandlers['perk_claims'] = { maybeSingle: null };
    tableHandlers['milestone_claims'] = { maybeSingle: null };

    const previewRes = await staffRedeemPost(
      new Request('http://localhost:3000/api/staff/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ action: 'preview', cardNumber: '#22222222' }),
      }),
    );
    expect(previewRes.status).toBe(200);
    const previewBody = await previewRes.json();
    expect(previewBody.ok).toBe(true);
    expect(previewBody.data.viaCardNumber).toBe(true);
    expect(previewBody.data.canRedeem).toBe(true);
    expect(previewBody.data.eligibleKinds).toEqual([
      'free-coffee',
      'milestone-reward',
      'instagram-upsize',
    ]);

    mockAdminRpc.mockResolvedValueOnce({ data: 'redeemed', error: null });
    mockAdminRpc.mockResolvedValueOnce({ data: 'audit-manual-1', error: null });
    tableHandlers['card_balances'] = { maybeSingle: { available_stamps: 5 } };

    const confirmRes = await staffRedeemPost(
      new Request('http://localhost:3000/api/staff/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({
          action: 'confirm',
          cardNumber: '22222222',
          rewardKind: 'free-coffee',
        }),
      }),
    );
    expect(confirmRes.status).toBe(200);
    const confirmBody = await confirmRes.json();
    expect(confirmBody.ok).toBe(true);
    expect(confirmBody.data.result).toBe('redeemed');
    expect(confirmBody.data.availableStampsAfter).toBe(5);
    expect(mockAdminRpc).toHaveBeenCalledWith(
      'redeem_card_reward',
      expect.objectContaining({
        p_actor: STAFF_ID,
        p_tenant: TENANT_ONE_ID,
        p_customer: CUSTOMER_ID,
      }),
    );
    expect(mockAdminRpc).toHaveBeenCalledWith(
      'log_audit_event',
      expect.objectContaining({
        p_action: 'manual_card_number_redeem',
        p_target: CUSTOMER_ID,
      }),
    );
  });
});
