'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ROUTES } from '@/lib/contracts';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { TurnstileWidget } from '@/components/auth/TurnstileWidget';
import { signInWithEmailLink } from '@/lib/auth/captchaSignIn';
import { GoogleAuthButton, ALREADY_REGISTERED_REGEX } from '@/components/auth/GoogleAuthButton';

export interface BackupCardPanelProps {
  customerId: string;
  isAnonymous: boolean;
  email?: string | null;
  displayName?: string | null;
  availableStamps: number;
}

type BackupMode = 'backup' | 'recover';

export function BackupCardPanel({
  customerId: _customerId,
  isAnonymous,
  email,
  displayName,
  availableStamps: _availableStamps,
}: BackupCardPanelProps) {
  const [mode, setMode] = useState<BackupMode>('backup');
  const [consentChecked, setConsentChecked] = useState<boolean>(false);
  const [emailInput, setEmailInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  // Turnstile tokens are single-use: bump the key to remount the widget for a fresh one.
  const [widgetKey, setWidgetKey] = useState<number>(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // 1. BACKED-UP STATE (isAnonymous === false)
  if (!isAnonymous) {
    const linkedAccountText = displayName
      ? `${displayName}${email ? ` (${email})` : ''}`
      : email
        ? `Linked to ${email}`
        : 'Linked to Google / Email Account';

    return (
      <section
        aria-label="Card Backup Status"
        className="mt-6 pt-4 border-t flex flex-col items-center text-center"
        style={{ borderColor: 'var(--card-border, #27272A)' }}
      >
        <div className="flex items-center gap-1.5 mb-2">
          <span
            className="font-mono text-[10px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-widest"
            style={{
              backgroundColor: 'var(--card-pill-bg, #FFFFFF)',
              color: 'var(--card-pill-fg, #000000)',
            }}
          >
            CARD BACKED UP • PROTECTED
          </span>
        </div>
        <p
          className="text-xs font-mono font-bold uppercase tracking-wider"
          style={{ color: 'var(--card-body, #FFFFFF)' }}
        >
          {linkedAccountText}
        </p>
        <p
          className="text-[10px] font-mono uppercase tracking-wider mt-1 max-w-[280px]"
          style={{ color: 'var(--card-muted, #A1A1AA)' }}
        >
          Your stamps are safely backed up across browser resets and phone upgrades.
        </p>
      </section>
    );
  }

  // Helper for origin callback URLs. Always carries a query string because the email templates
  // append `&token_hash=...` to the redirect URL.
  const getCallbackUrl = (): string => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}${ROUTES.authCallback}?next=${encodeURIComponent(ROUTES.card)}`;
  };

  // Prepares the server-side signed merge intent cookie before session change
  const prepareMergeIntent = async (): Promise<void> => {
    try {
      await fetch(ROUTES.api.mergeIntent, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });
    } catch {
      // Continue even if network error so OAuth or OTP is not blocked
    }
  };

  const handleEmailBackup = async () => {
    const cleanEmail = emailInput.trim();
    if (!consentChecked || isSubmitting || !cleanEmail) {
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      await prepareMergeIntent();
      const supabase = createSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser(
        { email: cleanEmail },
        {
          emailRedirectTo: getCallbackUrl(),
        },
      );

      if (error) {
        const errorText = `${error.message} ${'code' in error && typeof error.code === 'string' ? error.code : ''}`;
        if (ALREADY_REGISTERED_REGEX.test(errorText)) {
          setMode('recover');
          setStatusMessage(
            'That account already has a card! Sign in below to merge your current stamps into your existing card.',
          );
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setStatusMessage('Check your email for the confirmation link!');
        setEmailInput('');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to send backup email link.';
      if (ALREADY_REGISTERED_REGEX.test(msg)) {
        setMode('recover');
        setStatusMessage(
          'That account already has a card! Sign in below to merge your current stamps into your existing card.',
        );
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEmailRecover = async () => {
    const cleanEmail = emailInput.trim();
    if (isSubmitting || !cleanEmail || !captchaToken) {
      return;
    }
    const token = captchaToken;
    setCaptchaToken(null);

    setIsSubmitting(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      await prepareMergeIntent();
      const supabase = createSupabaseBrowserClient();
      const { error } = await signInWithEmailLink(supabase, {
        email: cleanEmail,
        emailRedirectTo: getCallbackUrl(),
        captchaToken: token,
      });

      if (error) {
        setErrorMessage(error.message);
      } else {
        setStatusMessage('Check your email for the confirmation link!');
        setEmailInput('');
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Recovery link request failed. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
      setWidgetKey((k) => k + 1);
    }
  };

  // 2. ANONYMOUS PASS BACKUP & RECOVERY VIEW
  return (
    <section
      id="backup-card"
      aria-label="Card Backup and Recovery"
      className="mt-6 pt-5 border-t text-left"
      style={{ borderColor: 'var(--card-border, #27272A)' }}
    >
      {/* Mode Toggle Buttons */}
      <div
        className="flex rounded-xl border p-1 mb-5"
        style={{
          backgroundColor: 'var(--card-surface, #0A0A0A)',
          borderColor: 'var(--card-border, #27272A)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            setMode('backup');
            setErrorMessage(null);
            setStatusMessage(null);
          }}
          className="flex-1 py-2 px-3 text-[10px] sm:text-xs font-mono font-bold tracking-wider uppercase rounded-lg transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          style={
            mode === 'backup'
              ? {
                  backgroundColor: 'var(--card-pill-bg, #FFFFFF)',
                  color: 'var(--card-pill-fg, #000000)',
                }
              : {
                  color: 'var(--card-muted, #A1A1AA)',
                }
          }
        >
          BACK UP THIS CARD
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('recover');
            setErrorMessage(null);
            setStatusMessage(null);
          }}
          className="flex-1 py-2 px-3 text-[10px] sm:text-xs font-mono font-bold tracking-wider uppercase rounded-lg transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          style={
            mode === 'recover'
              ? {
                  backgroundColor: 'var(--card-pill-bg, #FFFFFF)',
                  color: 'var(--card-pill-fg, #000000)',
                }
              : {
                  color: 'var(--card-muted, #A1A1AA)',
                }
          }
        >
          RECOVER EXISTING CARD
        </button>
      </div>

      {/* Role status success feedback */}
      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="mb-4 rounded-xl border p-3 text-xs font-mono text-center leading-relaxed"
          style={{
            backgroundColor: 'var(--card-surface, #1C1C1F)',
            borderColor: 'var(--card-border, rgba(255,255,255,0.3))',
            color: 'var(--card-body, #FFFFFF)',
          }}
        >
          {statusMessage}
        </div>
      )}

      {/* Role alert error feedback */}
      {errorMessage && (
        <div
          role="alert"
          aria-live="assertive"
          className="mb-4 rounded-xl border border-red-500/60 bg-red-950/85 p-3 text-xs font-mono text-red-100 text-center flex flex-col items-center gap-1 leading-relaxed"
        >
          <span className="font-bold text-red-300 uppercase tracking-wide">Notice</span>
          <p>{errorMessage}</p>
        </div>
      )}

      {mode === 'backup' ? (
        <div className="space-y-4">
          <div>
            <h2
              className="font-display text-sm font-black uppercase tracking-wider"
              style={{ color: 'var(--card-body, #FFFFFF)' }}
            >
              BACK UP MY CARD
            </h2>
            <p
              className="text-xs font-mono mt-1 leading-relaxed"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              Link Google or Email so your stamps survive clearing your browser or switching phones.
            </p>
          </div>

          {/* Mandatory Consent & Privacy Notice Checkbox */}
          <div
            className="flex items-start gap-2.5 p-3 rounded-xl border"
            style={{
              backgroundColor: 'var(--card-surface, rgba(28, 28, 31, 0.6))',
              borderColor: 'var(--card-border, #27272A)',
            }}
          >
            <input
              id="backup-consent-checkbox"
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            />
            <label
              htmlFor="backup-consent-checkbox"
              className="text-[11px] font-mono leading-snug cursor-pointer select-none"
              style={{ color: 'var(--card-muted, #D4D4D8)' }}
            >
              I consent to linking my Google or email account to back up my loyalty card in
              accordance with the{' '}
              <Link
                href={ROUTES.privacy}
                className="underline hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white rounded"
                style={{ color: 'var(--card-body, #FFFFFF)' }}
              >
                Privacy Notice
              </Link>
              .
            </label>
          </div>

          {/* Action 1 — Link Google */}
          <div>
            <GoogleAuthButton
              mode="backup"
              disabled={!consentChecked || isSubmitting}
              isSubmitting={isSubmitting}
              onPrepareMerge={prepareMergeIntent}
              onSuccess={() => {
                window.location.assign(getCallbackUrl());
              }}
              onError={(msg) => setErrorMessage(msg)}
              onAlreadyRegistered={() => {
                setMode('recover');
                setStatusMessage(
                  'That account already has a card! Sign in below to merge your current stamps into your existing card.',
                );
              }}
              fallbackOAuthUrl={getCallbackUrl()}
            />
          </div>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t" style={{ borderColor: 'var(--card-border, #27272A)' }} />
            <span
              className="flex-shrink mx-3 text-[10px] font-mono uppercase tracking-widest"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              OR
            </span>
            <div className="flex-grow border-t" style={{ borderColor: 'var(--card-border, #27272A)' }} />
          </div>

          {/* Action 2 — Link Email */}
          <div className="space-y-2">
            <label
              htmlFor="backup-email-input"
              className="block text-xs font-mono font-bold tracking-wider uppercase"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              Or Back Up with Email
            </label>
            <input
              id="backup-email-input"
              type="email"
              placeholder="you@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-2.5 text-xs font-mono placeholder-neutral-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{
                backgroundColor: 'var(--card-surface, #0A0A0A)',
                borderColor: 'var(--card-border, #27272A)',
                color: 'var(--card-body, #FFFFFF)',
              }}
            />
            <button
              type="button"
              disabled={!consentChecked || isSubmitting || !emailInput.trim()}
              onClick={handleEmailBackup}
              className="w-full py-2.5 px-4 font-mono font-bold text-xs tracking-wider uppercase border hover:opacity-90 transition-all select-none flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{
                backgroundColor: 'var(--card-elevated, #121214)',
                borderColor: 'var(--card-border, #27272A)',
                color: 'var(--card-body, #FFFFFF)',
              }}
            >
              {isSubmitting ? 'SENDING...' : 'SEND BACKUP LINK'}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <h2
              className="font-display text-sm font-black uppercase tracking-wider"
              style={{ color: 'var(--card-body, #FFFFFF)' }}
            >
              RECOVER / MERGE CARD
            </h2>
            <p
              className="text-xs font-mono mt-1 leading-relaxed"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              Already backed up a card? Sign in below. Any stamps on this device will automatically
              merge into your backed-up card.
            </p>
          </div>

          {/* Recover with Google */}
          <div>
            <GoogleAuthButton
              mode="recover"
              disabled={isSubmitting}
              isSubmitting={isSubmitting}
              onPrepareMerge={prepareMergeIntent}
              onSuccess={() => {
                window.location.assign(getCallbackUrl());
              }}
              onError={(msg) => setErrorMessage(msg)}
              onAlreadyRegistered={() => {
                setMode('recover');
                setStatusMessage(
                  'That account already has a card! Sign in below to merge your current stamps into your existing card.',
                );
              }}
              fallbackOAuthUrl={getCallbackUrl()}
            />
          </div>

          <div className="relative flex py-1 items-center">
            <div className="flex-grow border-t" style={{ borderColor: 'var(--card-border, #27272A)' }} />
            <span
              className="flex-shrink mx-3 text-[10px] font-mono uppercase tracking-widest"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              OR
            </span>
            <div className="flex-grow border-t" style={{ borderColor: 'var(--card-border, #27272A)' }} />
          </div>

          {/* Recover with Email */}
          <div className="space-y-2">
            <label
              htmlFor="recover-email-input"
              className="block text-xs font-mono font-bold tracking-wider uppercase"
              style={{ color: 'var(--card-muted, #A1A1AA)' }}
            >
              Account Email Address
            </label>
            <input
              id="recover-email-input"
              type="email"
              placeholder="you@example.com"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-2.5 text-xs font-mono placeholder-neutral-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{
                backgroundColor: 'var(--card-surface, #0A0A0A)',
                borderColor: 'var(--card-border, #27272A)',
                color: 'var(--card-body, #FFFFFF)',
              }}
            />
            <TurnstileWidget
              key={widgetKey}
              onVerify={(token) => setCaptchaToken(token)}
              onExpire={() => setCaptchaToken(null)}
              onError={() => {
                setCaptchaToken(null);
                setErrorMessage('Security check failed. Please refresh the page and try again.');
              }}
            />
            <button
              type="button"
              disabled={isSubmitting || !emailInput.trim() || !captchaToken}
              onClick={handleEmailRecover}
              className="w-full py-2.5 px-4 font-mono font-bold text-xs tracking-wider uppercase border hover:opacity-90 transition-all select-none flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-[0.99] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{
                backgroundColor: 'var(--card-elevated, #121214)',
                borderColor: 'var(--card-border, #27272A)',
                color: 'var(--card-body, #FFFFFF)',
              }}
            >
              {isSubmitting ? 'SENDING...' : 'SEND RECOVERY MAGIC LINK'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default BackupCardPanel;
