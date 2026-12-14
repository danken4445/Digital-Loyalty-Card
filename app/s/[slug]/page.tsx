import type { CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';
import { BRAND_THEME, SHOP_CONFIG, STAMP_RULES } from '@/lib/config';
import {
  isStampResultCode,
  ROUTES,
  TENANT_ONE_ID,
  type IssuedRedeemToken,
} from '@/lib/contracts';
import { getCustomerCardState } from '@/lib/auth/customer';
import {
  calculateCardsCompleted,
  calculateStampProgress,
  formatDateTimeInZone,
  formatMemberSince,
  formatTimeZoneAbbreviation,
} from '@/lib/rules/display';
import { issueCompactRedeemToken } from '@/lib/security/redeemShortCode';
import { getTenantSuspendedAt, isSuspendedRedeemExpired } from '@/lib/security/reward-token-helpers';
import { getTenantBySlug } from '@/lib/tenants/context';
import { AddCardPanel } from '@/components/card/AddCardPanel';
import { AddCardCelebrationBanner } from '@/components/card/AddCardCelebrationBanner';
import {
  cardPaletteVars,
  deriveCardPalette,
  getShopInitials,
  resolveCardTheme,
} from '@/lib/brand/contrast';
import { GetCardButton } from '@/components/card/GetCardButton';
import { OnboardingCard } from '@/components/card/OnboardingCard';
import { StripResultParam } from '@/components/card/StripResultParam';
import { StampGrid } from '@/components/card/StampGrid';
import { RedeemRewardPanel } from '@/components/card/RedeemRewardPanel';
import { MilestoneRewardPanel } from '@/components/card/MilestoneRewardPanel';
import { MemberStampQrPanel } from '@/components/card/MemberStampQrPanel';
import { issueMemberStampToken } from '@/lib/security/memberStampToken';
import type { OfflineCardSnapshot } from '@/lib/offline/cardCache';
import { BackupCardPanel } from '@/components/card/BackupCardPanel';
import { InstagramUpsizePanel } from '@/components/card/InstagramUpsizePanel';
import { SocialLinksBar } from '@/components/card/SocialLinksBar';
import { resolveActiveSocialLinks } from '@/lib/brand/social';
import { DeleteCardButton } from '@/components/card/DeleteCardButton';
import { BackToWalletButton } from '@/components/card/BackToWalletButton';
import { PullToRefresh } from '@/components/card/PullToRefresh';

interface ShopPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    r?: string | string[] | undefined;
    result?: string | string[] | undefined;
    deleted?: string | string[] | undefined;
    t?: string | string[] | undefined;
    c?: string | string[] | undefined;
    m?: string | string[] | undefined;
    added?: string | string[] | undefined;
  }>;
}

export default async function ShopPage({ params, searchParams }: ShopPageProps) {
  const { slug } = await params;
  const [tenant, resolvedParams] = await Promise.all([
    getTenantBySlug(slug),
    searchParams,
  ]);
  if (!tenant || tenant.status === 'closed') {
    notFound();
  }

  const { settings } = tenant;
  const rewardThreshold = settings.rewardThreshold;
  const instagramPerk = settings.perks.instagram_follow_upsize;
  const instagramHandle = instagramPerk?.handle;
  const activeSocialLinks = resolveActiveSocialLinks(settings.brand, instagramHandle);
  const socialRewardLabel =
    settings.brand.socialReward?.trim() || instagramPerk?.label || 'Free upsize';
  const isSocialPerkEnabled =
    settings.brand.socialRewardEnabled ?? Boolean(instagramPerk);
  // Milestone reward settings
  const milestoneStep =
    settings.milestoneStep ?? (tenant.id === TENANT_ONE_ID ? STAMP_RULES.milestoneStep : null);
  const milestoneLabel =
    settings.milestoneRewardLabel ?? (tenant.id === TENANT_ONE_ID ? '50% OFF' : null);
  const theme = resolveCardTheme(settings.brand);
  const palette = deriveCardPalette(theme);
  const cardVars = cardPaletteVars(palette);
  const logoSrc = theme.logoUrl ?? (tenant.id === TENANT_ONE_ID ? BRAND_THEME.assets.logoCircleDark : null);
  const shopInitials = getShopInitials(tenant.name);
  const tagline =
    settings.brand.tagline ?? (tenant.id === TENANT_ONE_ID ? SHOP_CONFIG.tagline : undefined);

  const rawResult = resolvedParams?.r ?? resolvedParams?.result;
  const rValue = Array.isArray(rawResult) ? rawResult[0] : rawResult;
  const validResult = typeof rValue === 'string' && isStampResultCode(rValue) ? rValue : null;

  const isDeletedParam = resolvedParams?.deleted === '1';
  const isAddedParam =
    resolvedParams?.added === '1' ||
    (Array.isArray(resolvedParams?.added) && resolvedParams.added[0] === '1');
  const rawTag = Array.isArray(resolvedParams?.t) ? resolvedParams.t[0] : resolvedParams?.t;
  const tagId = typeof rawTag === 'string' && rawTag.trim().length > 0 ? rawTag.trim() : null;
  const rawC = Array.isArray(resolvedParams?.c) ? resolvedParams.c[0] : resolvedParams?.c;
  const cParam = typeof rawC === 'string' && rawC.trim().length > 0 ? rawC.trim() : undefined;
  const rawM = Array.isArray(resolvedParams?.m) ? resolvedParams.m[0] : resolvedParams?.m;
  const mParam = typeof rawM === 'string' && rawM.trim().length > 0 ? rawM.trim() : undefined;

  const cardState = await getCustomerCardState(tenant);

  const isSuspended = tenant.status === 'suspended';
  const suspendedAt =
    (tenant as { suspendedAt?: string | null }).suspendedAt ??
    (isSuspended ? await getTenantSuspendedAt(tenant.id) : null);
  const isExpired = isSuspended && isSuspendedRedeemExpired({ status: tenant.status, suspendedAt });

  // 1. NO-SESSION ONBOARDING VIEW
  if (cardState === null) {
    if (isSuspended) {
      return (
        <OnboardingCard
          pageLabel={`${tenant.name} Digital Loyalty Card (Paused)`}
          title={`${tenant.name} is temporarily paused`}
          shopName={tenant.name}
          originalShop={tenant.id === TENANT_ONE_ID}
          instagramHandle={instagramHandle ?? null}
          socialLinks={activeSocialLinks}
          theme={theme}
          backHref={ROUTES.wallets}
          lines={
            isExpired
              ? ['This shop is temporarily paused and reward redemption has closed.']
              : [
                'This shop is temporarily paused and is not currently issuing new stamp cards.',
                'Existing cardholders can still redeem earned rewards.',
              ]
          }
          notice={
            <div
              role="status"
              aria-live="polite"
              className="banner-enter w-full max-w-[390px] mb-4 rounded-2xl border border-yellow-500/50 bg-yellow-950/20 px-4 py-3 text-sm text-yellow-200 text-center"
            >
              Shop is temporarily paused. Stamping and new cards are unavailable.
            </div>
          }
        >
          <div className="w-full text-center">
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="w-full py-4 px-6 bg-neutral-800 text-neutral-400 font-display font-black text-sm tracking-widest uppercase border-2 border-neutral-700 opacity-50 cursor-not-allowed rounded-xl"
            >
              Shop Paused
            </button>
          </div>
        </OnboardingCard>
      );
    }

    return (
      <OnboardingCard
        pageLabel={`${tenant.name} Digital Loyalty Card`}
        title={`Get a loyalty card at ${tenant.name}`}
        shopName={tenant.name}
        originalShop={tenant.id === TENANT_ONE_ID}
        instagramHandle={instagramHandle ?? null}
        socialLinks={activeSocialLinks}
        theme={theme}
        backHref={ROUTES.wallets}
        lines={[
          'No app download. No form. Instant digital stamp card.',
          `Collect ${rewardThreshold} stamps, get ${settings.rewardLabel}.`,
        ]}
        notice={
          isDeletedParam ? (
            <div
              role="status"
              aria-live="polite"
              className="banner-enter w-full max-w-[390px] mb-4 rounded-2xl border border-plug-border bg-plug-elevated px-4 py-3 text-sm text-neutral-200"
            >
              Your card and all associated data have been permanently erased.
            </div>
          ) : undefined
        }
      >
        <GetCardButton
          mode={tagId ? 'start' : 'card'}
          tagId={tagId}
          mirrorC={cParam}
          mirrorM={mParam}
          returnTo={ROUTES.shop(tenant.slug)}
        />
      </OnboardingCard>
    );
  }

  // 1b. SIGNED IN, NO CARD AT THIS SHOP YET
  if (cardState === 'no-card') {
    return (
      <OnboardingCard
        pageLabel={`${tenant.name} Digital Loyalty Card${isSuspended ? ' (Paused)' : ''}`}
        title={`${tenant.name} loyalty card`}
        shopName={tenant.name}
        originalShop={tenant.id === TENANT_ONE_ID}
        instagramHandle={instagramHandle ?? null}
        socialLinks={activeSocialLinks}
        theme={theme}
        backHref={ROUTES.wallets}
        lines={
          isSuspended
            ? ['This shop is temporarily paused and is not currently issuing new stamp cards.']
            : [`Collect ${rewardThreshold} stamps, get ${settings.rewardLabel}.`]
        }
      >
        <AddCardPanel
          tenantSlug={tenant.slug}
          tenantName={tenant.name}
          rewardLabel={settings.rewardLabel}
          tagId={tagId}
          mirrorC={cParam}
          mirrorM={mParam}
          isSuspended={isSuspended}
        />
      </OnboardingCard>
    );
  }

  // 2. ACTIVE LOYALTY CARD VIEW
  const progress = calculateStampProgress(cardState.availableStamps, rewardThreshold);
  const lastVisitedText = cardState.lastStampedAt
    ? `${formatDateTimeInZone(cardState.lastStampedAt, settings.timezone)} ${formatTimeZoneAbbreviation(settings.timezone, cardState.lastStampedAt)}`
    : null;
  const memberSinceText = formatMemberSince(cardState.createdAt, settings.timezone);
  const cardsCompleted =
    cardState.cardsCompleted ?? calculateCardsCompleted(cardState.totalStamps, rewardThreshold);

  // The newest stamp sits in slot N when the customer holds N stamps. Past the threshold (stacked
  // rewards) the new stamp isn't on the visible grid, so nothing animates.
  const justStampedSlot =
    validResult === 'stamped' &&
      cardState.availableStamps >= 1 &&
      cardState.availableStamps <= progress.rewardThreshold
      ? cardState.availableStamps
      : null;

  const [initialRedeemToken, initialMilestoneToken, memberStampToken] = await Promise.all([
    progress.isRewardReady && !isExpired
      ? issueCompactRedeemToken(cardState.customerId, tenant.id).catch(() => null)
      : Promise.resolve<IssuedRedeemToken | null>(null),
    cardState.milestoneReward?.isEligible && !isExpired
      ? issueCompactRedeemToken(cardState.customerId, tenant.id, {
          kind: 'milestone-reward',
          cycleIndex: cardState.milestoneReward.cycleIndex,
        }).catch(() => null)
      : Promise.resolve<IssuedRedeemToken | null>(null),
    issueMemberStampToken(cardState.customerId, tenant.id).catch(() => null),
  ]);

  const offlineCardSnapshot: OfflineCardSnapshot | null = memberStampToken
    ? {
        customerId: cardState.customerId,
        tenantId: tenant.id,
        tenantSlug: tenant.slug,
        tenantName: tenant.name,
        displayName: cardState.displayName ?? null,
        availableStamps: cardState.availableStamps,
        rewardThreshold,
        rewardLabel: settings.rewardLabel,
        memberToken: memberStampToken.token,
        displayCode: memberStampToken.displayCode,
        qrSvg: memberStampToken.qrSvg,
        updatedAtIso: new Date().toISOString(),
      }
    : null;

  return (
    <main
      aria-label={`${tenant.name} Loyalty Card`}
      className="min-h-dvh w-full bg-topo-pattern bg-street-grid flex flex-col items-center justify-between px-4 py-6 sm:py-10"
    >
      {/* Pull to refresh for PWAs */}
      <PullToRefresh />

      {/* Back to Wallets Button */}
      <BackToWalletButton />

      {/* Celebratory moment when card was just added (?added=1) */}
      {isAddedParam && <AddCardCelebrationBanner />}

      {/* Suspended Shop Banner */}
      {isSuspended && (
        <div
          role="status"
          aria-live="polite"
          className="w-full max-w-[390px] mb-4 rounded-2xl border border-yellow-500/50 bg-yellow-950/30 px-4 py-3 text-xs text-yellow-200 text-center"
        >
          <span className="font-semibold uppercase tracking-wider block mb-0.5">Paused Shop</span>
          Stamping is temporarily paused for this shop.
          {!isExpired && ' Rewards may still be redeemed within the 30-day grace period.'}
        </div>
      )}

      {/* Status message from the last tap (?r=), stripped from the URL after display */}
      <div className="w-full max-w-[390px] flex flex-col items-center">
        {validResult && <StripResultParam result={validResult} />}
      </div>

      {/* The card itself. On a fresh stamp it nudges down as the stamp lands (card-impact). */}
      <section
        aria-label="Active Loyalty Card Container"
        className={`w-full max-w-[390px] rounded-3xl p-5 sm:p-6 shadow-[0_24px_60px_rgba(0,0,0,0.8)] backdrop-blur-md relative ${
          justStampedSlot !== null ? 'card-impact' : ''
        }`}
        style={
          {
            ...cardVars,
            backgroundColor: palette.bg,
            borderColor: palette.border,
            borderWidth: 1,
            borderStyle: 'solid',
          } as CSSProperties
        }
      >
        {/* Header mirrors the printed card: shop logo or initials on the left, headline on the right */}
        <header className="flex items-center gap-4">
          <div
            className="relative flex w-16 h-16 shrink-0 items-center justify-center rounded-full p-0.5 border"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.ink,
            }}
          >
            {logoSrc ? (
              <Image
                src={logoSrc}
                alt={`${tenant.name} logo`}
                width={60}
                height={60}
                priority
                unoptimized
                className="rounded-full object-contain"
              />
            ) : (
              <span
                aria-label={`${tenant.name} initials`}
                className="font-display text-xl font-bold uppercase tracking-wider"
              >
                {shopInitials}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <h1
              className="font-display text-3xl font-bold uppercase leading-none tracking-wide"
              style={{ color: palette.ink }}
            >
              <span className="sr-only">{tenant.name} </span>Loyalty card
            </h1>
            {tagline && (
              <p
                className="text-sm mt-1.5 lowercase first-letter:uppercase"
                style={{ color: palette.mutedInk }}
              >
                {tagline}
              </p>
            )}
            <p
              className="text-xs mt-1 font-medium flex items-center gap-1.5 flex-wrap"
              style={{ color: palette.mutedInk }}
            >
              {cardState.displayName ? (
                <>
                  <span className="font-semibold" style={{ color: palette.bodyInk }}>
                    {cardState.displayName}
                  </span>
                  <span aria-hidden="true">&bull;</span>
                </>
              ) : null}
              <span>Member Since {memberSinceText}</span>
            </p>
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2 mt-4">
          <span
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full"
            style={{
              backgroundColor: palette.pillActiveBg,
              color: palette.pillActiveFg,
            }}
          >
            ACTIVE WALLET
          </span>
          <span
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full border"
            style={{
              backgroundColor: palette.pillSecondaryBg,
              borderColor: palette.pillSecondaryBorder,
              color: palette.pillSecondaryFg,
            }}
          >
            {cardState.isAnonymous ? 'ANONYMOUS PASS' : 'BACKED UP PASS'}
          </span>
          <span
            data-testid="card-completion-badge"
            className="text-[11px] font-semibold px-2.5 py-1 rounded-full border flex items-center gap-1.5"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border,
              color: palette.bodyInk,
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>
              {cardsCompleted} {cardsCompleted === 1 ? 'CARD COMPLETED' : 'CARDS COMPLETED'}
            </span>
          </span>
        </div>

        {cardState.isAnonymous && (
          <div
            role="status"
            data-testid="unbacked-account-warning"
            className="mt-4 rounded-2xl border px-4 py-3 text-xs"
            style={{
              backgroundColor: palette.warningBg,
              borderColor: palette.warningBorder,
              color: palette.warningMutedFg,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-semibold" style={{ color: palette.warningFg }}>
                  Card not backed up
                </p>
                <p className="leading-relaxed" style={{ color: palette.warningMutedFg }}>
                  Your stamps are saved only on this browser. Link Google or Email so you don&apos;t lose them if you clear browser data or switch phones.
                </p>
              </div>
              <a
                href="#backup-card"
                className="shrink-0 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider transition-opacity hover:opacity-80"
                style={{
                  borderColor: palette.warningBorder,
                  color: palette.warningFg,
                }}
              >
                Back up now
              </a>
            </div>
          </div>
        )}

        {/* Card Completion Counter Strip */}
        <div
          data-testid="card-completion-counter"
          aria-label={`Card Completion Counter: ${cardsCompleted} completed`}
          className="mt-4 flex items-center justify-between rounded-2xl border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            color: palette.mutedInk,
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full"
              style={{
                backgroundColor: palette.elevatedSurface,
                color: palette.ink,
              }}
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
            </span>
            <span className="font-medium" style={{ color: palette.bodyInk }}>
              Card Completion Counter
            </span>
          </div>
          <span className="font-mono font-bold text-sm tabular-nums" style={{ color: palette.ink }}>
            {cardsCompleted} {cardsCompleted === 1 ? 'Card' : 'Cards'}
          </span>
        </div>

        <div className="mt-5 pt-5 border-t" style={{ borderColor: palette.border }}>
          <StampGrid
            availableStamps={cardState.availableStamps}
            justStampedSlot={justStampedSlot}
            rewardThreshold={rewardThreshold}
            rewardLabel={settings.rewardLabel}
            milestoneStep={milestoneStep}
            milestoneLabel={milestoneLabel}
            stampIcon={theme.stampIcon}
            palette={palette}
          />

          {/* Offline / Member Stamp QR Code Panel */}
          {offlineCardSnapshot && (
            <MemberStampQrPanel snapshot={offlineCardSnapshot} />
          )}
        </div>

        {/* Milestone Reward Panel (when milestone is eligible or claimed) */}
        {cardState.milestoneReward && (
          <MilestoneRewardPanel
            tenantSlug={tenant.slug}
            step={cardState.milestoneReward.step}
            label={cardState.milestoneReward.label}
            isEligible={cardState.milestoneReward.isEligible}
            isClaimed={cardState.milestoneReward.isClaimed}
            initialToken={initialMilestoneToken}
          />
        )}

        {/* Reward Redemption Panel (when reward is ready and token issued) */}
        {initialRedeemToken && (
          <RedeemRewardPanel
            initialToken={initialRedeemToken}
            availableStamps={cardState.availableStamps}
            tenantSlug={tenant.slug}
            rewardLabel={settings.rewardLabel}
          />
        )}

        {/* Expired Redemption Notice for Suspended Shop */}
        {progress.isRewardReady && isExpired && (
          <div
            data-testid="redemption-closed-notice"
            role="status"
            aria-live="polite"
            className="mt-4 rounded-2xl border border-red-500/50 bg-red-950/80 p-4 text-xs text-red-100 text-center"
          >
            <span className="font-semibold block mb-1">Redemption period closed</span>
            Reward redemption for this shop has closed. The 30-day redemption window has expired.
          </div>
        )}

        {/* One-time Social Media follow perk, only for shops that offer it */}
        {isSocialPerkEnabled && activeSocialLinks.length > 0 && cardState.instagramUpsizeClaimed !== undefined && (
          <InstagramUpsizePanel
            claimed={cardState.instagramUpsizeClaimed}
            tenantSlug={tenant.slug}
            handle={instagramHandle}
            perkLabel={socialRewardLabel}
            socialLinks={activeSocialLinks}
          />
        )}

        {/* Customer Backup, Consent & Recovery Section */}
        <BackupCardPanel
          customerId={cardState.customerId}
          isAnonymous={cardState.isAnonymous}
          email={cardState.email}
          displayName={cardState.displayName}
          availableStamps={cardState.availableStamps}
        />

        {/* Card Metadata & Lifetime Stats Section */}
        <div className="mt-6 pt-4 border-t" style={{ borderColor: palette.border }}>
          {/* Card facts as a definition list: label on the left, value on the right */}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
            <dt style={{ color: palette.mutedInk }}>Card</dt>
            <dd className="text-right tabular-nums">
              {cardState.displayName ? (
                <div className="inline-flex items-center gap-1.5">
                  <span className="font-semibold tracking-tight" style={{ color: palette.bodyInk }}>
                    {cardState.displayName}
                  </span>
                  <span className="font-mono text-xs font-normal" style={{ color: palette.mutedInk }}>
                    (#{cardState.customerId.slice(0, 8).toUpperCase()})
                  </span>
                </div>
              ) : (
                <span className="font-semibold" style={{ color: palette.bodyInk }}>
                  Card #{cardState.customerId.slice(0, 8).toUpperCase()}
                </span>
              )}
            </dd>
            <dt style={{ color: palette.mutedInk }}>Member Since</dt>
            <dd className="text-right tabular-nums" style={{ color: palette.mutedInk }}>
              {memberSinceText}
            </dd>
            <dt style={{ color: palette.mutedInk }}>Cards Completed</dt>
            <dd className="text-right font-semibold tabular-nums" style={{ color: palette.bodyInk }}>
              {cardsCompleted} {cardsCompleted === 1 ? 'card' : 'cards'}
            </dd>
            <dt style={{ color: palette.mutedInk }}>History</dt>
            <dd className="text-right tabular-nums" style={{ color: palette.mutedInk }}>
              Total Earned: {cardState.totalStamps} &bull; Redeemed: {cardState.stampsRedeemed}
            </dd>
            <dt style={{ color: palette.mutedInk }}>Last stamp</dt>
            <dd className="text-right" style={{ color: palette.mutedInk }}>
              {lastVisitedText ?? 'First visit pending'}
            </dd>
          </dl>

          {/* Enabled Social Media Channels */}
          <SocialLinksBar links={activeSocialLinks} />

          {/* Privacy & Self-Service Data Deletion Controls */}
          <div
            className="mt-3 pt-3 border-t w-full flex flex-col items-center gap-2"
            style={{ borderColor: palette.border }}
          >
            <Link
              href={ROUTES.privacy}
              className="min-h-11 inline-flex items-center text-sm transition-opacity hover:opacity-80 underline-offset-4 hover:underline rounded px-2"
              style={{ color: palette.mutedInk }}
            >
              Privacy &amp; Data Rights (RA 10173)
            </Link>

            <DeleteCardButton
              customerId={cardState.customerId}
              variant="compact"
              scope="card"
              tenantSlug={tenant.slug}
              tenantName={tenant.name}
            />
          </div>
        </div>
      </section>

      {/* Streetwear Footer Note */}
      <footer className="w-full max-w-[390px] text-center text-[10px] font-mono tracking-widest text-plug-muted uppercase pt-4">
        <span>{tenant.name} &copy; 2026</span>
      </footer>
    </main>
  );
}
