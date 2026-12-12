import { notFound } from 'next/navigation';
import { MyCardHeader } from '@/components/console/MyCardHeader';
import { StandeeGenerator } from '@/components/console/StandeeGenerator';
import { enforceConsolePageAccess } from '@/lib/console/guard';
import { getTenantBySlug } from '@/lib/tenants/context';

export const dynamic = 'force-dynamic';

interface StandeeSettingsPageProps {
  params: Promise<{ slug: string }>;
}

const DEFAULT_SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || 'https://digital-loyalty-card.danken4445.workers.dev';

/** My Card → Counter standee: generate printable NFC Tap & QR Scan graphics. */
export default async function StandeeSettingsPage({ params }: StandeeSettingsPageProps) {
  const { slug } = await params;
  const { staff } = await enforceConsolePageAccess(slug, 'manager');

  const tenant = await getTenantBySlug(slug);
  if (!tenant) {
    notFound();
  }

  return (
    <div className="space-y-8">
      <MyCardHeader slug={slug} current="standee" />
      <StandeeGenerator
        slug={slug}
        tenantName={tenant.name}
        canManage={staff.role === 'owner' || staff.role === 'manager'}
        initialBrand={tenant.settings.brand ?? {}}
        rewardThreshold={tenant.settings.rewardThreshold}
        rewardLabel={tenant.settings.rewardLabel}
        legacyInstagramHandle={tenant.settings.perks.instagram_follow_upsize?.handle ?? null}
        siteUrl={DEFAULT_SITE_URL}
      />
    </div>
  );
}
