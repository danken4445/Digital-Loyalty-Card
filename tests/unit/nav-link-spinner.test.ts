import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROUTES, TENANT_ONE_ID, TENANT_ONE_SLUG, type StaffSession } from '@/lib/contracts';

const mockUseLinkStatus = vi.fn(() => ({ pending: false }));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('a', { href, ...rest }, children),
  useLinkStatus: () => mockUseLinkStatus(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => ROUTES.staff.root,
}));

(globalThis as unknown as { React: typeof React }).React = React;

import { SubTabs } from '@/components/console/ui';
import { StaffNav } from '@/components/staff/StaffNav';
import { NavLinkSpinner } from '@/components/ui/NavLinkSpinner';

const staffSession: StaffSession = {
  userId: '11111111-1111-4111-8111-111111111111',
  tenantId: TENANT_ONE_ID,
  tenantSlug: TENANT_ONE_SLUG,
  tenantName: 'The Caffeine Plug',
  role: 'owner',
  displayName: 'Maria Santos',
  email: 'maria@example.com',
  memberships: [
    {
      tenantId: TENANT_ONE_ID,
      tenantSlug: TENANT_ONE_SLUG,
      tenantName: 'The Caffeine Plug',
      role: 'owner',
    },
  ],
};

describe('NavLinkSpinner', () => {
  beforeEach(() => {
    mockUseLinkStatus.mockReturnValue({ pending: false });
  });

  it('renders nothing when idle and no fallback is provided', () => {
    const html = renderToStaticMarkup(React.createElement(NavLinkSpinner, {}));
    expect(html).toBe('');
  });

  it('renders fallback content when idle', () => {
    const html = renderToStaticMarkup(
      React.createElement(NavLinkSpinner, {
        fallback: React.createElement('span', null, '→'),
      }),
    );
    expect(html).toContain('→');
    expect(html).not.toContain('animate-spin');
  });

  it('renders an accessible spinner and hides fallback while pending', () => {
    mockUseLinkStatus.mockReturnValue({ pending: true });
    const html = renderToStaticMarkup(
      React.createElement(NavLinkSpinner, {
        className: 'h-4 w-4 text-white',
        label: 'Loading Redeem',
        fallback: React.createElement('span', null, '→'),
      }),
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Loading Redeem"');
    expect(html).toContain('animate-spin');
    expect(html).not.toContain('→');
  });

  it('shows spinners on StaffNav tabs only when navigation is pending', () => {
    const idleHtml = renderToStaticMarkup(
      React.createElement(StaffNav, { staff: staffSession, currentPath: ROUTES.staff.root }),
    );
    expect(idleHtml).not.toContain('animate-spin');

    mockUseLinkStatus.mockReturnValue({ pending: true });
    const pendingHtml = renderToStaticMarkup(
      React.createElement(StaffNav, { staff: staffSession, currentPath: ROUTES.staff.root }),
    );
    expect(pendingHtml).toContain('animate-spin');
    expect(pendingHtml).toContain('aria-label="Loading Redeem"');
    expect(pendingHtml).toContain('aria-label="Loading Add stamp"');
  });

  it('shows spinners on SubTabs only when navigation is pending', () => {
    const tabs = [
      { name: 'Reward', href: ROUTES.staff.settings(TENANT_ONE_SLUG) },
      { name: 'Look & feel', href: ROUTES.staff.cardLook(TENANT_ONE_SLUG) },
    ];

    const idleHtml = renderToStaticMarkup(
      React.createElement(SubTabs, { tabs, current: tabs[0]!.href }),
    );
    expect(idleHtml).not.toContain('animate-spin');

    mockUseLinkStatus.mockReturnValue({ pending: true });
    const pendingHtml = renderToStaticMarkup(
      React.createElement(SubTabs, { tabs, current: tabs[0]!.href }),
    );
    expect(pendingHtml).toContain('animate-spin');
    expect(pendingHtml).toContain('aria-label="Loading Look &amp; feel"');
  });
});
