import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StandeeArtworkSvg } from '@/components/console/StandeeArtworkSvg';
import { buildQrSvgPath } from '@/lib/standee/qr';
import {
  DEFAULT_DATA_NOTICE_TITLE,
  resolveStandeeTheme,
  STANDEE_COLOR_PRESETS,
  STANDEE_DIMENSIONS,
} from '@/lib/standee/theme';
import { getContrastRatio } from '@/lib/brand/contrast';
import { ROUTES } from '@/lib/contracts';

describe('Counter Standee Theme & QR Engine', () => {
  it('inherits shop card colours, logo, reward, and social handle by default', () => {
    const model = resolveStandeeTheme({
      tenantName: 'The Caffeine Plug',
      slug: 'caffeine-plug',
      brand: {
        primaryColor: '#0D0D0D',
        accentColor: '#FFD100',
        tagline: 'YOUR DAILY DOSE // XX',
        logoUrl: '/brand/sticker_inverted.png',
        socialLinks: {
          instagram: { enabled: true, url: '@thecaffeineplug8400' },
        },
      },
      rewardThreshold: 10,
      rewardLabel: '1 free iced drink',
      siteUrl: 'https://card.thecaffeineplug.ph',
      mode: 'nfc',
    });

    expect(model.backgroundColor).toBe('#0D0D0D');
    expect(model.highlightColor).toBe('#FFD100');
    expect(model.isDark).toBe(true);
    expect(model.passesAA).toBe(true);
    expect(model.logoUrl).toBe('/brand/sticker_inverted.png');
    expect(model.headlineLines).toEqual(['TAP FOR YOUR', 'LOYALTY CARD']);
    expect(model.subtitle).toBe('Collect 10 stamps & get 1 free iced drink.');
    expect(model.dataNoticeTitle).toBe(DEFAULT_DATA_NOTICE_TITLE);
    expect(model.footerLeft).toBe('@THECAFFEINEPLUG8400');
    expect(model.footerRight).toBe('YOUR DAILY DOSE // XX');
    expect(model.qrTargetUrl).toBe('https://card.thecaffeineplug.ph/s/caffeine-plug');
  });

  it('derives readable light-theme colours and enforces WCAG AA fallback on low-contrast custom overrides', () => {
    const lightModel = resolveStandeeTheme({
      tenantName: 'Cream Bakery',
      slug: 'cream-bakery',
      brand: { primaryColor: '#F6EFE4', accentColor: '#5A3A22' },
      rewardThreshold: 8,
      rewardLabel: 'Free pastry',
      siteUrl: 'https://example.com',
      mode: 'qr',
    });

    expect(lightModel.isDark).toBe(false);
    expect(lightModel.textColor).toBe('#111111');
    expect(getContrastRatio(lightModel.textColor, lightModel.backgroundColor)).toBeGreaterThanOrEqual(4.5);

    // Low-contrast override (#1A1A1A text on #0D0D0D background) triggers automatic readable fallback
    const lowContrast = resolveStandeeTheme({
      tenantName: 'Dark Shop',
      slug: 'dark-shop',
      brand: { primaryColor: '#0D0D0D', accentColor: '#FFFFFF' },
      rewardThreshold: 10,
      rewardLabel: 'Free coffee',
      siteUrl: 'https://example.com',
      mode: 'nfc',
      overrides: {
        useCustomColors: true,
        backgroundColor: '#0D0D0D',
        textColor: '#1A1A1A',
        highlightColor: '#FFD100',
      },
    });

    expect(lowContrast.passesAA).toBe(false);
    expect(lowContrast.textColor).toBe('#F4F1EA');
    expect(lowContrast.highlightColor).toBe('#FFD100');
  });

  it('guarantees >= 4.5:1 WCAG AA contrast across all curated standee colour presets', () => {
    for (const preset of STANDEE_COLOR_PRESETS) {
      const ratio = getContrastRatio(preset.textColor, preset.backgroundColor);
      expect(ratio, `Preset ${preset.name} failed AA contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('generates a deterministic vector QR matrix path for the shop onboarding URL', () => {
    const qr1 = buildQrSvgPath('https://card.thecaffeineplug.ph/s/caffeine-plug');
    const qr2 = buildQrSvgPath('https://card.thecaffeineplug.ph/s/caffeine-plug');
    expect(qr1.viewBoxSize).toBeGreaterThan(25);
    expect(qr1.pathData.startsWith('M')).toBe(true);
    expect(qr1).toEqual(qr2);
  });

  it('exposes the standee console route helper', () => {
    expect(ROUTES.staff.standee('caffeine-plug')).toBe('/staff/caffeine-plug/settings/standee');
  });
});

describe('StandeeArtworkSvg rendering', () => {
  it('renders NFC Tap mode with tap target, data notice, and iPhone/Android placement tips', () => {
    const model = resolveStandeeTheme({
      tenantName: 'The Caffeine Plug',
      slug: 'caffeine-plug',
      brand: { primaryColor: '#0D0D0D', accentColor: '#FFD100' },
      rewardThreshold: 10,
      rewardLabel: '1 free iced drink',
      siteUrl: 'https://card.thecaffeineplug.ph',
      mode: 'nfc',
    });

    const markup = renderToStaticMarkup(React.createElement(StandeeArtworkSvg, { model }));
    expect(markup).toContain('viewBox="0 0 1200 1800"');
    expect(markup).toContain('TAP FOR YOUR');
    expect(markup).toContain('LOYALTY CARD');
    expect(markup).toContain('TAP HERE');
    expect(markup).toContain('HOLD PHONE FOR 1 SEC');
    expect(markup).toContain('MUST HAVE MOBILE DATA IN ORDER TO WORK');
    expect(markup).toContain('IPHONE');
    expect(markup).toContain('ANDROID');
    expect(markup).not.toContain('SCAN WITH PHONE CAMERA');
  });

  it('renders QR Scan mode for non-NFC phones with vector QR modules and Member QR stamp steps', () => {
    const model = resolveStandeeTheme({
      tenantName: 'Matcha Club',
      slug: 'matcha-club',
      brand: { primaryColor: '#1F3A2B', accentColor: '#C5E898' },
      rewardThreshold: 6,
      rewardLabel: 'Free ceremonial matcha',
      siteUrl: 'https://card.thecaffeineplug.ph',
      mode: 'qr',
      overrides: {
        stylePreset: 'editorial',
        sizePreset: 'a6',
      },
    });

    expect(model.dimensions).toEqual(STANDEE_DIMENSIONS.a6);
    const markup = renderToStaticMarkup(React.createElement(StandeeArtworkSvg, { model }));
    expect(markup).toContain('viewBox="0 0 1240 1748"');
    expect(markup).toContain('SCAN FOR YOUR');
    expect(markup).toContain('SCAN WITH PHONE CAMERA');
    expect(markup).toContain('shape-rendering="crispEdges"');
    expect(markup).toContain('1. OPEN CAMERA');
    expect(markup).toContain('2. COLLECT STAMPS');
    expect(markup).toContain('Show Member QR');
    expect(markup).toContain('MUST HAVE MOBILE DATA IN ORDER TO WORK');
    expect(markup).not.toContain('HOLD PHONE FOR 1 SEC');
  });
});
