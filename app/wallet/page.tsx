import Link from 'next/link';
import { OdysseyLogo } from '@/components/brand/OdysseyLogo';
import { COLORS } from '@/lib/brand/odyssey/brandTokens';
import { colourwayForBackground } from '@/lib/brand/odyssey/contrast';
import { PLATFORM_CONFIG } from '@/lib/config';
import { listWalletCards } from '@/lib/auth/customer';
import { isStampResultCode, ROUTES } from '@/lib/contracts';
import { getVerifiedUser } from '@/lib/supabase/server';
import { StripResultParam } from '@/components/card/StripResultParam';
import { DeleteCardButton } from '@/components/card/DeleteCardButton';
import { WalletCardStack } from '@/components/wallet/WalletCardStack';
import { WalletBackupModal } from '@/components/wallet/WalletBackupModal';

const WALLET_LOGO_COLOURWAY = colourwayForBackground(COLORS.navy).colourway;

function WalletBrandEmblem() {
  return (
    <div className="mb-5 flex items-center justify-center rounded-2xl border border-white/10 bg-odyssey-navy px-8 py-6">
      <OdysseyLogo
        layout="stacked"
        colourway={WALLET_LOGO_COLOURWAY}
        height={64}
        accessibilityLabel={`${PLATFORM_CONFIG.shortName} logo`}
      />
    </div>
  );
}

interface WalletPageProps {
  searchParams: Promise<{
    r?: string | string[] | undefined;
    result?: string | string[] | undefined;
    deleted?: string | string[] | undefined;
  }>;
}

/**
 * Tenant-neutral customer wallet page displaying all collectible loyalty cards across shops.
 */
export default async function WalletPage({ searchParams }: WalletPageProps) {
  const resolvedParams = await searchParams;
  const rawResult = resolvedParams?.r ?? resolvedParams?.result;
  const rValue = Array.isArray(rawResult) ? rawResult[0] : rawResult;
  const validResult = typeof rValue === 'string' && isStampResultCode(rValue) ? rValue : null;
  const isDeletedParam = resolvedParams?.deleted === '1';

  const [user, cards] = await Promise.all([getVerifiedUser(), listWalletCards()]);

  if (cards === null) {
    return (
      <main
        aria-label="Your loyalty wallet"
        className="min-h-dvh w-full font-odyssey-body bg-topo-pattern bg-street-grid flex flex-col items-center justify-center px-4 py-8 sm:py-12"
      >
        <section
          aria-label="Your loyalty wallet"
          className="w-full max-w-[390px] bg-plug-surface/95 border border-plug-border rounded-3xl p-6 sm:p-7 flex flex-col items-center text-center"
        >
          {isDeletedParam && (
            <div
              role="status"
              aria-live="polite"
              className="banner-enter w-full mb-4 rounded-2xl border border-plug-border bg-plug-elevated px-4 py-3 text-sm text-neutral-200"
            >
              Your card and all associated data have been permanently erased.
            </div>
          )}

          <h1 className="font-odyssey-heading text-2xl sm:text-3xl font-bold uppercase leading-tight tracking-wide text-white mb-5">
            Your loyalty wallet
          </h1>

          <WalletBrandEmblem />

          <p className="text-base font-semibold text-white mb-1">
            Loyalty cards are added at each shop
          </p>
          <p className="text-sm text-neutral-300 max-w-[280px] mb-6">
            Tap the shop&apos;s NFC card or scan its QR code to add it here.
          </p>

          <div className="flex flex-col items-center gap-1">
            <Link
              href={ROUTES.privacy}
              className="inline-flex min-h-11 items-center text-sm text-neutral-400 hover:text-white transition-colors underline-offset-4 hover:underline rounded px-2"
            >
              Privacy &amp; Data Rights (RA 10173)
            </Link>
            <Link
              href={ROUTES.staff.login}
              className="inline-flex min-h-9 items-center text-xs font-semibold text-neutral-400 hover:text-white transition-colors rounded px-2"
            >
              Business Owner / Merchant Portal &rarr;
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main
      aria-label="Your loyalty wallet"
      className="min-h-dvh w-full font-odyssey-body bg-topo-pattern bg-street-grid flex flex-col items-center px-4 py-6 sm:py-10"
    >
      <div className="w-full max-w-[390px] flex flex-col items-center">
        {validResult && <StripResultParam result={validResult} />}
      </div>

      <section
        aria-label="Wallet cards"
        className="w-full max-w-[390px] bg-plug-surface/95 border border-plug-border rounded-3xl p-5 sm:p-6 flex flex-col items-center text-center"
      >
        <h1 className="font-odyssey-heading text-2xl sm:text-3xl font-bold uppercase leading-tight tracking-wide text-white self-start text-left mb-4">
          Your loyalty wallet
        </h1>

        {user?.is_anonymous && (
          <div
            role="status"
            data-testid="unbacked-wallet-warning"
            className="w-full mb-4 rounded-2xl border border-amber-500/50 bg-amber-950/35 px-4 py-3 text-left text-xs text-amber-100"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <p className="font-semibold text-amber-200">
                  Account not backed up
                </p>
                <p className="leading-relaxed text-amber-100/90">
                  Your cards and stamps are saved only on this browser. Link Google or Email so you don&apos;t lose them if you clear cookies or switch devices.
                </p>
              </div>
              <a
                href="#wallet-backup"
                className="shrink-0 rounded-lg border border-amber-400/60 bg-amber-400/15 px-2.5 py-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-200 transition-colors hover:bg-amber-400/25"
              >
                Back up now
              </a>
            </div>
          </div>
        )}

        {cards.length === 0 ? (
          <div className="flex flex-col items-center text-center my-4 w-full">
            <WalletBrandEmblem />
            <p className="text-base font-semibold text-white mb-1">
              No cards in your wallet yet
            </p>
            <p className="text-sm text-neutral-300 max-w-[280px] mb-2">
              Tap a shop&apos;s NFC card or scan its QR code to add it here.
            </p>
          </div>
        ) : (
          <WalletCardStack cards={cards} />
        )}

        {/* Wallet-level backup prompt for anonymous users, or protected badge for authenticated users */}
        {user && (
          <WalletBackupModal
            customerId={user.id}
            isAnonymous={user.is_anonymous ?? false}
            email={user.email}
            totalCards={cards.length}
          />
        )}

        <div className="mt-6 flex flex-col items-center gap-1">
          <Link
            href={ROUTES.privacy}
            className="inline-flex min-h-11 items-center text-sm text-neutral-400 hover:text-white transition-colors underline-offset-4 hover:underline rounded px-2"
          >
            Privacy &amp; Data Rights (RA 10173)
          </Link>
          <Link
            href={ROUTES.staff.login}
            className="inline-flex min-h-9 items-center text-xs font-semibold text-neutral-400 hover:text-white transition-colors rounded px-2"
          >
            Business Owner / Merchant Portal &rarr;
          </Link>
        </div>

        <div className="mt-3 pt-3 border-t border-plug-border/60 w-full flex flex-col items-center">
          <DeleteCardButton variant="compact" scope="wallet" />
        </div>
      </section>
    </main>
  );
}
