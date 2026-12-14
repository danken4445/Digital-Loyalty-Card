'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ROUTES,
  type ApiResponse,
  type IssuedRedeemToken,
  type RedeemTokenRequest,
} from '@/lib/contracts';

export interface MilestoneRewardPanelProps {
  tenantSlug: string;
  step: number;
  label: string;
  isEligible: boolean;
  isClaimed: boolean;
  initialToken?: IssuedRedeemToken | null;
}

function formatCountdown(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function MilestoneRewardPanel({
  tenantSlug,
  step,
  label,
  isEligible,
  isClaimed,
  initialToken = null,
}: MilestoneRewardPanelProps) {
  const [isOpen, setIsOpen] = useState<boolean>(Boolean(initialToken));
  const [tokenData, setTokenData] = useState<IssuedRedeemToken | null>(initialToken);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!initialToken) return 0;
    return Math.max(0, Math.floor((initialToken.payload.exp * 1000 - Date.now()) / 1000));
  });
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const copyTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!tokenData) return;

    const calculateSeconds = () =>
      Math.max(0, Math.floor((tokenData.payload.exp * 1000 - Date.now()) / 1000));

    setSecondsLeft(calculateSeconds());

    const intervalId = window.setInterval(() => {
      setSecondsLeft(calculateSeconds());
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [tokenData]);

  useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const fetchMilestoneToken = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const response = await fetch(ROUTES.api.redeemToken, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tenantSlug,
          kind: 'milestone-reward',
        } satisfies RedeemTokenRequest),
      });

      const json = (await response.json()) as ApiResponse<IssuedRedeemToken>;

      if (!response.ok || !json.ok) {
        setErrorMessage(json.ok ? 'Unable to generate milestone token.' : json.message);
        setIsLoading(false);
        return;
      }

      setTokenData(json.data);
      setIsOpen(true);
      setIsLoading(false);
    } catch {
      setErrorMessage('Network error while requesting milestone token.');
      setIsLoading(false);
    }
  };

  const handleToggle = async () => {
    if (!isOpen && !tokenData) {
      await fetchMilestoneToken();
    } else {
      setIsOpen(!isOpen);
    }
  };

  const handleCopyCode = async () => {
    if (!tokenData?.displayCode) return;
    try {
      await navigator.clipboard.writeText(tokenData.displayCode);
      setCopied(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      // Clipboard denied
    }
  };

  if (isClaimed) {
    return (
      <aside
        aria-label="Milestone perk status"
        className="w-full max-w-[390px] mt-3 rounded-2xl border px-4 py-2.5 text-xs flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--card-success-bg, #0B221B)',
          borderColor: 'var(--card-success-border, #174B38)',
          color: 'var(--card-success-fg, #6EE7B7)',
        }}
      >
        <span className="font-medium leading-snug">
          ✓ Milestone Reward ({label}) claimed for this card
        </span>
        <span
          className="shrink-0 text-[11px] uppercase tracking-wider font-mono font-semibold"
          style={{ color: 'var(--card-success-muted, #34D399)' }}
        >
          Slot {step}
        </span>
      </aside>
    );
  }

  if (!isEligible) {
    return null;
  }

  const isExpired = secondsLeft <= 0;

  return (
    <aside
      aria-label="Milestone Reward Panel"
      className="w-full max-w-[390px] mt-4 rounded-2xl border p-4 shadow-sm"
      style={{
        backgroundColor: 'var(--card-surface, #141414)',
        borderColor: 'var(--card-border, #262626)',
        color: 'var(--card-body, #FFFFFF)',
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--card-pill-bg, #FFFFFF)',
                color: 'var(--card-pill-fg, #0A0A0A)',
              }}
            >
              Milestone Reward
            </span>
            <span
              className="text-xs font-mono"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              Stamp {step}
            </span>
          </div>
          <h3
            className="font-display font-bold text-base mt-1.5"
            style={{ color: 'var(--card-ink, #FFFFFF)' }}
          >
            {label}
          </h3>
          <p
            className="text-xs mt-0.5"
            style={{ color: 'var(--card-muted, #A1A1AA)' }}
          >
            Free halfway perk • Keeps your stamps
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggle}
          disabled={isLoading}
          aria-expanded={isOpen}
          className="shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-opacity hover:opacity-90 active:scale-[0.98] shadow-sm disabled:opacity-50"
          style={{
            backgroundColor: 'var(--card-pill-bg, #FFFFFF)',
            color: 'var(--card-pill-fg, #0A0A0A)',
          }}
        >
          {isLoading
            ? 'Loading...'
            : isOpen
              ? 'Hide QR'
              : 'Claim Perk'}
        </button>
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="mt-3 text-xs p-2.5 rounded-lg border"
          style={{
            backgroundColor: 'var(--card-warning-bg, #2B1F0B)',
            borderColor: 'var(--card-warning-border, #784F14)',
            color: 'var(--card-warning-fg, #FDE68A)',
          }}
        >
          {errorMessage}
        </p>
      )}

      {isOpen && tokenData && (
        <div
          className="mt-4 pt-4 border-t flex flex-col items-center animate-fade-in"
          style={{ borderColor: 'var(--card-border, #262626)' }}
        >
          <div
            className="p-3 bg-white rounded-2xl shadow-md border"
            style={{ borderColor: 'var(--card-border, #E4E4E7)' }}
          >
            <div
              className="w-48 h-48 flex items-center justify-center"
              dangerouslySetInnerHTML={{ __html: tokenData.qrSvg }}
            />
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            aria-label="Copy verification code"
            className="mt-3 flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-bold tracking-widest transition-opacity hover:opacity-85"
            style={{
              backgroundColor: 'var(--card-elevated, #1F1F23)',
              borderColor: 'var(--card-border, #3F3F46)',
              color: 'var(--card-body, #FFFFFF)',
            }}
          >
            <span>{tokenData.displayCode}</span>
            <span
              className="text-[10px] font-sans font-medium"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              {copied ? 'Copied!' : 'Copy'}
            </span>
          </button>

          <div className="mt-2 text-center">
            {isExpired ? (
              <p
                className="text-xs font-medium"
                style={{ color: 'var(--card-warning-fg, #FDE68A)' }}
              >
                QR expired.{' '}
                <button
                  type="button"
                  onClick={fetchMilestoneToken}
                  className="underline hover:opacity-80"
                >
                  Refresh
                </button>
              </p>
            ) : (
              <p
                className="text-xs"
                style={{ color: 'var(--card-muted, #A1A1AA)' }}
              >
                Expires in{' '}
                <span
                  className="font-mono font-bold"
                  style={{ color: 'var(--card-ink, #FFFFFF)' }}
                >
                  {formatCountdown(secondsLeft)}
                </span>
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
