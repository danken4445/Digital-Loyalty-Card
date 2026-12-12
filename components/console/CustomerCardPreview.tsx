'use client';

import Image from 'next/image';
import { useId, useState, type CSSProperties } from 'react';
import { StampGrid } from '@/components/card/StampGrid';
import { FacebookGlyph, InstagramGlyph, TikTokGlyph } from '@/components/card/SocialGlyphs';
import { SocialLinksBar } from '@/components/card/SocialLinksBar';
import {
  cardPaletteVars,
  deriveCardPalette,
  getShopInitials,
  resolveCardTheme,
} from '@/lib/brand/contrast';
import { resolveActiveSocialLinks } from '@/lib/brand/social';
import { BRAND_THEME, SHOP_CONFIG } from '@/lib/config';
import { TENANT_ONE_ID, type TenantBrand } from '@/lib/contracts';
import { calculateStampProgress } from '@/lib/rules/display';

export interface CustomerCardPreviewProps {
  tenantId: string;
  tenantName: string;
  /** The unsaved brand values currently in the editor. */
  brand: TenantBrand;
  rewardThreshold: number;
  rewardLabel?: string;
}

type PreviewView = 'card' | 'first-visit';

const VIEWS: ReadonlyArray<{ id: PreviewView; label: string }> = [
  { id: 'card', label: 'My card' },
  { id: 'first-visit', label: 'First visit' },
];

/**
 * Live, customer's-eye preview of the /card page (it redirects to the shop page at /s/[slug]).
 * Mirrors that page's markup with sample customer data, driven by the unsaved brand values, and
 * renders the real StampGrid so the stamps look exactly as customers see them.
 */
export function CustomerCardPreview({
  tenantId,
  tenantName,
  brand,
  rewardThreshold,
  rewardLabel,
}: CustomerCardPreviewProps) {
  const [view, setView] = useState<PreviewView>('card');
  const [stampOverride, setStampOverride] = useState<number | null>(null);
  const sliderId = useId();

  const isOriginalShop = tenantId === TENANT_ONE_ID;
  const theme = resolveCardTheme(brand);
  const palette = deriveCardPalette(theme);
  const tagline = theme.tagline ?? (isOriginalShop ? SHOP_CONFIG.tagline : null);
  const label = rewardLabel?.trim() || 'Free Coffee';
  const threshold = Math.max(1, rewardThreshold);
  const activeSocialLinks = resolveActiveSocialLinks(
    brand,
    isOriginalShop ? SHOP_CONFIG.instagramHandle : null,
  );

  const stamps = Math.min(threshold, stampOverride ?? Math.min(4, threshold - 1));
  const progress = calculateStampProgress(stamps, threshold);
  const logoSrc = theme.logoUrl ?? (isOriginalShop ? BRAND_THEME.assets.logoCircleDark : null);
  const initials = getShopInitials(tenantName);
  const cardVars = cardPaletteVars(palette);

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Customer screen" className="flex gap-1 border border-neutral-800 bg-black p-1">
        {VIEWS.map((option) => {
          const selected = view === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setView(option.id)}
              className={`flex-1 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-colors ${
                selected ? 'bg-amber-500 text-black' : 'text-neutral-400 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Phone frame: scrolls internally so the whole customer page can be inspected */}
      <div className="mx-auto w-full max-w-[390px] rounded-[2.25rem] border-[6px] border-neutral-800 bg-black shadow-[0_20px_50px_rgba(0,0,0,0.6)]">
        <div
          data-testid="customer-card-preview"
          className="bg-topo-pattern bg-street-grid max-h-[640px] overflow-y-auto rounded-[1.75rem] px-3 py-5"
        >
          {view === 'first-visit' ? (
            <section
              aria-label="Preview: first visit screen"
              className="flex w-full flex-col items-center rounded-3xl border px-5 pb-6 pt-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
              style={
                {
                  ...cardVars,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                } as CSSProperties
              }
            >
              <div
                className="relative mb-2 flex h-20 w-20 shrink-0 items-center justify-center rounded-full border p-1"
                style={{
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                  color: palette.ink,
                }}
              >
                {logoSrc ? (
                  <Image
                    src={logoSrc}
                    alt={`${tenantName} logo`}
                    width={72}
                    height={72}
                    unoptimized
                    className="rounded-full object-contain"
                  />
                ) : (
                  <span
                    aria-label={`${tenantName} initials`}
                    className="font-display text-2xl font-bold uppercase tracking-wider"
                  >
                    {initials}
                  </span>
                )}
              </div>

              <h2
                className="mt-4 font-display text-4xl font-bold uppercase leading-[0.95] tracking-wide"
                style={{ color: palette.ink }}
              >
                Get a loyalty card at {tenantName}
              </h2>

              <div className="mt-3 space-y-1.5">
                <p className="text-base leading-snug" style={{ color: palette.mutedInk }}>
                  No app download. No form. Instant digital stamp card.
                </p>
                <p className="text-base leading-snug" style={{ color: palette.mutedInk }}>
                  Collect {threshold} stamps, get {label}.
                </p>
              </div>

              <div className="mt-6 w-full">
                <span
                  className="flex w-full items-center justify-center rounded-xl border-2 px-6 py-4 font-display text-sm font-black uppercase tracking-widest"
                  style={{
                    backgroundColor: palette.pillActiveBg,
                    borderColor: palette.pillActiveBg,
                    color: palette.pillActiveFg,
                  }}
                >
                  Get my card
                </span>
              </div>

              <SocialLinksBar links={activeSocialLinks} className="mt-4" />
            </section>
          ) : (
            <section
              aria-label="Preview: active loyalty card"
              className="relative w-full rounded-3xl border p-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
              style={
                {
                  ...cardVars,
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                } as CSSProperties
              }
            >
              <header className="flex items-center gap-4">
                <div
                  className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-full border p-0.5"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                    color: palette.ink,
                  }}
                >
                  {logoSrc ? (
                    <Image
                      src={logoSrc}
                      alt={`${tenantName} logo`}
                      width={60}
                      height={60}
                      unoptimized
                      className="rounded-full object-contain"
                    />
                  ) : (
                    <span
                      aria-label={`${tenantName} initials`}
                      className="font-display text-xl font-bold uppercase tracking-wider"
                    >
                      {initials}
                    </span>
                  )}
                </div>

                <div className="min-w-0">
                  <h2
                    className="font-display text-3xl font-bold uppercase leading-none tracking-wide"
                    style={{ color: palette.ink }}
                  >
                    Loyalty card
                  </h2>
                  {tagline && (
                    <p
                      className="mt-1.5 text-sm lowercase first-letter:uppercase"
                      style={{ color: palette.mutedInk }}
                    >
                      {tagline}
                    </p>
                  )}
                  <p className="mt-1 text-xs font-medium" style={{ color: palette.mutedInk }}>
                    Member Since Jan 2026
                  </p>
                </div>
              </header>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span
                  className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: palette.pillActiveBg,
                    color: palette.pillActiveFg,
                  }}
                >
                  ACTIVE WALLET
                </span>
                <span
                  className="rounded-full border px-2.5 py-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: palette.pillSecondaryBg,
                    borderColor: palette.pillSecondaryBorder,
                    color: palette.pillSecondaryFg,
                  }}
                >
                  BACKED UP PASS
                </span>
              </div>

              <div className="mt-5 border-t pt-5" style={{ borderColor: palette.border }}>
                <StampGrid
                  availableStamps={stamps}
                  rewardThreshold={threshold}
                  rewardLabel={label}
                  milestoneStep={isOriginalShop ? undefined : null}
                  stampIcon={theme.stampIcon}
                  palette={palette}
                />
              </div>

              {progress.isRewardReady && (
                <div
                  className="mt-4 rounded-2xl border p-4 text-center text-xs"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.rewardSlotBorder,
                    color: palette.bodyInk,
                  }}
                >
                  <span className="mb-1 block font-semibold uppercase tracking-wider" style={{ color: palette.ink }}>
                    Reward ready
                  </span>
                  <span style={{ color: palette.mutedInk }}>
                    The redeem QR code appears here for the customer to show staff.
                  </span>
                </div>
              )}

              <div className="mt-6 border-t pt-4" style={{ borderColor: palette.border }}>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt style={{ color: palette.mutedInk }}>Card</dt>
                  <dd className="text-right font-semibold tabular-nums" style={{ color: palette.bodyInk }}>
                    Card #A1B2C3D4
                  </dd>
                  <dt style={{ color: palette.mutedInk }}>Member Since</dt>
                  <dd className="text-right tabular-nums" style={{ color: palette.mutedInk }}>
                    Jan 2026
                  </dd>
                  <dt style={{ color: palette.mutedInk }}>Cards Completed</dt>
                  <dd className="text-right font-semibold tabular-nums" style={{ color: palette.bodyInk }}>
                    0 cards
                  </dd>
                  <dt style={{ color: palette.mutedInk }}>Last stamp</dt>
                  <dd className="text-right" style={{ color: palette.mutedInk }}>
                    Today
                  </dd>
                </dl>
              </div>

              {/* Social Follow Perk Preview */}
              {brand.socialRewardEnabled !== false && activeSocialLinks.length > 0 && (
                <div
                  className="mt-5 rounded-2xl border border-dashed p-4 text-center"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  }}
                >
                  <span
                    className="rounded-full px-2.5 py-0.5 font-mono text-[10px] font-black uppercase tracking-widest"
                    style={{
                      backgroundColor: palette.pillActiveBg,
                      color: palette.pillActiveFg,
                    }}
                  >
                    {brand.socialReward?.trim() || 'FREE UPSIZE'} &bull; ONE TIME
                  </span>
                  <p className="mt-2 font-display text-sm font-bold uppercase" style={{ color: palette.bodyInk }}>
                    Follow us, get {(brand.socialReward?.trim() || 'free upsize').toLowerCase()}
                  </p>
                  <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
                    {activeSocialLinks.map((item) => (
                      <span
                        key={item.platform}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: palette.elevatedSurface,
                          borderColor: palette.border,
                          color: palette.bodyInk,
                        }}
                      >
                        {item.platform === 'instagram' && <InstagramGlyph className="h-3 w-3 text-pink-500" />}
                        {item.platform === 'facebook' && <FacebookGlyph className="h-3 w-3 text-blue-500" />}
                        {item.platform === 'tiktok' && <TikTokGlyph className="h-3 w-3 text-cyan-500" />}
                        <span>{item.displayLabel}</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Enabled Social Media Channels Bar */}
              <SocialLinksBar links={activeSocialLinks} className="mt-4" />
            </section>
          )}

          <p className="pt-4 text-center font-mono text-[10px] uppercase tracking-widest text-plug-muted">
            {tenantName} &copy; 2026
          </p>
        </div>
      </div>

      {view === 'card' && (
        <div className="mx-auto flex w-full max-w-[390px] items-center gap-3 text-xs text-neutral-400">
          <label htmlFor={sliderId} className="shrink-0 font-medium">
            Sample stamps
          </label>
          <input
            id={sliderId}
            type="range"
            min={0}
            max={threshold}
            step={1}
            value={stamps}
            onChange={(e) => setStampOverride(Number(e.target.value))}
            className="min-w-0 flex-1 accent-amber-500"
          />
          <span className="w-10 shrink-0 text-right font-mono text-neutral-200">
            {stamps}/{threshold}
          </span>
        </div>
      )}

      {brand.cardArtUrl?.trim() && (
        <p className="mx-auto max-w-[390px] text-[11px] leading-snug text-neutral-500">
          Card art is saved with your brand but customers don&apos;t see it on this screen yet.
        </p>
      )}
    </div>
  );
}
