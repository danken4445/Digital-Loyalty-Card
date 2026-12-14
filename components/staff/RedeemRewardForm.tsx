'use client';

import { useEffect, useState } from 'react';
import { SHOP_CONFIG, STAMP_RULES } from '@/lib/config';
import {
  ROUTES,
  type ApiResponse,
  type RedeemTokenKind,
  type StaffRedeemConfirmData,
  type StaffRedeemPreviewData,
  type StaffRedeemRequest,
  type StaffRedeemResponse,
} from '@/lib/contracts';
import { QrCameraScanner } from '@/components/staff/QrCameraScanner';

export interface RedeemRewardFormProps {
  /** The active shop's reward threshold; falls back to the platform default. */
  rewardThreshold?: number;
  /** The active shop's reward label, e.g. "FREE COFFEE". */
  rewardLabel?: string;
  /** The active shop's Instagram handle for the follow perk. */
  instagramHandle?: string;
  /** Custom label for the social follower perk, e.g. "Free upsize" or "10% off" */
  socialRewardLabel?: string;
}

/** Shown on the redeem preview when the customer cannot redeem yet. */
export function ineligibleRedeemMessage(
  availableStamps: number,
  rewardThreshold: number,
  rewardLabel: string,
): string {
  return `Customer has ${availableStamps} stamps. ${rewardThreshold} stamps are required to redeem: ${rewardLabel}.`;
}

export function RedeemRewardForm({
  rewardThreshold = STAMP_RULES.rewardThreshold,
  rewardLabel = 'FREE COFFEE',
  instagramHandle = SHOP_CONFIG.instagramHandle,
  socialRewardLabel,
}: RedeemRewardFormProps = {}) {
  const [tokenInput, setTokenInput] = useState('');
  const [cardNumberInput, setCardNumberInput] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [activeCardNumber, setActiveCardNumber] = useState('');
  const [inputMode, setInputMode] = useState<'camera' | 'manual'>('camera');
  const [isMounted, setIsMounted] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [loadingConfirm, setLoadingConfirm] = useState(false);
  const [preview, setPreview] = useState<StaffRedeemPreviewData | null>(null);
  const [confirmResult, setConfirmResult] = useState<StaffRedeemConfirmData | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  function resetAll() {
    setTokenInput('');
    setCardNumberInput('');
    setActiveToken('');
    setActiveCardNumber('');
    setPreview(null);
    setConfirmResult(null);
    setErrorMessage(null);
    setInputMode('camera');
  }

  async function performVerification(rawToken: string) {
    const cleanToken = rawToken.trim();
    if (!cleanToken) {
      setErrorMessage('Please scan a QR code or enter the 8-character verification code.');
      return;
    }

    setLoadingPreview(true);
    setErrorMessage(null);
    setPreview(null);
    setConfirmResult(null);

    try {
      const payload: StaffRedeemRequest = {
        action: 'preview',
        token: cleanToken,
      };

      const res = await fetch(ROUTES.api.staff.redeem, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as ApiResponse<StaffRedeemResponse>;

      if (!res.ok || !body.ok) {
        const errorText = !body.ok ? body.message : 'Failed to verify code.';
        setErrorMessage(errorText);
        return;
      }

      if (body.data.mode === 'preview') {
        setPreview(body.data);
        setActiveToken(cleanToken);
        setActiveCardNumber('');
      } else {
        setErrorMessage('Unexpected response mode from verification endpoint.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Network error verifying customer redemption code.',
      );
    } finally {
      setLoadingPreview(false);
    }
  }

  async function performCardLookup(rawCardNumber: string, rewardKind?: RedeemTokenKind) {
    const cleanCardNumber = rawCardNumber.trim();
    if (!cleanCardNumber) {
      setErrorMessage('Please enter the 8-character Card Number (e.g. 1E918D69).');
      return;
    }

    setLoadingPreview(true);
    setErrorMessage(null);
    setConfirmResult(null);
    if (!rewardKind) {
      setPreview(null);
    }

    try {
      const payload: StaffRedeemRequest = {
        action: 'preview',
        cardNumber: cleanCardNumber,
        ...(rewardKind ? { rewardKind } : {}),
      };

      const res = await fetch(ROUTES.api.staff.redeem, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as ApiResponse<StaffRedeemResponse>;

      if (!res.ok || !body.ok) {
        const errorText = !body.ok ? body.message : 'Failed to look up card.';
        setErrorMessage(errorText);
        return;
      }

      if (body.data.mode === 'preview') {
        setPreview(body.data);
        setActiveCardNumber(cleanCardNumber);
        setActiveToken('');
      } else {
        setErrorMessage('Unexpected response mode from card lookup endpoint.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Network error looking up customer card.',
      );
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleVerify(e?: React.FormEvent) {
    if (e) e.preventDefault();
    await performVerification(tokenInput);
  }

  async function handleCardLookup(e?: React.FormEvent) {
    if (e) e.preventDefault();
    await performCardLookup(cardNumberInput);
  }

  async function handleCameraScan(scannedCode: string) {
    setTokenInput(scannedCode);
    await performVerification(scannedCode);
  }

  async function handleConfirm() {
    if (!preview || (!activeToken && !activeCardNumber)) return;

    setLoadingConfirm(true);
    setErrorMessage(null);

    try {
      const payload: StaffRedeemRequest = activeCardNumber
        ? {
            action: 'confirm',
            cardNumber: activeCardNumber,
            rewardKind: preview.rewardKind,
          }
        : {
            action: 'confirm',
            token: activeToken,
          };

      const res = await fetch(ROUTES.api.staff.redeem, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as ApiResponse<StaffRedeemResponse>;

      if (!res.ok || !body.ok) {
        const errorText = !body.ok ? body.message : 'Redemption failed.';
        setErrorMessage(errorText);
        return;
      }

      if (body.data.mode === 'confirm') {
        setConfirmResult(body.data);
        setPreview(null);
      } else {
        setErrorMessage('Unexpected response mode from confirmation endpoint.');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Network error confirming reward redemption.',
      );
    } finally {
      setLoadingConfirm(false);
    }
  }

  return (
    <div className="w-full max-w-2xl space-y-6">
      {/* Scanner & Input Section (Hidden once preview or confirmation is active) */}
      {!preview && !confirmResult && (
        <div className="rounded-2xl border border-plug-border bg-plug-surface p-5 text-white sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-plug-border pb-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Customer Reward Redemption</h2>
              <p className="mt-0.5 text-xs text-plug-muted">
                Scan the customer&apos;s live QR code on their phone screen.
              </p>
            </div>

            {/* Mode Switcher Tabs */}
            {isMounted && (
              <div className="flex items-center gap-1.5 rounded-xl border border-plug-border bg-plug-black p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setInputMode('camera')}
                  aria-pressed={inputMode === 'camera'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-colors ${
                    inputMode === 'camera'
                      ? 'bg-white text-plug-black'
                      : 'text-plug-muted hover:text-white'
                  }`}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                    <circle cx="12" cy="13" r="3" />
                  </svg>
                  Camera Scanner
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('manual')}
                  aria-pressed={inputMode === 'manual'}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold transition-colors ${
                    inputMode === 'manual'
                      ? 'bg-white text-plug-black'
                      : 'text-plug-muted hover:text-white'
                  }`}
                >
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect width="20" height="16" x="2" y="4" rx="2" />
                    <path d="M6 8h.001" />
                    <path d="M10 8h.001" />
                    <path d="M14 8h.001" />
                    <path d="M18 8h.001" />
                    <path d="M8 12h.001" />
                    <path d="M12 12h.001" />
                    <path d="M16 12h.001" />
                    <path d="M7 16h10" />
                  </svg>
                  Manual Entry
                </button>
              </div>
            )}
          </div>

          {/* Primary View: Live Camera Scanner */}
          {isMounted && inputMode === 'camera' ? (
            <div className="mt-5 space-y-4">
              <QrCameraScanner
                active={!loadingPreview && !preview && !confirmResult}
                onScan={handleCameraScan}
                onSwitchToManual={() => setInputMode('manual')}
              />

              {loadingPreview && (
                <div
                  aria-live="polite"
                  className="rounded-xl border border-white/30 bg-plug-black p-4 text-center text-xs font-mono text-neutral-300 flex items-center justify-center gap-2"
                >
                  <svg className="h-4 w-4 animate-spin text-white" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                  Verifying customer QR code...
                </div>
              )}
            </div>
          ) : (
            /* Fallback & SSR View: Short Verification Code + Card Number Lookup */
            <div className="mt-6 space-y-6">
              <form onSubmit={handleVerify} className="space-y-4">
                <div>
                  <label
                    htmlFor="redeem-token-input"
                    className="block text-sm font-medium text-neutral-200"
                  >
                    Verification Code (e.g. NQYJ-UVGV) or Full Token
                  </label>
                  <input
                    id="redeem-token-input"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Type 8-character code (e.g. NQYJ-UVGV) or paste QR token..."
                    disabled={loadingPreview || loadingConfirm}
                    className="mt-2 w-full min-h-12 rounded-xl border border-plug-border bg-plug-black px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-600 transition-colors focus-visible:border-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  />
                  <p className="mt-1.5 text-[11px] text-plug-muted">
                    Read the 8-character code shown below the customer&apos;s QR code (dash optional).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={loadingPreview || loadingConfirm || !tokenInput.trim()}
                    aria-busy={loadingPreview}
                    className="inline-flex min-h-12 items-center justify-center rounded-xl border border-white bg-white px-5 py-2.5 text-sm font-bold text-plug-black transition-transform active:scale-[0.99] hover:bg-neutral-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-plug-black"
                  >
                    {loadingPreview ? 'Verifying Code...' : 'Verify Code & Check Balance'}
                  </button>

                  {isMounted && (
                    <button
                      type="button"
                      onClick={() => setInputMode('camera')}
                      className="inline-flex min-h-12 items-center gap-1.5 rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 hover:border-white hover:text-white transition-colors"
                    >
                      Open Camera Scanner
                    </button>
                  )}

                  {(preview || confirmResult || tokenInput || cardNumberInput) && (
                    <button
                      type="button"
                      onClick={resetAll}
                      disabled={loadingPreview || loadingConfirm}
                      className="inline-flex min-h-12 items-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 transition-colors hover:border-white hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </form>

              <div className="border-t border-plug-border pt-5">
                <form onSubmit={handleCardLookup} className="space-y-3">
                  <div>
                    <label
                      htmlFor="redeem-card-number-input"
                      className="block text-sm font-medium text-neutral-200"
                    >
                      Or Redeem by Card Number (Offline Fallback)
                    </label>
                    <div className="mt-2 flex flex-col gap-2.5 sm:flex-row">
                      <input
                        id="redeem-card-number-input"
                        type="text"
                        value={cardNumberInput}
                        onChange={(e) => setCardNumberInput(e.target.value)}
                        placeholder="e.g. 1E918D69 or #1E918D69"
                        disabled={loadingPreview || loadingConfirm}
                        className="flex-1 min-h-12 rounded-xl border border-plug-border bg-plug-black px-3.5 py-2.5 font-mono text-sm text-white placeholder-neutral-600 transition-colors focus-visible:border-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                      />
                      <button
                        type="submit"
                        disabled={loadingPreview || loadingConfirm || !cardNumberInput.trim()}
                        aria-busy={loadingPreview}
                        className="inline-flex min-h-12 items-center justify-center rounded-xl border border-plug-border bg-plug-elevated px-5 py-2.5 text-sm font-bold text-white transition-colors hover:border-white disabled:opacity-50"
                      >
                        {loadingPreview ? 'Looking up...' : 'Look up Card'}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-plug-muted">
                      Use when the customer cannot load a live QR code. Logged in Activity for owner review.
                    </p>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-2xl border border-red-500/60 bg-red-950/40 p-5 text-sm text-red-200"
        >
          <p className="font-semibold text-red-100">Verification Error</p>
          <p className="mt-1 text-xs text-red-200">{errorMessage}</p>
        </div>
      )}

      {/* Step 1: Preview Card */}
      {preview && (
        <div
          aria-label="Token Verification Preview"
          className="rounded-2xl border border-white/40 bg-plug-surface p-6 text-white shadow-xl sm:p-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-plug-border pb-4">
            <div>
              <p className="text-sm text-plug-muted">Customer Identity</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-white">
                Card #{preview.customerId.slice(0, 8).toUpperCase()}
              </p>
              <p className="font-mono text-[11px] text-plug-muted">{preview.customerId}</p>
            </div>

            {preview.rewardKind === 'instagram-upsize' ? (
              preview.canRedeem ? (
                <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-plug-black">
                  SOCIAL PERK • {(socialRewardLabel || 'FREE UPSIZE').toUpperCase()}
                </span>
              ) : (
                <span className="rounded-full border border-red-500/50 bg-red-950/50 px-3 py-1 text-xs font-semibold text-red-300">
                  REWARD ALREADY CLAIMED
                </span>
              )
            ) : preview.rewardKind === 'milestone-reward' ? (
              preview.canRedeem ? (
                <span className="rounded-full bg-violet-400 px-3 py-1 text-sm font-bold text-plug-black">
                  MILESTONE PERK • FREE REWARD
                </span>
              ) : (
                <span className="rounded-full border border-red-500/50 bg-red-950/50 px-3 py-1 text-xs font-semibold text-red-300">
                  MILESTONE NOT AVAILABLE
                </span>
              )
            ) : preview.canRedeem ? (
              <span className="rounded-full bg-white px-3 py-1 text-sm font-bold text-plug-black">
                ELIGIBLE FOR {rewardLabel.toUpperCase()}
              </span>
            ) : (
              <span className="rounded-full border border-red-500/50 bg-red-950/50 px-3 py-1 text-xs font-semibold text-red-300">
                INSUFFICIENT STAMPS
              </span>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
            {/* Display Code */}
            <div className="rounded-xl border border-plug-border bg-plug-black p-4 text-center">
              <p className="text-sm text-plug-muted">
                {preview.viaCardNumber ? 'Card Lookup' : 'Verification Code'}
              </p>
              <p className="mt-2 font-mono text-3xl font-black tracking-widest text-white">
                {preview.displayCode}
              </p>
              <p className="mt-1 text-[11px] text-plug-muted">
                {preview.viaCardNumber
                  ? 'Redeemed via Card Number fallback'
                  : "Match with digits on customer's phone screen"}
              </p>
            </div>

            {/* Current Balance */}
            <div className="rounded-xl border border-plug-border bg-plug-black p-4 text-center">
              <p className="text-sm text-plug-muted">Current Balance</p>
              <p className="mt-2 font-mono text-3xl font-black text-white">
                {preview.availableStamps}{' '}
                <span className="text-sm font-normal text-plug-muted">stamps available</span>
              </p>
              <p className="mt-1 text-[11px] text-plug-muted">
                Lifetime: {preview.totalStamps} earned / {preview.stampsRedeemed} redeemed
              </p>
            </div>
          </div>

          {preview.viaCardNumber && preview.eligibleKinds && preview.eligibleKinds.length > 1 && (
            <div className="mt-4 rounded-xl border border-plug-border bg-plug-black p-3.5">
              <p className="text-xs font-medium text-plug-muted">
                Multiple rewards available — choose which one to redeem:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {preview.eligibleKinds.map((kind) => {
                  const isSelected = preview.rewardKind === kind;
                  const label =
                    kind === 'free-coffee'
                      ? `${rewardLabel} (${rewardThreshold} stamps)`
                      : kind === 'milestone-reward'
                        ? 'Milestone Reward (0 stamps)'
                        : `${socialRewardLabel || 'Social Perk'} (0 stamps)`;
                  return (
                    <button
                      key={kind}
                      type="button"
                      disabled={loadingPreview || loadingConfirm}
                      onClick={() => performCardLookup(activeCardNumber, kind)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-white bg-white text-plug-black'
                          : 'border-plug-border bg-plug-elevated text-neutral-300 hover:border-white hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Action */}
          <div className="mt-6 border-t border-plug-border pt-6">
            {preview.rewardKind === 'instagram-upsize' ? (
              preview.canRedeem ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-white/40 bg-plug-black p-4 text-sm text-neutral-200">
                    <p className="font-semibold text-white">Before you confirm</p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-300">
                      Ask the customer to open their social media app on their phone and show that they follow{' '}
                      <span className="font-semibold text-white">{instagramHandle || 'your shop'}</span>. No stamps are used.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={loadingConfirm}
                      aria-busy={loadingConfirm}
                      className="flex-1 inline-flex min-h-12 items-center justify-center rounded-xl border border-white bg-white px-6 py-3.5 text-sm font-bold text-plug-black transition-transform active:scale-[0.99] hover:bg-neutral-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-plug-black"
                    >
                      {loadingConfirm ? 'Granting Upsize...' : 'Follow Checked — Grant Free Upsize'}
                    </button>
                    <button
                      type="button"
                      onClick={resetAll}
                      disabled={loadingConfirm}
                      className="inline-flex min-h-12 items-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 transition-colors hover:border-white hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-plug-border bg-plug-black p-4 text-center text-xs text-plug-muted">
                    This card has already used its one-time Instagram upsize.
                  </div>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="w-full inline-flex min-h-12 items-center justify-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 hover:border-white hover:text-white"
                  >
                    Scan Another Customer
                  </button>
                </div>
              )
            ) : preview.rewardKind === 'milestone-reward' ? (
              preview.canRedeem ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-violet-500/40 bg-violet-950/20 p-4 text-sm text-neutral-200">
                    <p className="font-semibold text-white">Milestone Reward Confirmation</p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-300">
                      This is a halfway milestone perk. Confirming will grant this reward to the customer.{' '}
                      <strong className="text-white">Zero stamps will be deducted</strong> from their card.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleConfirm}
                      disabled={loadingConfirm}
                      aria-busy={loadingConfirm}
                      className="flex-1 inline-flex min-h-12 items-center justify-center rounded-xl border border-violet-400 bg-violet-500 px-6 py-3.5 text-sm font-bold text-white transition-transform active:scale-[0.99] hover:bg-violet-400 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 focus-visible:ring-offset-plug-black"
                    >
                      {loadingConfirm ? 'Granting Milestone Perk...' : 'Grant Milestone Reward (0 Stamps Deducted)'}
                    </button>
                    <button
                      type="button"
                      onClick={resetAll}
                      disabled={loadingConfirm}
                      className="inline-flex min-h-12 items-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 transition-colors hover:border-white hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-xl border border-plug-border bg-plug-black p-4 text-center text-xs text-plug-muted">
                    This customer has either already claimed their milestone reward for this card cycle, or the milestone is no longer available.
                  </div>
                  <button
                    type="button"
                    onClick={resetAll}
                    className="w-full inline-flex min-h-12 items-center justify-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 hover:border-white hover:text-white"
                  >
                    Scan Another Customer
                  </button>
                </div>
              )
            ) : preview.canRedeem ? (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleConfirm}
                  disabled={loadingConfirm}
                  aria-busy={loadingConfirm}
                  className="flex-1 inline-flex min-h-12 items-center justify-center rounded-xl border border-white bg-white px-6 py-3.5 text-sm font-bold text-plug-black transition-transform active:scale-[0.99] hover:bg-neutral-200 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-plug-black"
                >
                  {loadingConfirm
                    ? `Deducting ${rewardThreshold} Stamps...`
                    : `Confirm & Redeem ${rewardThreshold} Stamps`}
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={loadingConfirm}
                  className="inline-flex min-h-12 items-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 transition-colors hover:border-white hover:text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-xl border border-plug-border bg-plug-black p-4 text-center text-xs text-plug-muted">
                  {ineligibleRedeemMessage(preview.availableStamps, rewardThreshold, rewardLabel)}
                </div>
                <button
                  type="button"
                  onClick={resetAll}
                  className="w-full inline-flex min-h-12 items-center justify-center rounded-xl border border-plug-border bg-plug-elevated px-4 text-sm font-semibold text-neutral-300 hover:border-white hover:text-white"
                >
                  Scan Another Customer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Step 2: Confirmation Card */}
      {confirmResult && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border-2 border-white bg-plug-surface p-6 text-white shadow-2xl sm:p-8"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-base font-black text-black">
              {confirmResult.result === 'redeemed' ? '✓' : '✕'}
            </span>
            <div>
              <p className="text-sm text-plug-muted">
                {confirmResult.result === 'redeemed' ? 'Transaction Successful' : 'Not Redeemed'}
              </p>
              <h3 className="font-display text-2xl font-bold uppercase tracking-wide">
                {confirmResult.result !== 'redeemed'
                  ? 'NOTHING WAS GIVEN'
                  : confirmResult.rewardKind === 'instagram-upsize'
                    ? `${(socialRewardLabel || 'FREE UPSIZE').toUpperCase()} GRANTED — NO STAMPS USED`
                    : confirmResult.rewardKind === 'milestone-reward'
                      ? 'MILESTONE REWARD GRANTED — NO STAMPS USED'
                      : `REWARD REDEEMED — ${rewardThreshold} STAMPS DEDUCTED`}
              </h3>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 border-y border-plug-border py-4 text-xs sm:grid-cols-3">
            <div>
              <span className="text-plug-muted block">Customer ID</span>
              <span className="font-mono font-bold text-white text-sm">
                Card #{confirmResult.customerId.slice(0, 8).toUpperCase()}
              </span>
            </div>
            <div>
              <span className="text-plug-muted block">Code Matched</span>
              <span className="font-mono font-bold text-white text-sm">
                {confirmResult.displayCode}
              </span>
            </div>
            <div>
              <span className="text-plug-muted block">Remaining Balance</span>
              <span className="font-mono font-bold text-white text-sm">
                {confirmResult.availableStampsAfter} stamps
              </span>
            </div>
          </div>

          <p className="mt-4 text-xs text-plug-muted">{confirmResult.message}</p>

          <div className="mt-6">
            <button
              type="button"
              onClick={resetAll}
              className="w-full inline-flex min-h-12 items-center justify-center rounded-xl border border-white bg-white px-5 py-2.5 text-sm font-bold text-plug-black transition-transform active:scale-[0.99] hover:bg-neutral-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-plug-black"
            >
              Scan Next Customer
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
