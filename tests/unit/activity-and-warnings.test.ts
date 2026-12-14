import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ROUTES,
  TENANT_ONE_ID,
  TENANT_ONE_SLUG,
  type ActivityAnomalyFlag,
  type RedemptionRow,
  type StaffSession,
  type StampRow,
} from '@/lib/contracts';

process.env.NEXT_PUBLIC_SITE_URL = 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

const mockRpc = vi.fn();
const mockRequireStaffSession = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => ROUTES.staff.activity,
}));
vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: vi.fn(() => ({
    rpc: mockRpc,
  })),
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
vi.mock('@/lib/auth/staff', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/staff')>();
  return {
    ...actual,
    requireStaffSession: (...args: unknown[]) => mockRequireStaffSession(...args),
  };
});

(globalThis as any).React = React;

import { POST as clearActivityWarningsPost } from '@/app/api/staff/activity/clear/route';
import {
  ACTIVITY_WARNINGS_CLEARED_ACTION,
  filterActivityAfterClear,
} from '@/lib/auth/staff';
import { ActivityAnomaliesSection } from '@/components/staff/ActivityAnomaliesSection';
import {
  ActivityTablesClient,
  filterRedemptions,
  filterStamps,
  isWithinDateRange,
  paginateRows,
} from '@/components/staff/ActivityTablesClient';
import { StaffNav } from '@/components/staff/StaffNav';
import { BackupCardPanel } from '@/components/card/BackupCardPanel';
import { WalletBackupModal } from '@/components/wallet/WalletBackupModal';

const sampleStamps: StampRow[] = [
  {
    id: 's-1',
    customer_id: '550e8400-e29b-41d4-a716-446655440000',
    tag_id: 'tag-counter',
    source: 'nfc',
    staff_id: null,
    reason: null,
    created_at: '2026-12-12T08:00:00.000Z',
  },
  {
    id: 's-2',
    customer_id: '660e8400-e29b-41d4-a716-446655440001',
    tag_id: null,
    source: 'manual',
    staff_id: '99999999-9999-4999-8999-999999999999',
    reason: 'Customer offline / no signal',
    created_at: '2026-12-08T08:00:00.000Z',
  },
  {
    id: 's-3',
    customer_id: '770e8400-e29b-41d4-a716-446655440002',
    tag_id: 'tag-patio',
    source: 'nfc',
    staff_id: null,
    reason: null,
    created_at: '2026-11-01T08:00:00.000Z',
  },
];

const sampleRedemptions: RedemptionRow[] = [
  {
    id: 'r-1',
    customer_id: '550e8400-e29b-41d4-a716-446655440000',
    stamps_used: 10,
    staff_id: '99999999-9999-4999-8999-999999999999',
    created_at: '2026-12-12T09:00:00.000Z',
  },
  {
    id: 'r-2',
    customer_id: '660e8400-e29b-41d4-a716-446655440001',
    stamps_used: 10,
    staff_id: '88888888-8888-4888-8888-888888888888',
    created_at: '2026-11-01T09:00:00.000Z',
  },
];

const staffSession: StaffSession = {
  userId: '99999999-9999-4999-8999-999999999999',
  email: 'owner@test.local',
  displayName: 'Owner',
  role: 'owner',
  active: true,
  tenantId: TENANT_ONE_ID,
  tenantSlug: TENANT_ONE_SLUG,
  tenantName: 'Test Shop',
  memberships: [
    {
      tenantId: TENANT_ONE_ID,
      tenantSlug: TENANT_ONE_SLUG,
      tenantName: 'Test Shop',
      role: 'owner',
    },
  ],
};

describe('Activity tables filters, pagination, and warning badges', () => {
  it('filters stamps by source, search query, and date range', () => {
    const now = new Date('2026-12-12T12:00:00.000Z');
    const tagLabels = { 'tag-counter': 'Front Counter' };

    expect(
      filterStamps(sampleStamps, {
        query: '',
        source: 'manual',
        dateRange: 'all',
        tagLabels,
        timezone: 'Asia/Manila',
        now,
      }).map((s) => s.id),
    ).toEqual(['s-2']);

    expect(
      filterStamps(sampleStamps, {
        query: 'front counter',
        source: 'all',
        dateRange: 'all',
        tagLabels,
        timezone: 'Asia/Manila',
        now,
      }).map((s) => s.id),
    ).toEqual(['s-1']);

    expect(
      filterStamps(sampleStamps, {
        query: '#660e8400',
        source: 'all',
        dateRange: '7d',
        tagLabels,
        timezone: 'Asia/Manila',
        now,
      }).map((s) => s.id),
    ).toEqual(['s-2']);

    expect(isWithinDateRange('2026-12-12T08:00:00.000Z', 'today', 'Asia/Manila', now)).toBe(true);
    expect(isWithinDateRange('2026-12-08T08:00:00.000Z', 'today', 'Asia/Manila', now)).toBe(false);
    expect(isWithinDateRange('2026-11-01T08:00:00.000Z', '30d', 'Asia/Manila', now)).toBe(false);
  });

  it('filters redemptions by query and date range and paginates rows cleanly', () => {
    const now = new Date('2026-12-12T12:00:00.000Z');
    expect(
      filterRedemptions(sampleRedemptions, {
        query: '550e8400',
        dateRange: 'today',
        timezone: 'Asia/Manila',
        now,
      }).map((r) => r.id),
    ).toEqual(['r-1']);

    const many = Array.from({ length: 23 }, (_, i) => i + 1);
    const page2 = paginateRows(many, 2, 10);
    expect(page2.items).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(page2.totalPages).toBe(3);
    expect(page2.startIndex).toBe(11);
    expect(page2.endIndex).toBe(20);

    const clamped = paginateRows(many, 99, 10);
    expect(clamped.currentPage).toBe(3);
    expect(clamped.items).toEqual([21, 22, 23]);
  });

  it('renders ActivityTablesClient with filter inputs and pagination controls', () => {
    const html = renderToStaticMarkup(
      React.createElement(ActivityTablesClient, {
        stamps: sampleStamps,
        redemptions: sampleRedemptions,
        tagLabels: { 'tag-counter': 'Front Counter' },
        timezone: 'Asia/Manila',
      }),
    );

    expect(html).toContain('Latest stamps');
    expect(html).toContain('Latest rewards given');
    expect(html).toContain('aria-label="Filter stamps"');
    expect(html).toContain('aria-label="Filter stamps by source"');
    expect(html).toContain('aria-label="Filter stamps by date range"');
    expect(html).toContain('aria-label="Stamps per page"');
    expect(html).toContain('aria-label="Filter rewards"');
    expect(html).toContain('Showing 1–3 of 3');
    expect(html).toContain('Page 1 of 1');
  });

  it('renders activity warning badge on StaffNav only when activityWarningCount > 0', () => {
    const withWarnings = renderToStaticMarkup(
      React.createElement(StaffNav, {
        staff: staffSession,
        currentPath: ROUTES.staff.root,
        activityWarningCount: 4,
      }),
    );
    expect(withWarnings).toContain('data-testid="activity-warning-badge"');
    expect(withWarnings).toContain('4 activity warnings');

    const withoutWarnings = renderToStaticMarkup(
      React.createElement(StaffNav, {
        staff: staffSession,
        currentPath: ROUTES.staff.root,
        activityWarningCount: 0,
      }),
    );
    expect(withoutWarnings).not.toContain('data-testid="activity-warning-badge"');
  });

  it('exposes anchor targets #backup-card and #wallet-backup for unbacked warning jump links', () => {
    const cardBackupHtml = renderToStaticMarkup(
      React.createElement(BackupCardPanel, {
        customerId: '11111111-1111-4111-8111-111111111111',
        isAnonymous: true,
        availableStamps: 2,
      }),
    );
    expect(cardBackupHtml).toContain('id="backup-card"');

    const walletBackupHtml = renderToStaticMarkup(
      React.createElement(WalletBackupModal, {
        customerId: '11111111-1111-4111-8111-111111111111',
        isAnonymous: true,
        totalCards: 1,
      }),
    );
    expect(walletBackupHtml).toContain('id="wallet-backup"');
  });
});

describe('Activity warnings clear button and endpoint', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRpc.mockResolvedValue({ data: 'audit-id-1', error: null });
    mockRequireStaffSession.mockResolvedValue({
      authorized: true,
      staff: staffSession,
    });
  });

  it('renders Clear all button when warnings exist and hides it when all clear', () => {
    const sampleFlags: ActivityAnomalyFlag[] = [
      {
        id: 'tag-vol-1',
        severity: 'high',
        category: 'high-tag-volume',
        title: 'High NFC Tag Volume / Rapid Taps',
        description: 'Tag recorded 24 recent stamps.',
        targetId: 'tcp_tag_b5grv1c0',
      },
    ];

    const withFlagsHtml = renderToStaticMarkup(
      React.createElement(ActivityAnomaliesSection, { initialAnomalies: sampleFlags }),
    );
    expect(withFlagsHtml).toContain('Clear all');
    expect(withFlagsHtml).toContain('1 to look at');

    const emptyHtml = renderToStaticMarkup(
      React.createElement(ActivityAnomaliesSection, { initialAnomalies: [] }),
    );
    expect(emptyHtml).not.toContain('Clear all');
    expect(emptyHtml).toContain('All clear');
  });

  it('filters out pre-clear stamps, redemptions, and audit logs while preserving post-clear items', () => {
    const filtered = filterActivityAfterClear(
      {
        stamps: sampleStamps,
        redemptions: sampleRedemptions,
        auditLogs: [
          {
            id: 'a-old',
            actor: null,
            action: 'stamp_rejected_cooldown',
            target: 'cust-1',
            detail: null,
            created_at: '2026-12-08T08:00:00.000Z',
          },
          {
            id: 'a-new',
            actor: null,
            action: 'stamp_rejected_cooldown',
            target: 'cust-1',
            detail: null,
            created_at: '2026-12-12T10:00:00.000Z',
          },
        ],
      },
      '2026-12-10T00:00:00.000Z',
    );

    expect(filtered.stamps.map((s) => s.id)).toEqual(['s-1']);
    expect(filtered.redemptions.map((r) => r.id)).toEqual(['r-1']);
    expect(filtered.auditLogs.map((a) => a.id)).toEqual(['a-new']);
  });

  it('POST /api/staff/activity/clear enforces CSRF and auth, and logs tenant-scoped clear event', async () => {
    const crossOrigin = await clearActivityWarningsPost(
      new Request('http://localhost:3000/api/staff/activity/clear', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
      }),
    );
    expect(crossOrigin.status).toBe(403);

    mockRequireStaffSession.mockResolvedValueOnce({
      authorized: false,
      reason: 'unauthenticated',
    });
    const unauth = await clearActivityWarningsPost(
      new Request('http://localhost:3000/api/staff/activity/clear', {
        method: 'POST',
        headers: { origin: 'http://localhost:3000' },
      }),
    );
    expect(unauth.status).toBe(401);

    const okRes = await clearActivityWarningsPost(
      new Request('http://localhost:3000/api/staff/activity/clear', {
        method: 'POST',
        headers: { origin: 'http://localhost:3000' },
      }),
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get('Cache-Control')).toContain('no-store');
    const body = await okRes.json();
    expect(body.ok).toBe(true);
    expect(typeof body.data.clearedAt).toBe('string');
    expect(mockRpc).toHaveBeenCalledWith(
      'log_audit_event',
      expect.objectContaining({
        p_tenant: TENANT_ONE_ID,
        p_actor: staffSession.userId,
        p_action: ACTIVITY_WARNINGS_CLEARED_ACTION,
      }),
    );
  });
});
