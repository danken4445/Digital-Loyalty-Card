import React, { forwardRef, useId, useMemo } from 'react';
import { buildQrSvgPath } from '@/lib/standee/qr';
import type { ResolvedStandeeModel } from '@/lib/standee/theme';

export interface StandeeArtworkSvgProps {
  model: ResolvedStandeeModel;
  className?: string;
}

const DISPLAY_FONT = "var(--font-display), 'Oswald', 'Anton', Impact, 'Arial Narrow Bold', sans-serif";
const BODY_FONT = "var(--font-sans), 'Space Grotesk', system-ui, -apple-system, sans-serif";
const MONO_FONT = "ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace";

/** Auto-shrinks headline font size if an owner types a longer custom headline so it never clips. */
function computeHeadlineFontSize(lines: [string, string], maxWidth: number): number {
  const longest = Math.max(lines[0].length, lines[1].length, 8);
  const estimated = Math.floor((maxWidth / longest) * 1.82);
  return Math.max(76, Math.min(126, estimated));
}

/** Splits a short sentence into two balanced SVG lines for crisp card copy wrapping. */
function wrapTwoLines(text: string, maxCharsPerLine: number): [string, string] {
  const trimmed = text.trim();
  if (trimmed.length <= maxCharsPerLine) return [trimmed, ''];
  const words = trimmed.split(/\s+/);
  let line1 = '';
  let idx = 0;
  while (idx < words.length) {
    const candidate = line1 ? `${line1} ${words[idx]}` : words[idx]!;
    if (candidate.length > maxCharsPerLine && line1) break;
    line1 = candidate;
    idx++;
  }
  return [line1, words.slice(idx).join(' ')];
}

/**
 * Pure vector `<svg>` master artwork for both NFC Tap and QR Scan (Non-NFC) counter standees.
 * Used identically for the live preview, 600-DPI PNG canvas rasterization, and 100%-scale print output.
 */
export const StandeeArtworkSvg = forwardRef<SVGSVGElement, StandeeArtworkSvgProps>(
  function StandeeArtworkSvg({ model, className = 'w-full h-auto block' }, ref) {
    const uid = useId().replace(/:/g, '');
    const logoClipId = `standee-logo-clip-${uid}`;

    const { width: W, height: H } = model.dimensions;
    const cx = W / 2;
    const padX = 92;
    const contentW = W - padX * 2;
    const isBold = model.stylePreset === 'bold';
    const isEditorial = model.stylePreset === 'editorial';

    const cardRadius = isBold ? 6 : isEditorial ? 24 : 14;
    const outerInset = isBold ? 28 : 36;

    const qrData = useMemo(
      () => (model.mode === 'qr' ? buildQrSvgPath(model.qrTargetUrl, 2) : null),
      [model.mode, model.qrTargetUrl],
    );

    const headlineFontSize = computeHeadlineFontSize(model.headlineLines, contentW);
    const headlineLine1Y = Math.round(H * 0.258);
    const headlineLine2Y = headlineLine1Y + Math.round(headlineFontSize * 0.98);
    const subtitleY = headlineLine2Y + 56;

    const centerVisualY = Math.round(H * 0.515);
    const dataNoticeY = Math.round(H * 0.708);
    const dataNoticeH = 120;
    const helperCardsY = model.showDataNotice ? dataNoticeY + dataNoticeH + 22 : Math.round(H * 0.74);
    const helperCardsH = 148;
    const footerLineY = H - 122;
    const footerTextY = H - 76;

    // Header brand lockup positioning
    const headerY = isBold ? 104 : 108;
    const showLogo = model.logoMode !== 'none';
    const logoSize = 68;
    const upperShopName = model.shopName.toUpperCase();
    const approxTextWidth = upperShopName.length * 19;
    const lockupGap = 18;
    const lockupTotalW = showLogo ? logoSize + lockupGap + approxTextWidth : approxTextWidth;
    const lockupStartX = Math.max(padX, cx - lockupTotalW / 2);

    // Helper card copy per mode
    const leftCardTitle = model.mode === 'nfc' ? 'IPHONE' : '1. OPEN CAMERA';
    const leftCardCopy =
      model.mode === 'nfc'
        ? 'Tap the top-back edge near the camera, then open the link.'
        : 'Point your phone camera at the QR code above and tap the link.';

    const rightCardTitle = model.mode === 'nfc' ? 'ANDROID' : '2. COLLECT STAMPS';
    const rightCardCopy =
      model.mode === 'nfc'
        ? 'Ensure NFC is ON, then tap the center-back of your phone.'
        : 'Tap "Show Member QR" on your card so the barista can stamp it.';

    const [leftL1, leftL2] = wrapTwoLines(leftCardCopy, 33);
    const [rightL1, rightL2] = wrapTwoLines(rightCardCopy, 33);
    const [subL1, subL2] = wrapTwoLines(model.subtitle, 54);

    const halfCardGap = 20;
    const halfCardW = (contentW - halfCardGap) / 2;

    return (
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${model.shopName} ${model.mode === 'nfc' ? 'NFC Tap' : 'QR Scan'} counter standee preview`}
        className={className}
      >
        <defs>
          <clipPath id={logoClipId}>
            <rect x={lockupStartX} y={headerY - logoSize / 2} width={logoSize} height={logoSize} rx={isBold ? 8 : 34} />
          </clipPath>
        </defs>

        {/* Canvas background */}
        <rect x="0" y="0" width={W} height={H} fill={model.backgroundColor} />

        {/* Style-specific outer framing */}
        {isBold ? (
          <>
            <rect x="0" y="0" width={W} height="18" fill={model.highlightColor} />
            <rect x="0" y={H - 18} width={W} height="18" fill={model.highlightColor} />
            <rect
              x={outerInset}
              y={outerInset + 8}
              width={W - outerInset * 2}
              height={H - (outerInset + 8) * 2}
              fill="none"
              stroke={model.borderColor}
              strokeWidth="4"
            />
          </>
        ) : isEditorial ? (
          <rect
            x={outerInset}
            y={outerInset}
            width={W - outerInset * 2}
            height={H - outerInset * 2}
            rx="28"
            fill="none"
            stroke={model.borderColor}
            strokeWidth="2"
          />
        ) : (
          <rect
            x={outerInset}
            y={outerInset}
            width={W - outerInset * 2}
            height={H - outerInset * 2}
            fill="none"
            stroke={model.borderColor}
            strokeWidth="2"
          />
        )}

        {/* 1. TOP BRAND HEADER */}
        <g>
          {showLogo &&
            (model.logoUrl ? (
              <g>
                {model.logoMode === 'badge' && (
                  <rect
                    x={lockupStartX}
                    y={headerY - logoSize / 2}
                    width={logoSize}
                    height={logoSize}
                    rx={isBold ? 8 : 34}
                    fill={model.surfaceColor}
                    stroke={model.borderColor}
                    strokeWidth="2"
                  />
                )}
                <image
                  href={model.logoUrl}
                  x={lockupStartX}
                  y={headerY - logoSize / 2}
                  width={logoSize}
                  height={logoSize}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={model.logoMode === 'badge' ? `url(#${logoClipId})` : undefined}
                  style={
                    model.logoMode === 'knockout-light'
                      ? { filter: 'invert(1)', mixBlendMode: 'screen' }
                      : undefined
                  }
                />
              </g>
            ) : (
              <g>
                <rect
                  x={lockupStartX}
                  y={headerY - logoSize / 2}
                  width={logoSize}
                  height={logoSize}
                  rx={isBold ? 8 : 34}
                  fill={model.surfaceColor}
                  stroke={model.highlightColor}
                  strokeWidth="2.5"
                />
                <text
                  x={lockupStartX + logoSize / 2}
                  y={headerY + 9}
                  textAnchor="middle"
                  fill={model.highlightColor}
                  fontFamily={DISPLAY_FONT}
                  fontWeight="700"
                  fontSize="28"
                  letterSpacing="2"
                >
                  {model.shopInitials}
                </text>
              </g>
            ))}

          <text
            x={showLogo ? lockupStartX + logoSize + lockupGap : cx}
            y={headerY + 9}
            textAnchor={showLogo ? 'start' : 'middle'}
            fill={model.textColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="24"
            letterSpacing="6"
          >
            {upperShopName}
          </text>

          <line
            x1={padX}
            y1={headerY + 58}
            x2={W - padX}
            y2={headerY + 58}
            stroke={model.borderColor}
            strokeWidth={isBold ? '3' : '1.5'}
          />
        </g>

        {/* 2. HERO HEADLINE & REWARD SUBTITLE */}
        <g>
          <text
            x={cx}
            y={headlineLine1Y - 122}
            textAnchor="middle"
            fill={model.mutedTextColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="19"
            letterSpacing="4.5"
          >
            {model.eyebrow}
          </text>

          <text
            x={cx}
            y={headlineLine1Y}
            textAnchor="middle"
            fill={model.textColor}
            fontFamily={DISPLAY_FONT}
            fontWeight="700"
            fontSize={headlineFontSize}
            letterSpacing="2"
          >
            {model.headlineLines[0].toUpperCase()}
          </text>

          {model.headlineLines[1] && (
            <text
              x={cx}
              y={headlineLine2Y}
              textAnchor="middle"
              fill={model.highlightColor}
              fontFamily={DISPLAY_FONT}
              fontWeight="700"
              fontSize={headlineFontSize}
              letterSpacing="2"
            >
              {model.headlineLines[1].toUpperCase()}
            </text>
          )}

          <text
            x={cx}
            y={subtitleY}
            textAnchor="middle"
            fill={model.mutedTextColor}
            fontFamily={BODY_FONT}
            fontWeight="500"
            fontSize="28"
          >
            {subL1}
          </text>
          {subL2 && (
            <text
              x={cx}
              y={subtitleY + 36}
              textAnchor="middle"
              fill={model.mutedTextColor}
              fontFamily={BODY_FONT}
              fontWeight="500"
              fontSize="28"
            >
              {subL2}
            </text>
          )}
        </g>

        {/* 3. CENTERPIECE: NFC TAP TARGET OR QR SCAN CARD */}
        {model.mode === 'nfc' ? (
          <g transform={`translate(${cx}, ${centerVisualY})`}>
            {/* Outer subtle dashed alignment ring */}
            <circle
              cx="0"
              cy="0"
              r="204"
              fill="none"
              stroke={isBold ? model.highlightColor : model.textColor}
              strokeOpacity={isBold ? 0.8 : 0.28}
              strokeWidth={isBold ? '4' : '2.2'}
              strokeDasharray="10 10"
            />
            {/* Inner circular target pad */}
            <circle
              cx="0"
              cy="0"
              r="172"
              fill={model.surfaceColor}
              stroke={model.textColor}
              strokeWidth={isBold ? '5' : '3'}
            />
            {/* Contactless NFC Waves Icon */}
            <g transform="translate(-52, -108) scale(1.65)" fill="none">
              <circle cx="19" cy="32" r="5" fill={model.highlightColor} />
              <path
                d="M29 22a14 14 0 0 1 0 20"
                stroke={model.textColor}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M38 15a24 24 0 0 1 0 34"
                stroke={model.highlightColor}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
              <path
                d="M47 8a34 34 0 0 1 0 48"
                stroke={model.textColor}
                strokeWidth="4.2"
                strokeLinecap="round"
              />
            </g>
            {/* TAP HERE label */}
            <text
              x="0"
              y="62"
              textAnchor="middle"
              fill={model.textColor}
              fontFamily={DISPLAY_FONT}
              fontWeight="700"
              fontSize="52"
              letterSpacing="2.5"
            >
              TAP HERE
            </text>
            <text
              x="0"
              y="98"
              textAnchor="middle"
              fill={model.mutedTextColor}
              fontFamily={MONO_FONT}
              fontWeight="700"
              fontSize="16"
              letterSpacing="3"
            >
              HOLD PHONE FOR 1 SEC
            </text>
          </g>
        ) : (
          <g transform={`translate(${cx}, ${centerVisualY})`}>
            {/* Outer subtle frame around QR */}
            <rect
              x="-214"
              y="-226"
              width="428"
              height="454"
              rx={cardRadius + 6}
              fill={model.surfaceColor}
              stroke={isBold ? model.highlightColor : model.borderColor}
              strokeWidth={isBold ? '4' : '2'}
            />
            {/* Pure white high-contrast QR quiet zone pad for guaranteed scannability */}
            <rect
              x="-182"
              y="-196"
              width="364"
              height="364"
              rx={isBold ? 6 : 14}
              fill="#FFFFFF"
            />
            {qrData && (
              <svg
                x="-170"
                y="-184"
                width="340"
                height="340"
                viewBox={`0 0 ${qrData.viewBoxSize} ${qrData.viewBoxSize}`}
                shapeRendering="crispEdges"
              >
                <rect width={qrData.viewBoxSize} height={qrData.viewBoxSize} fill="#FFFFFF" />
                <path d={qrData.pathData} fill="#0A0A0A" />
              </svg>
            )}
            <text
              x="0"
              y="204"
              textAnchor="middle"
              fill={model.textColor}
              fontFamily={MONO_FONT}
              fontWeight="700"
              fontSize="16"
              letterSpacing="3"
            >
              SCAN WITH PHONE CAMERA
            </text>
          </g>
        )}

        {/* 4. MOBILE DATA REQUIREMENT CALLOUT */}
        {model.showDataNotice && (
          <g>
            <rect
              x={padX}
              y={dataNoticeY}
              width={contentW}
              height={dataNoticeH}
              rx={cardRadius}
              fill={model.surfaceColor}
              stroke={model.highlightColor}
              strokeWidth={isBold ? '4' : '2.5'}
            />
            {/* Signal / Data Icon */}
            <g transform={`translate(${padX + 42}, ${dataNoticeY + 34}) scale(1.95)`} fill="none">
              <path
                d="M2 8.82a15 15 0 0 1 20 0"
                stroke={model.highlightColor}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M5.5 12.5a10 10 0 0 1 13 0"
                stroke={model.highlightColor}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <path
                d="M9 16.2a5 5 0 0 1 6 0"
                stroke={model.highlightColor}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
              <circle cx="12" cy="19.5" r="1.8" fill={model.highlightColor} />
            </g>
            <text
              x={padX + 114}
              y={dataNoticeY + 56}
              textAnchor="start"
              fill={model.highlightColor}
              fontFamily={DISPLAY_FONT}
              fontWeight="700"
              fontSize="36"
              letterSpacing="1.2"
            >
              {model.dataNoticeTitle}
            </text>
            <text
              x={padX + 114}
              y={dataNoticeY + 92}
              textAnchor="start"
              fill={model.textColor}
              fontFamily={BODY_FONT}
              fontWeight="500"
              fontSize="22"
            >
              {model.dataNoticeBody}
            </text>
          </g>
        )}

        {/* 5. TWO-COLUMN HELPER CARDS */}
        <g>
          {/* Left Card */}
          <rect
            x={padX}
            y={helperCardsY}
            width={halfCardW}
            height={helperCardsH}
            rx={cardRadius}
            fill={model.surfaceColor}
            stroke={model.borderColor}
            strokeWidth={isBold ? '3' : '1.5'}
          />
          <text
            x={padX + 28}
            y={helperCardsY + 46}
            fill={model.textColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="17"
            letterSpacing="2.5"
          >
            {leftCardTitle}
          </text>
          <text
            x={padX + 28}
            y={helperCardsY + 84}
            fill={model.mutedTextColor}
            fontFamily={BODY_FONT}
            fontWeight="500"
            fontSize="21"
          >
            {leftL1}
          </text>
          {leftL2 && (
            <text
              x={padX + 28}
              y={helperCardsY + 116}
              fill={model.mutedTextColor}
              fontFamily={BODY_FONT}
              fontWeight="500"
              fontSize="21"
            >
              {leftL2}
            </text>
          )}

          {/* Right Card */}
          <rect
            x={padX + halfCardW + halfCardGap}
            y={helperCardsY}
            width={halfCardW}
            height={helperCardsH}
            rx={cardRadius}
            fill={model.surfaceColor}
            stroke={model.borderColor}
            strokeWidth={isBold ? '3' : '1.5'}
          />
          <text
            x={padX + halfCardW + halfCardGap + 28}
            y={helperCardsY + 46}
            fill={model.textColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="17"
            letterSpacing="2.5"
          >
            {rightCardTitle}
          </text>
          <text
            x={padX + halfCardW + halfCardGap + 28}
            y={helperCardsY + 84}
            fill={model.mutedTextColor}
            fontFamily={BODY_FONT}
            fontWeight="500"
            fontSize="21"
          >
            {rightL1}
          </text>
          {rightL2 && (
            <text
              x={padX + halfCardW + halfCardGap + 28}
              y={helperCardsY + 116}
              fill={model.mutedTextColor}
              fontFamily={BODY_FONT}
              fontWeight="500"
              fontSize="21"
            >
              {rightL2}
            </text>
          )}
        </g>

        {/* 6. MINIMAL FOOTER */}
        <g>
          <line
            x1={padX}
            y1={footerLineY}
            x2={W - padX}
            y2={footerLineY}
            stroke={model.borderColor}
            strokeWidth={isBold ? '3' : '1.5'}
          />
          <text
            x={padX}
            y={footerTextY}
            textAnchor="start"
            fill={model.textColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="18"
            letterSpacing="3"
          >
            {model.footerLeft}
          </text>
          <text
            x={W - padX}
            y={footerTextY}
            textAnchor="end"
            fill={model.mutedTextColor}
            fontFamily={MONO_FONT}
            fontWeight="700"
            fontSize="18"
            letterSpacing="3"
          >
            {model.footerRight}
          </text>
        </g>
      </svg>
    );
  },
);
