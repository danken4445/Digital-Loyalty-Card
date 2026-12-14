import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  cardPaletteVars,
  deriveCardPalette,
  getContrastRatio,
  resolveCardTheme,
} from '@/lib/brand/contrast';
import {
  extractLogoPaletteFromRgba,
  type LogoPaletteResult,
} from '@/lib/brand/logoPalette';
import { COLOUR_PRESETS, BrandSettingsForm } from '@/components/console/BrandSettingsForm';
import { CustomerCardPreview } from '@/components/console/CustomerCardPreview';
import { MilestoneRewardPanel } from '@/components/card/MilestoneRewardPanel';
import { OnboardingCard } from '@/components/card/OnboardingCard';
import { StampGrid } from '@/components/card/StampGrid';
import { WalletCardStack } from '@/components/wallet/WalletCardStack';

(globalThis as unknown as { React: typeof React }).React = React;

/** Helper to paint rectangular blocks into an RGBA pixel buffer for deterministic logo tests. */
function createSyntheticLogo(
  width: number,
  height: number,
  fillRgba: [number, number, number, number],
  rects: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    rgba: [number, number, number, number];
  }>,
): { data: Uint8ClampedArray; width: number; height: number } {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = fillRgba[0];
    data[i * 4 + 1] = fillRgba[1];
    data[i * 4 + 2] = fillRgba[2];
    data[i * 4 + 3] = fillRgba[3];
  }
  for (const rect of rects) {
    for (let y = rect.y; y < Math.min(height, rect.y + rect.h); y++) {
      for (let x = rect.x; x < Math.min(width, rect.x + rect.w); x++) {
        const idx = (y * width + x) * 4;
        data[idx] = rect.rgba[0];
        data[idx + 1] = rect.rgba[1];
        data[idx + 2] = rect.rgba[2];
        data[idx + 3] = rect.rgba[3];
      }
    }
  }
  return { data, width, height };
}

/** Euclidean RGB distance between two #RRGGBB hex strings. */
function hexDistance(hexA: string, hexB: string): number {
  const parse = (h: string) => [
    parseInt(h.slice(1, 3), 16),
    parseInt(h.slice(3, 5), 16),
    parseInt(h.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(hexA);
  const [r2, g2, b2] = parse(hexB);
  return Math.hypot((r1 ?? 0) - (r2 ?? 0), (g1 ?? 0) - (g2 ?? 0), (b1 ?? 0) - (b2 ?? 0));
}

describe('Adaptive Card Readability Palette (deriveCardPalette)', () => {
  it('guarantees WCAG AA (>= 4.5:1) text and muted ink contrast across every built-in preset including Cream, Clean white, and Sunset', () => {
    for (const preset of COLOUR_PRESETS) {
      const palette = deriveCardPalette({
        primaryColor: preset.primary,
        accentColor: preset.accent,
      });

      expect(
        getContrastRatio(palette.ink, palette.bg),
        `${preset.name}: ink (${palette.ink}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        getContrastRatio(palette.bodyInk, palette.bg),
        `${preset.name}: bodyInk (${palette.bodyInk}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(4.5);

      expect(
        getContrastRatio(palette.mutedInk, palette.bg),
        `${preset.name}: mutedInk (${palette.mutedInk}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(4.5);

      // Filled stamp circle must contrast visibly against card bg (>= 3:1) and its icon must be readable (>= 4.5:1)
      expect(
        getContrastRatio(palette.stampFilledBg, palette.bg),
        `${preset.name}: stampFilledBg (${palette.stampFilledBg}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(3.0);

      expect(
        getContrastRatio(palette.stampFilledFg, palette.stampFilledBg),
        `${preset.name}: stampFilledFg (${palette.stampFilledFg}) on stampFilledBg (${palette.stampFilledBg})`,
      ).toBeGreaterThanOrEqual(4.5);

      // Dashed reward slot ring & text must remain visible on light cards
      expect(
        getContrastRatio(palette.rewardSlotFg, palette.bg),
        `${preset.name}: rewardSlotFg (${palette.rewardSlotFg}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        getContrastRatio(palette.rewardSlotBorder, palette.bg),
        `${preset.name}: rewardSlotBorder (${palette.rewardSlotBorder}) on bg (${palette.bg})`,
      ).toBeGreaterThanOrEqual(2.5);
    }
  });

  it('recovers readable filled stamps and text even when owner picks near-white accent on white background', () => {
    const palette = deriveCardPalette({
      primaryColor: '#FFFFFF',
      accentColor: '#FFF9C4', // pale yellow on white fails AA
    });

    expect(getContrastRatio(palette.ink, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(palette.bodyInk, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(palette.mutedInk, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(palette.stampFilledBg, '#FFFFFF')).toBeGreaterThanOrEqual(3.0);
    expect(getContrastRatio(palette.stampFilledFg, palette.stampFilledBg)).toBeGreaterThanOrEqual(4.5);
  });

  it('preserves classic dark streetwear defaults for Tenant #1 empty brand config', () => {
    const theme = resolveCardTheme({});
    const palette = deriveCardPalette(theme);

    expect(palette.isDark).toBe(true);
    expect(palette.bg).toBe('#0A0A0A');
    expect(palette.ink).toBe('#FFFFFF');
    expect(palette.bodyInk).toBe('#FFFFFF');
    expect(palette.stampFilledBg).toBe('#FFFFFF');
    expect(palette.stampFilledFg).toBe('#0A0A0A');
  });
});

describe('Logo Color Palette Analyzer (extractLogoPaletteFromRgba)', () => {
  it('extracts crimson red and palm green from a white-background logo (Isla case) and builds 3-4 WCAG AA presets', () => {
    // 40x40 white canvas (#FFFFFF), crimson wordmark (#C81D25), anti-aliased pink edge (#EDA4A8), palm green (#1F5E3B)
    const logo = createSyntheticLogo(40, 40, [255, 255, 255, 255], [
      { x: 8, y: 20, w: 24, h: 10, rgba: [200, 29, 37, 255] }, // 240 px crimson red
      { x: 8, y: 19, w: 24, h: 1, rgba: [237, 164, 168, 255] }, // 24 px anti-aliased pink border
      { x: 18, y: 8, w: 10, h: 8, rgba: [31, 94, 59, 255] }, // 80 px palm green
    ]);

    const result: LogoPaletteResult = extractLogoPaletteFromRgba(logo.data, logo.width, logo.height);

    expect(result.presets.length).toBeGreaterThanOrEqual(3);
    expect(result.presets.length).toBeLessThanOrEqual(4);

    // Every generated preset must meet WCAG AA normal text contrast (>= 4.5:1)
    for (const preset of result.presets) {
      expect(
        getContrastRatio(preset.accent, preset.primary),
        `Preset "${preset.name}" (${preset.accent} on ${preset.primary})`,
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Swatches should capture a color close to crimson (#C81D25) and a color close to palm green (#1F5E3B)
    const hasCrimson = result.swatches.some((hex) => hexDistance(hex, '#C81D25') < 45);
    const hasPalmGreen = result.swatches.some((hex) => hexDistance(hex, '#1F5E3B') < 55);
    expect(hasCrimson).toBe(true);
    expect(hasPalmGreen).toBe(true);

    // Auto-applied first preset should use the crimson brand family rather than plain black-on-white
    const first = result.presets[0]!;
    const firstUsesBrandHue =
      hexDistance(first.accent, '#C81D25') < 75 || hexDistance(first.primary, '#C81D25') < 75;
    expect(firstUsesBrandHue).toBe(true);
  });

  it('puts a dark background preset first when the logo itself has a dark badge backdrop', () => {
    // Dark navy badge (#102038) with warm gold emblem (#F5C242)
    const logo = createSyntheticLogo(36, 36, [16, 32, 56, 255], [
      { x: 10, y: 10, w: 16, h: 16, rgba: [245, 194, 66, 255] },
    ]);

    const result = extractLogoPaletteFromRgba(logo.data, logo.width, logo.height);

    expect(result.presets.length).toBeGreaterThanOrEqual(3);
    const first = result.presets[0]!;
    expect(hexDistance(first.primary, '#102038')).toBeLessThan(45);
    expect(getContrastRatio(first.accent, first.primary)).toBeGreaterThanOrEqual(4.5);
  });

  it('handles monochrome or transparent logos cleanly with valid WCAG AA presets', () => {
    // Transparent canvas with near-black (#18181B) monogram
    const logo = createSyntheticLogo(32, 32, [0, 0, 0, 0], [
      { x: 8, y: 8, w: 16, h: 16, rgba: [24, 24, 27, 255] },
    ]);

    const result = extractLogoPaletteFromRgba(logo.data, logo.width, logo.height);
    expect(result.presets.length).toBeGreaterThanOrEqual(3);
    for (const preset of result.presets) {
      expect(getContrastRatio(preset.accent, preset.primary)).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Light-Card Component Readability Rendering', () => {
  it('renders StampGrid and CustomerCardPreview on Clean White without hardcoded white-on-white counter or reward slot classes', () => {
    const whiteBrand = {
      primaryColor: '#FFFFFF',
      accentColor: '#111111',
      tagline: 'Not just a coffee, but a community',
    };
    const palette = deriveCardPalette(whiteBrand);

    const gridHtml = renderToStaticMarkup(
      React.createElement(StampGrid, {
        availableStamps: 5,
        rewardThreshold: 10,
        rewardLabel: 'Free Coffee',
        palette,
      }),
    );

    // StampGrid must apply dark readable inline color for the stamp count and reward slot on Clean White
    expect(gridHtml).not.toContain('border-white/60 text-white');
    expect(gridHtml.toLowerCase()).toContain(palette.ink.toLowerCase());

    const previewHtml = renderToStaticMarkup(
      React.createElement(CustomerCardPreview, {
        tenantId: '7c1f0000-0000-4000-8000-000000000099',
        tenantName: 'Isla Del Cafe',
        brand: whiteBrand,
        rewardThreshold: 10,
        rewardLabel: 'Free Coffee',
      }),
    );

    // Metadata values like Card #A1B2C3D4 must not rely on hardcoded text-white on a white card
    expect(previewHtml).toContain('Card #A1B2C3D4');
    expect(previewHtml).not.toMatch(/text-white[^>]*>Card #A1B2C3D4/);

    // OnboardingCard and WalletCardStack also adapt cleanly to Cream / Clean White brands
    const creamTheme = resolveCardTheme({ primaryColor: '#F6EFE4', accentColor: '#5A3A22' });
    const onboardingHtml = renderToStaticMarkup(
      React.createElement(OnboardingCard, {
        pageLabel: 'Isla Loyalty Card',
        title: 'Get a loyalty card at Isla',
        lines: ['Collect 10 stamps, get Free Coffee.'],
        theme: creamTheme,
        children: React.createElement('span', null, 'CTA'),
      }),
    );
    expect(onboardingHtml).toContain('--card-pill-bg:#5A3A22');

    const walletHtml = renderToStaticMarkup(
      React.createElement(WalletCardStack, {
        cards: [
          {
            tenantId: '7c1f0000-0000-4000-8000-000000000099',
            tenantSlug: 'isla-del-cafe',
            tenantName: 'Isla Del Cafe',
            totalStamps: 15,
            availableStamps: 5,
            rewardThreshold: 10,
            rewardLabel: 'Free Coffee',
            lastStampedAt: '2026-12-01T00:00:00Z',
            addedAt: '2026-11-01T00:00:00Z',
            cardsCompleted: 1,
            brand: { primaryColor: '#FFFFFF', accentColor: '#FFF9C4' }, // low-contrast accent recovered
          },
        ],
      }),
    );
    expect(walletHtml).toContain('Isla Del Cafe');
    // Progress bar should not use unreadable #FFF9C4 on #FFFFFF
    expect(walletHtml).not.toContain('background-color:#FFF9C4');
  });

  it('renders "From your logo" style presets inside BrandSettingsForm when initialLogoPalette is supplied', () => {
    const samplePalette: LogoPaletteResult = {
      presets: [
        { id: 'logo-light', name: 'Logo Light', primary: '#FAF4F2', accent: '#B81D24' },
        { id: 'logo-bold', name: 'Logo Bold', primary: '#9E171E', accent: '#FAF4F2' },
        { id: 'logo-accent', name: 'Logo Accent', primary: '#1B5234', accent: '#F2F7F4' },
      ],
      swatches: ['#C81D25', '#1F5E3B', '#FAF4F2'],
    };

    const formHtml = renderToStaticMarkup(
      React.createElement(BrandSettingsForm, {
        slug: 'isla-del-cafe',
        tenantId: '7c1f0000-0000-4000-8000-000000000099',
        tenantName: 'Isla Del Cafe',
        canManage: true,
        initialBrand: {
          primaryColor: '#FAF4F2',
          accentColor: '#B81D24',
          logoUrl: 'https://cdn.example.com/isla.png',
        },
        rewardThreshold: 10,
        rewardLabel: 'Free Coffee',
        initialLogoPalette: samplePalette,
      }),
    );

    expect(formHtml).toContain('From your logo');
    expect(formHtml).toContain('Logo Light');
    expect(formHtml).toContain('Logo Bold');
    expect(formHtml).toContain('Logo Accent');
  });

  it('derives WCAG AA-compliant success and warning status tokens for both light and dark CMS themes', () => {
    const themes = [
      { name: 'Cream Light', primaryColor: '#FBF6EE', accentColor: '#5A3A22' },
      { name: 'Clean White', primaryColor: '#FFFFFF', accentColor: '#111111' },
      { name: 'Pastel Blush', primaryColor: '#FCE7F3', accentColor: '#831843' },
      { name: 'Plug Dark', primaryColor: '#0A0A0A', accentColor: '#FFFFFF' },
      { name: 'Navy Dark', primaryColor: '#1B2A4A', accentColor: '#F5C242' },
    ];

    for (const brand of themes) {
      const palette = deriveCardPalette(brand);
      expect(getContrastRatio(palette.successFg, palette.successBg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(palette.successMutedFg, palette.successBg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(palette.warningFg, palette.warningBg)).toBeGreaterThanOrEqual(4.5);
      expect(getContrastRatio(palette.warningMutedFg, palette.warningBg)).toBeGreaterThanOrEqual(4.5);

      const vars = cardPaletteVars(palette);
      expect(vars['--card-success-bg']).toBe(palette.successBg);
      expect(vars['--card-success-fg']).toBe(palette.successFg);
      expect(vars['--card-warning-bg']).toBe(palette.warningBg);
      expect(vars['--card-warning-fg']).toBe(palette.warningFg);
    }
  });

  it('renders MilestoneRewardPanel using adaptive CSS variables instead of dark-only emerald/violet classes', () => {
    const claimedHtml = renderToStaticMarkup(
      React.createElement(MilestoneRewardPanel, {
        tenantSlug: 'isla-del-cafe',
        step: 5,
        label: '50% OFF',
        isEligible: true,
        isClaimed: true,
      }),
    );

    expect(claimedHtml).toContain('--card-success-bg');
    expect(claimedHtml).toContain('--card-success-fg');
    expect(claimedHtml).toContain('--card-success-muted');
    expect(claimedHtml).not.toContain('text-emerald-300');
    expect(claimedHtml).not.toContain('bg-emerald-950');

    const eligibleHtml = renderToStaticMarkup(
      React.createElement(MilestoneRewardPanel, {
        tenantSlug: 'isla-del-cafe',
        step: 5,
        label: '50% OFF',
        isEligible: true,
        isClaimed: false,
      }),
    );

    expect(eligibleHtml).toContain('--card-surface');
    expect(eligibleHtml).toContain('--card-pill-bg');
    expect(eligibleHtml).not.toContain('from-violet-950');
  });
});
