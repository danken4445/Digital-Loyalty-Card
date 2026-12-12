'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import {
  STANDEE_LOGO_MODES,
  STANDEE_SIZES,
  STANDEE_STYLES,
  type ApiResponse,
  type StandeeLogoMode,
  type StandeeMode,
  type StandeeSize,
  type StandeeStyle,
  type TenantBrand,
  type TenantStandeeConfig,
} from '@/lib/contracts';
import {
  printStandeeSvg,
  renderStandeeSvgToPngBlob,
  triggerBlobDownload,
} from '@/lib/standee/export';
import {
  DEFAULT_DATA_NOTICE_TITLE,
  DEFAULT_NFC_DATA_NOTICE_BODY,
  DEFAULT_NFC_HEADLINE,
  DEFAULT_QR_DATA_NOTICE_BODY,
  DEFAULT_QR_HEADLINE,
  readableTextForBackground,
  resolveStandeeTheme,
  STANDEE_COLOR_PRESETS,
  STANDEE_DIMENSIONS,
} from '@/lib/standee/theme';
import { StandeeArtworkSvg } from './StandeeArtworkSvg';
import {
  AdvancedSection,
  Notice,
  Panel,
  inputClass,
  primaryButtonClass,
  secondaryButtonClass,
} from './ui';

export interface StandeeGeneratorProps {
  slug: string;
  tenantName: string;
  canManage: boolean;
  initialBrand: TenantBrand;
  rewardThreshold: number;
  rewardLabel?: string | null;
  legacyInstagramHandle?: string | null;
  siteUrl: string;
}

const STYLE_LABELS: Record<StandeeStyle, { title: string; hint: string }> = {
  minimal: { title: 'Minimalist', hint: 'Clean hairline frame & calm spacing' },
  bold: { title: 'Bold Contrast', hint: 'Accent bars & crisp heavy borders' },
  editorial: { title: 'Soft Editorial', hint: 'Rounded cards & warm balance' },
};

const LOGO_MODE_LABELS: Record<StandeeLogoMode, string> = {
  badge: 'Rounded badge',
  'knockout-light': 'Blend on dark',
  none: 'Hide logo',
};

export function StandeeGenerator({
  slug,
  tenantName,
  canManage,
  initialBrand,
  rewardThreshold,
  rewardLabel,
  legacyInstagramHandle,
  siteUrl,
}: StandeeGeneratorProps) {
  const saved = initialBrand.standee ?? {};

  const [mode, setMode] = useState<StandeeMode>(saved.defaultMode ?? 'nfc');
  const [stylePreset, setStylePreset] = useState<StandeeStyle>(saved.stylePreset ?? 'minimal');
  const [sizePreset, setSizePreset] = useState<StandeeSize>(saved.sizePreset ?? '4x6');
  const [logoMode, setLogoMode] = useState<StandeeLogoMode>(saved.logoMode ?? 'badge');

  const [useCustomColors, setUseCustomColors] = useState<boolean>(saved.useCustomColors ?? false);
  const [backgroundColor, setBackgroundColor] = useState<string>(
    saved.backgroundColor || initialBrand.primaryColor || '#0D0D0D',
  );
  const [textColor, setTextColor] = useState<string>(
    saved.textColor || readableTextForBackground(saved.backgroundColor || initialBrand.primaryColor || '#0D0D0D'),
  );
  const [highlightColor, setHighlightColor] = useState<string>(
    saved.highlightColor || initialBrand.accentColor || '#FFD100',
  );

  const [nfcHeadline, setNfcHeadline] = useState<string>(saved.nfcHeadline ?? '');
  const [qrHeadline, setQrHeadline] = useState<string>(saved.qrHeadline ?? '');
  const [subtitle, setSubtitle] = useState<string>(saved.subtitle ?? '');
  const [showDataNotice, setShowDataNotice] = useState<boolean>(saved.showDataNotice ?? true);
  const [dataNoticeTitle, setDataNoticeTitle] = useState<string>(saved.dataNoticeTitle ?? '');
  const [dataNoticeBody, setDataNoticeBody] = useState<string>(saved.dataNoticeBody ?? '');

  const [isExporting, setIsExporting] = useState<'single' | 'both' | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const activeSvgRef = useRef<SVGSVGElement | null>(null);
  const secondarySvgRef = useRef<SVGSVGElement | null>(null);

  const bgColorId = useId();
  const textColorId = useId();
  const highlightColorId = useId();
  const headlineInputId = useId();
  const subtitleInputId = useId();
  const dataNoticeToggleId = useId();
  const dataTitleInputId = useId();
  const dataBodyInputId = useId();

  const currentOverrides: TenantStandeeConfig = useMemo(
    () => ({
      defaultMode: mode,
      stylePreset,
      sizePreset,
      logoMode,
      useCustomColors,
      ...(useCustomColors
        ? {
            backgroundColor,
            textColor,
            highlightColor,
          }
        : {}),
      ...(nfcHeadline.trim() ? { nfcHeadline: nfcHeadline.trim() } : {}),
      ...(qrHeadline.trim() ? { qrHeadline: qrHeadline.trim() } : {}),
      ...(subtitle.trim() ? { subtitle: subtitle.trim() } : {}),
      showDataNotice,
      ...(dataNoticeTitle.trim() ? { dataNoticeTitle: dataNoticeTitle.trim() } : {}),
      ...(dataNoticeBody.trim() ? { dataNoticeBody: dataNoticeBody.trim() } : {}),
    }),
    [
      mode,
      stylePreset,
      sizePreset,
      logoMode,
      useCustomColors,
      backgroundColor,
      textColor,
      highlightColor,
      nfcHeadline,
      qrHeadline,
      subtitle,
      showDataNotice,
      dataNoticeTitle,
      dataNoticeBody,
    ],
  );

  const activeModel = useMemo(
    () =>
      resolveStandeeTheme({
        tenantName,
        slug,
        brand: initialBrand,
        rewardThreshold,
        rewardLabel,
        legacyInstagramHandle,
        siteUrl,
        mode,
        overrides: currentOverrides,
      }),
    [tenantName, slug, initialBrand, rewardThreshold, rewardLabel, legacyInstagramHandle, siteUrl, mode, currentOverrides],
  );

  const alternateMode: StandeeMode = mode === 'nfc' ? 'qr' : 'nfc';
  const alternateModel = useMemo(
    () =>
      resolveStandeeTheme({
        tenantName,
        slug,
        brand: initialBrand,
        rewardThreshold,
        rewardLabel,
        legacyInstagramHandle,
        siteUrl,
        mode: alternateMode,
        overrides: currentOverrides,
      }),
    [
      tenantName,
      slug,
      initialBrand,
      rewardThreshold,
      rewardLabel,
      legacyInstagramHandle,
      siteUrl,
      alternateMode,
      currentOverrides,
    ],
  );

  async function handleDownloadSingle() {
    if (!activeSvgRef.current) return;
    setIsExporting('single');
    setFeedback(null);
    try {
      const blob = await renderStandeeSvgToPngBlob(
        activeSvgRef.current,
        activeModel.dimensions,
        activeModel.logoMode,
      );
      triggerBlobDownload(blob, `${slug}-standee-${mode}.png`);
      setFeedback({
        type: 'success',
        message: `Downloaded ${mode === 'nfc' ? 'NFC Tap' : 'QR Scan'} standee PNG (${activeModel.dimensions.width * 2}×${activeModel.dimensions.height * 2} px).`,
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Could not export the PNG. Try Print / Save PDF or try again.',
      });
    } finally {
      setIsExporting(null);
    }
  }

  async function handleDownloadBoth() {
    if (!activeSvgRef.current || !secondarySvgRef.current) return;
    setIsExporting('both');
    setFeedback(null);
    try {
      const primaryBlob = await renderStandeeSvgToPngBlob(
        activeSvgRef.current,
        activeModel.dimensions,
        activeModel.logoMode,
      );
      triggerBlobDownload(primaryBlob, `${slug}-standee-${mode}.png`);

      const secondaryBlob = await renderStandeeSvgToPngBlob(
        secondarySvgRef.current,
        alternateModel.dimensions,
        alternateModel.logoMode,
      );
      triggerBlobDownload(secondaryBlob, `${slug}-standee-${alternateMode}.png`);

      setFeedback({
        type: 'success',
        message: 'Downloaded both NFC Tap and QR Scan standee PNGs (great for front & back acrylic stands).',
      });
    } catch {
      setFeedback({
        type: 'error',
        message: 'Could not export both PNGs. Try downloading one at a time.',
      });
    } finally {
      setIsExporting(null);
    }
  }

  function handlePrint() {
    if (!activeSvgRef.current) return;
    const ok = printStandeeSvg(
      activeSvgRef.current,
      activeModel.dimensions,
      `${tenantName} — ${mode === 'nfc' ? 'NFC Tap' : 'QR Scan'} Counter Standee`,
    );
    if (!ok) {
      setFeedback({
        type: 'error',
        message: 'Your browser blocked the print window. Allow pop-ups for this site or download the PNG.',
      });
    }
  }

  async function handleSavePreferences() {
    if (!canManage) return;
    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/staff/${encodeURIComponent(slug)}/brand`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ standee: currentOverrides }),
      });
      const body: ApiResponse<string> = await res.json();
      if (!res.ok || !body.ok) {
        setFeedback({
          type: 'error',
          message: !body.ok ? body.message : 'Standee settings were not saved. Please try again.',
        });
      } else {
        setFeedback({
          type: 'success',
          message: 'Standee preferences saved. Next time you open this page, your style will be ready.',
        });
      }
    } catch {
      setFeedback({ type: 'error', message: 'No connection. Check your internet and try again.' });
    } finally {
      setIsSaving(false);
    }
  }

  function handleResetToCardColors() {
    const primary = initialBrand.primaryColor || '#0A0A0A';
    const accent = initialBrand.accentColor || '#FFFFFF';
    setUseCustomColors(false);
    setBackgroundColor(primary);
    setTextColor(readableTextForBackground(primary));
    setHighlightColor(accent);
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* LEFT COLUMN: Controls */}
      <div className="space-y-6 lg:col-span-7">
        {feedback && <Notice tone={feedback.type}>{feedback.message}</Notice>}

        {/* 1. Standee Type: NFC Tap vs QR Scan */}
        <Panel
          title="1. Choose graphic type"
          description="Generate an NFC Tap standee for modern phones, or a QR Scan standee for customers without NFC."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Standee graphic type">
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'nfc'}
              onClick={() => setMode('nfc')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                mode === 'nfc'
                  ? 'border-white bg-white/10 text-white'
                  : 'border-plug-border text-neutral-300 hover:border-neutral-500'
              }`}
            >
              <p className="text-base font-semibold text-white">NFC Tap Graphic</p>
              <p className="mt-1 text-xs leading-relaxed text-plug-muted">
                Circular tap target for your NTAG215 sticker or card, with iPhone &amp; Android placement tips.
              </p>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={mode === 'qr'}
              onClick={() => setMode('qr')}
              className={`rounded-xl border p-4 text-left transition-colors ${
                mode === 'qr'
                  ? 'border-white bg-white/10 text-white'
                  : 'border-plug-border text-neutral-300 hover:border-neutral-500'
              }`}
            >
              <p className="text-base font-semibold text-white">QR Scan Graphic (No NFC)</p>
              <p className="mt-1 text-xs leading-relaxed text-plug-muted">
                High-contrast QR code linking straight to your card so non-NFC phones can join &amp; collect stamps.
              </p>
            </button>
          </div>
        </Panel>

        {/* 2. Theme & Colour Palette */}
        <Panel
          title="2. Theme & colour palette"
          description="Uses your shop card's colours automatically, or customize a palette just for your counter standee."
        >
          {/* Colour source toggle */}
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Colour source">
            <button
              type="button"
              role="radio"
              aria-checked={!useCustomColors}
              onClick={() => setUseCustomColors(false)}
              className={`min-h-11 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                !useCustomColors
                  ? 'border-white bg-white text-plug-black'
                  : 'border-plug-border text-neutral-300 hover:border-neutral-500'
              }`}
            >
              Use my card&apos;s colours
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={useCustomColors}
              onClick={() => setUseCustomColors(true)}
              className={`min-h-11 rounded-xl border px-4 py-2.5 text-sm font-semibold transition-colors ${
                useCustomColors
                  ? 'border-white bg-white text-plug-black'
                  : 'border-plug-border text-neutral-300 hover:border-neutral-500'
              }`}
            >
              Customize colours
            </button>
          </div>

          {useCustomColors && (
            <div className="mt-5 space-y-5 border-t border-plug-border pt-5">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Standee colour presets">
                {STANDEE_COLOR_PRESETS.map((preset) => {
                  const selected =
                    preset.backgroundColor === backgroundColor.toUpperCase() &&
                    preset.textColor === textColor.toUpperCase() &&
                    preset.highlightColor === highlightColor.toUpperCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        setBackgroundColor(preset.backgroundColor);
                        setTextColor(preset.textColor);
                        setHighlightColor(preset.highlightColor);
                      }}
                      className={`flex min-h-14 items-center gap-2 rounded-xl border p-2 text-left text-xs transition-colors ${
                        selected
                          ? 'border-white bg-white/10 text-white'
                          : 'border-plug-border text-neutral-300 hover:border-neutral-500'
                      }`}
                    >
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 text-xs font-bold"
                        style={{ backgroundColor: preset.backgroundColor, color: preset.highlightColor }}
                        aria-hidden="true"
                      >
                        Aa
                      </span>
                      <span className="leading-tight font-medium">{preset.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label htmlFor={bgColorId} className="flex items-center gap-3 text-sm text-neutral-300">
                  <input
                    id={bgColorId}
                    type="color"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value.toUpperCase())}
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-neutral-700 bg-black p-0.5"
                  />
                  Background
                </label>
                <label htmlFor={textColorId} className="flex items-center gap-3 text-sm text-neutral-300">
                  <input
                    id={textColorId}
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value.toUpperCase())}
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-neutral-700 bg-black p-0.5"
                  />
                  Primary text
                </label>
                <label htmlFor={highlightColorId} className="flex items-center gap-3 text-sm text-neutral-300">
                  <input
                    id={highlightColorId}
                    type="color"
                    value={highlightColor}
                    onChange={(e) => setHighlightColor(e.target.value.toUpperCase())}
                    className="h-11 w-11 shrink-0 cursor-pointer rounded-lg border border-neutral-700 bg-black p-0.5"
                  />
                  Highlight
                </label>
              </div>

              {!activeModel.passesAA && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-600/60 bg-amber-950/30 p-3 text-sm text-amber-100">
                  <span>Text contrast is low on this background. We automatically kept it readable.</span>
                  <button
                    type="button"
                    onClick={() => setTextColor(readableTextForBackground(backgroundColor))}
                    className="inline-flex min-h-9 items-center rounded-full bg-amber-400 px-3.5 text-xs font-semibold text-plug-black hover:bg-amber-300"
                  >
                    Fix contrast for me
                  </button>
                </div>
              )}

              <div>
                <button
                  type="button"
                  onClick={handleResetToCardColors}
                  className="text-xs font-medium text-plug-muted underline hover:text-white"
                >
                  Reset to my card&apos;s colours
                </button>
              </div>
            </div>
          )}

          {/* Layout Style Selector */}
          <div className="mt-5 border-t border-plug-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-plug-muted">Layout style</p>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Standee style">
              {STANDEE_STYLES.map((styleId) => {
                const selected = stylePreset === styleId;
                return (
                  <button
                    key={styleId}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setStylePreset(styleId)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-white bg-white/10 text-white'
                        : 'border-plug-border text-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <p className="text-sm font-semibold">{STYLE_LABELS[styleId].title}</p>
                    <p className="mt-0.5 text-xs text-plug-muted">{STYLE_LABELS[styleId].hint}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Logo Treatment */}
          <div className="mt-5 border-t border-plug-border pt-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-plug-muted">Logo style</p>
            <div className="mt-2.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Logo style">
              {STANDEE_LOGO_MODES.map((lMode) => {
                const selected = logoMode === lMode;
                return (
                  <button
                    key={lMode}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setLogoMode(lMode)}
                    className={`min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors ${
                      selected
                        ? 'border-white bg-white text-plug-black'
                        : 'border-plug-border text-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    {LOGO_MODE_LABELS[lMode]}
                  </button>
                );
              })}
            </div>
          </div>
        </Panel>

        {/* 3. Optional Text & Print Size Customization */}
        <AdvancedSection
          summary="Customize text, data notice & print size"
          hint="Edit the headline, mobile data instruction, or switch between 4×6 and A6."
        >
          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-plug-muted">Print size</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Print size">
                {STANDEE_SIZES.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    role="radio"
                    aria-checked={sizePreset === sz}
                    onClick={() => setSizePreset(sz)}
                    className={`rounded-xl border px-4 py-3 text-left text-sm transition-colors ${
                      sizePreset === sz
                        ? 'border-white bg-white/10 text-white'
                        : 'border-plug-border text-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <p className="font-semibold">{STANDEE_DIMENSIONS[sz].label}</p>
                    <p className="text-xs text-plug-muted">
                      Exports at {STANDEE_DIMENSIONS[sz].width * 2} × {STANDEE_DIMENSIONS[sz].height * 2} px
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor={headlineInputId} className="block text-sm font-medium text-neutral-200">
                {mode === 'nfc' ? 'NFC Tap headline' : 'QR Scan headline'}
              </label>
              <input
                id={headlineInputId}
                type="text"
                maxLength={48}
                value={mode === 'nfc' ? nfcHeadline : qrHeadline}
                onChange={(e) =>
                  mode === 'nfc' ? setNfcHeadline(e.target.value) : setQrHeadline(e.target.value)
                }
                placeholder={
                  mode === 'nfc'
                    ? DEFAULT_NFC_HEADLINE.replace('\n', ' ')
                    : DEFAULT_QR_HEADLINE.replace('\n', ' ')
                }
                className={`${inputClass} mt-1.5 text-sm`}
              />
            </div>

            <div>
              <label htmlFor={subtitleInputId} className="block text-sm font-medium text-neutral-200">
                Reward subtitle
              </label>
              <input
                id={subtitleInputId}
                type="text"
                maxLength={90}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder={`Collect ${rewardThreshold} stamps & get ${(rewardLabel || 'a free reward').toLowerCase()}.`}
                className={`${inputClass} mt-1.5 text-sm`}
              />
            </div>

            <div className="rounded-xl border border-plug-border bg-black/30 p-4 space-y-3">
              <label htmlFor={dataNoticeToggleId} className="flex cursor-pointer items-center justify-between gap-3">
                <span className="text-sm font-semibold text-white">Show &ldquo;Mobile data required&rdquo; notice</span>
                <input
                  id={dataNoticeToggleId}
                  type="checkbox"
                  checked={showDataNotice}
                  onChange={(e) => setShowDataNotice(e.target.checked)}
                  className="h-5 w-5 accent-emerald-500"
                />
              </label>

              {showDataNotice && (
                <>
                  <div>
                    <label htmlFor={dataTitleInputId} className="block text-xs font-medium text-plug-muted">
                      Notice heading
                    </label>
                    <input
                      id={dataTitleInputId}
                      type="text"
                      maxLength={64}
                      value={dataNoticeTitle}
                      onChange={(e) => setDataNoticeTitle(e.target.value)}
                      placeholder={DEFAULT_DATA_NOTICE_TITLE}
                      className={`${inputClass} mt-1 text-sm`}
                    />
                  </div>
                  <div>
                    <label htmlFor={dataBodyInputId} className="block text-xs font-medium text-plug-muted">
                      Notice instruction
                    </label>
                    <input
                      id={dataBodyInputId}
                      type="text"
                      maxLength={110}
                      value={dataNoticeBody}
                      onChange={(e) => setDataNoticeBody(e.target.value)}
                      placeholder={
                        mode === 'nfc' ? DEFAULT_NFC_DATA_NOTICE_BODY : DEFAULT_QR_DATA_NOTICE_BODY
                      }
                      className={`${inputClass} mt-1 text-sm`}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </AdvancedSection>

        {canManage && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSavePreferences}
              disabled={isSaving}
              className={secondaryButtonClass}
            >
              {isSaving ? 'Saving…' : 'Save standee style'}
            </button>
            <span className="text-xs text-plug-muted">
              Saves your standee preferences without changing customers&apos; mobile cards.
            </span>
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Sticky Live Preview & Export Actions */}
      <div className="lg:col-span-5">
        <div className="sticky top-28 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-white">
              Live preview · {mode === 'nfc' ? 'NFC Tap' : 'QR Scan'}
            </p>
            <span className="font-mono text-xs text-plug-muted">
              {activeModel.dimensions.width * 2}×{activeModel.dimensions.height * 2} PNG
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-plug-border bg-black p-3 shadow-2xl">
            <StandeeArtworkSvg ref={activeSvgRef} model={activeModel} />
          </div>

          {/* Offscreen alternate-mode SVG for one-click "Download Both (Front & Back)" */}
          <div className="sr-only" aria-hidden="true">
            <StandeeArtworkSvg ref={secondarySvgRef} model={alternateModel} />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleDownloadSingle}
              disabled={isExporting !== null}
              className={`${primaryButtonClass} w-full`}
            >
              {isExporting === 'single'
                ? 'Rendering PNG…'
                : `Download ${mode === 'nfc' ? 'NFC Tap' : 'QR Scan'} PNG`}
            </button>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadBoth}
                disabled={isExporting !== null}
                className={`${secondaryButtonClass} w-full px-3 text-xs sm:text-sm`}
              >
                {isExporting === 'both' ? 'Exporting…' : 'Download Both (NFC + QR)'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className={`${secondaryButtonClass} w-full px-3 text-xs sm:text-sm`}
              >
                Print / Save PDF
              </button>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-plug-muted">
            Print at <strong>100% scale</strong> on 4&quot; × 6&quot; or A6 cardstock and slide into an acrylic tabletop
            standee. Place your programmed NTAG215 sticker centered behind the <strong>TAP HERE</strong> circle.
          </p>
        </div>
      </div>
    </div>
  );
}
