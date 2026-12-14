import {
  DEFAULT_STAMP_ICON,
  isStampIconId,
  type StampIconId,
  type TenantBrand,
  type TenantSocialLinks,
} from '@/lib/contracts';

/**
 * WCAG AA Contrast and Dynamic Card Branding Engine.
 * Computes sRGB relative luminance and contrast ratios per W3C WCAG 2.1 specifications.
 * Enforces legibility for customer wallet cards across custom café palettes.
 */

export const DEFAULT_PRIMARY_COLOR = '#0A0A0A';
export const DEFAULT_ACCENT_COLOR = '#FFFFFF';
export const DEFAULT_TEXT_COLOR = '#FFFFFF';
export const DEFAULT_SUBTEXT_COLOR_DARK = '#A1A1AA';
export const DEFAULT_SUBTEXT_COLOR_LIGHT = '#71717A';
export const DEFAULT_SURFACE_DARK = '#141414';
export const DEFAULT_SURFACE_LIGHT = '#F4F4F5';
export const DEFAULT_BORDER_DARK = '#262626';
export const DEFAULT_BORDER_LIGHT = '#E4E4E7';
export const DEFAULT_LOGO_URL = '/brand/logo-circle-dark.png';

export const FALLBACK_DARK_TEXT = '#0A0A0A';
export const FALLBACK_LIGHT_TEXT = '#FFFFFF';

export const WCAG_AA_NORMAL_TEXT_RATIO = 4.5;
export const WCAG_AA_LARGE_TEXT_RATIO = 3.0;

export interface ResolvedCardTheme {
  primaryColor: string;
  accentColor: string;
  textColor: string;
  subtextColor: string;
  surfaceBg: string;
  cardBorder: string;
  logoUrl: string | null;
  cardArtUrl: string | null;
  tagline: string | null;
  stampIcon: StampIconId;
  socialReward: string;
  socialRewardEnabled: boolean;
  socialLinks: TenantSocialLinks;
  passesAA: boolean;
}

/**
 * Complete adaptive palette derived from a card's background and stamp/text colors.
 * Guarantees WCAG AA contrast (>= 4.5:1) for headlines, body values, secondary labels,
 * status pills, dashed reward slots, and filled stamp icons across light, bright, pastel, and dark cards.
 */
export interface DerivedCardPalette {
  /** True when white text has higher contrast than dark text on `bg`. */
  isDark: boolean;
  /** Card background color (#RRGGBB). */
  bg: string;
  /** Headline & primary brand accent text color (>= 4.5:1 against `bg`). */
  ink: string;
  /** High-contrast neutral body ink for factual values, headings, and counts (>= 4.5:1 against `bg`). */
  bodyInk: string;
  /** Secondary / muted ink for captions, labels, and progress copy (>= 4.5:1 against `bg`). */
  mutedInk: string;
  /** Subtle inner surface tint for badges, secondary buttons, and empty stamp slots. */
  surface: string;
  /** Slightly deeper/brighter inner surface for nested strips and controls. */
  elevatedSurface: string;
  /** Divider and subtle element border color. */
  border: string;
  /** Filled stamp circle & primary pill/CTA fill color (>= 3.0:1 against `bg`). */
  stampFilledBg: string;
  /** Icon/text color drawn inside `stampFilledBg` (>= 4.5:1 against `stampFilledBg`). */
  stampFilledFg: string;
  /** Empty stamp circle fill color. */
  stampEmptyBg: string;
  /** Empty stamp circle border color. */
  stampEmptyBorder: string;
  /** Ghost stamp icon color inside empty stamp slots. */
  stampEmptyFg: string;
  /** Dashed border color for unfilled milestone & final reward slots. */
  rewardSlotBorder: string;
  /** Text color for unfilled milestone & final reward slots (>= 4.5:1 against `bg`). */
  rewardSlotFg: string;
  /** Active badge/CTA fill color. */
  pillActiveBg: string;
  /** Active badge/CTA text color. */
  pillActiveFg: string;
  /** Secondary badge/button fill color. */
  pillSecondaryBg: string;
  /** Secondary badge/button border color. */
  pillSecondaryBorder: string;
  /** Secondary badge/button text color. */
  pillSecondaryFg: string;
  /** Adaptive success/claimed banner background harmonized with `bg`. */
  successBg: string;
  /** Adaptive success/claimed banner border color. */
  successBorder: string;
  /** Adaptive success/claimed banner primary text color (>= 4.5:1 against `successBg`). */
  successFg: string;
  /** Adaptive success/claimed banner secondary/badge text color (>= 4.5:1 against `successBg`). */
  successMutedFg: string;
  /** Adaptive warning banner background harmonized with `bg`. */
  warningBg: string;
  /** Adaptive warning banner border color. */
  warningBorder: string;
  /** Adaptive warning banner primary text color (>= 4.5:1 against `warningBg`). */
  warningFg: string;
  /** Adaptive warning banner secondary/body text color (>= 4.5:1 against `warningBg`). */
  warningMutedFg: string;
}

/**
 * Parses a 3- or 6-digit hex color string (with or without '#') into [R, G, B] channels (0..255).
 * Returns null if the string is not a valid hex color representation.
 */
export function parseHexColor(hex: string): [number, number, number] | null {
  if (!hex || typeof hex !== 'string') return null;
  let clean = hex.trim();
  if (clean.startsWith('#')) {
    clean = clean.slice(1);
  }
  if (!/^[0-9a-fA-F]{3}$|^[0-9a-fA-F]{6}$/.test(clean)) {
    return null;
  }
  if (clean.length === 3) {
    const c0 = clean.charAt(0);
    const c1 = clean.charAt(1);
    const c2 = clean.charAt(2);
    const r = parseInt(c0 + c0, 16);
    const g = parseInt(c1 + c1, 16);
    const b = parseInt(c2 + c2, 16);
    return [r, g, b];
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [r, g, b];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  const toHex = (n: number) => clamp(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Normalizes a hex color string into standard #RRGGBB uppercase format.
 * Returns null if the input is not a valid hex color.
 */
export function normalizeHexColor(hex: string): string | null {
  const rgb = parseHexColor(hex);
  if (!rgb) return null;
  return rgbToHex(rgb[0], rgb[1], rgb[2]);
}

/** Linearly blends two hex colors in sRGB space (`t = 0` returns `colorA`, `t = 1` returns `colorB`). */
export function mixHexColors(colorA: string, colorB: string, t: number): string {
  const a = parseHexColor(colorA);
  const b = parseHexColor(colorB);
  if (!a || !b) return normalizeHexColor(colorA) ?? DEFAULT_PRIMARY_COLOR;
  const ratio = Math.max(0, Math.min(1, t));
  return rgbToHex(
    a[0] + (b[0] - a[0]) * ratio,
    a[1] + (b[1] - a[1]) * ratio,
    a[2] + (b[2] - a[2]) * ratio,
  );
}

/** Converts sRGB channels (0..255) to HSL (`h` in 0..360, `s` in 0..1, `l` in 0..1). */
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;

  if (max === min) {
    return [0, 0, l];
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) {
    h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
  } else if (max === gn) {
    h = ((bn - rn) / d + 2) * 60;
  } else {
    h = ((rn - gn) / d + 4) * 60;
  }
  return [h, s, l];
}

/** Converts HSL (`h` in 0..360, `s` in 0..1, `l` in 0..1) back to sRGB channels (0..255). */
export function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const hn = (((h % 360) + 360) % 360) / 360;
  const sn = Math.max(0, Math.min(1, s));
  const ln = Math.max(0, Math.min(1, l));

  if (sn === 0) {
    const v = Math.round(ln * 255);
    return [v, v, v];
  }

  const hue2rgb = (p: number, q: number, tInput: number) => {
    let t = tInput;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
  const p = 2 * ln - q;

  return [
    Math.round(hue2rgb(p, q, hn + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, hn) * 255),
    Math.round(hue2rgb(p, q, hn - 1 / 3) * 255),
  ];
}

/**
 * Calculates sRGB relative luminance per WCAG 2.1.
 * Linearizes RGB channels with threshold 0.04045, formula L = 0.2126*R + 0.7152*G + 0.0722*B.
 * Returns a value in [0, 1] where 0 is darkest black and 1 is lightest white.
 */
export function getLuminance(hexColor: string): number {
  const rgb = parseHexColor(hexColor);
  if (!rgb) {
    return 0;
  }

  const [r, g, b] = rgb;
  const toLinear = (val: number) => {
    const c = val / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Calculates WCAG contrast ratio between two colors: (L1 + 0.05) / (L2 + 0.05)
 * where L1 is the lighter luminance. Returns a value between 1.0 and 21.0.
 */
export function getContrastRatio(color1: string, color2: string): number {
  const l1 = getLuminance(color1);
  const l2 = getLuminance(color2);

  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);

  const ratio = (lighter + 0.05) / (darker + 0.05);
  return Math.round(ratio * 100) / 100;
}

/**
 * Shifts `fgHex` darker or lighter along its own HSL hue until it achieves at least `minRatio`
 * WCAG contrast against `bgHex`, preserving brand hue while guaranteeing readability.
 */
export function ensureContrastColor(
  fgHex: string,
  bgHex: string,
  minRatio: number = WCAG_AA_NORMAL_TEXT_RATIO,
): string {
  const cleanBg = normalizeHexColor(bgHex) ?? DEFAULT_PRIMARY_COLOR;
  const cleanFg = normalizeHexColor(fgHex) ?? DEFAULT_ACCENT_COLOR;
  if (getContrastRatio(cleanFg, cleanBg) >= minRatio) {
    return cleanFg;
  }

  const rgb = parseHexColor(cleanFg) ?? [255, 255, 255];
  const [h, s, startL] = rgbToHsl(rgb[0], rgb[1], rgb[2]);

  const whiteContrast = getContrastRatio('#FFFFFF', cleanBg);
  const blackContrast = getContrastRatio('#000000', cleanBg);
  const goLighter = whiteContrast >= blackContrast;

  let low = goLighter ? startL : 0;
  let high = goLighter ? 1 : startL;
  let best = goLighter ? '#FFFFFF' : FALLBACK_DARK_TEXT;

  for (let i = 0; i < 22; i++) {
    const mid = (low + high) / 2;
    const candidateRgb = hslToRgb(h, s, mid);
    const candidateHex = rgbToHex(candidateRgb[0], candidateRgb[1], candidateRgb[2]);
    if (getContrastRatio(candidateHex, cleanBg) >= minRatio) {
      best = candidateHex;
      if (goLighter) {
        high = mid; // keep as close to original lightness as possible
      } else {
        low = mid;
      }
    } else if (goLighter) {
      low = mid;
    } else {
      high = mid;
    }
  }

  if (getContrastRatio(best, cleanBg) >= minRatio) {
    return best;
  }
  return whiteContrast >= blackContrast ? FALLBACK_LIGHT_TEXT : FALLBACK_DARK_TEXT;
}

/**
 * Accepts only https URLs and root-relative paths for tenant-supplied images, matching the
 * CSP `img-src` (http, data: and script schemes are blocked or unsafe). Returns null otherwise.
 */
function sanitizeImageUrl(url: string | undefined | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/')) {
    return trimmed.startsWith('//') || trimmed.startsWith('/\\') ? null : trimmed;
  }
  return /^https:\/\/[^\s/]/i.test(trimmed) ? trimmed : null;
}

/**
 * Resolves full card theme colors and metadata from a TenantBrand configuration.
 * Enforces WCAG AA contrast for text elements, falling back to #FFFFFF or #0A0A0A when needed.
 * Preserves Tenant #1 (The Caffeine Plug) defaults when properties are not specified.
 */
export function resolveCardTheme(brand?: TenantBrand | null): ResolvedCardTheme {
  const safeBrand = brand ?? {};

  const primaryColor =
    normalizeHexColor(safeBrand.primaryColor ?? '') ?? DEFAULT_PRIMARY_COLOR;
  const accentColor =
    normalizeHexColor(safeBrand.accentColor ?? '') ?? DEFAULT_ACCENT_COLOR;

  // Candidate text color defaults to accentColor unless explicitly specified
  const candidateTextColor =
    normalizeHexColor((safeBrand as { textColor?: string }).textColor ?? '') ?? accentColor;

  const initialRatio = getContrastRatio(candidateTextColor, primaryColor);
  const passesAA = initialRatio >= WCAG_AA_NORMAL_TEXT_RATIO;

  let textColor = candidateTextColor;
  if (!passesAA) {
    // Override with #FFFFFF or #0A0A0A (whichever provides higher contrast against primaryColor)
    const whiteRatio = getContrastRatio(FALLBACK_LIGHT_TEXT, primaryColor);
    const darkRatio = getContrastRatio(FALLBACK_DARK_TEXT, primaryColor);
    textColor = whiteRatio >= darkRatio ? FALLBACK_LIGHT_TEXT : FALLBACK_DARK_TEXT;
  }

  const isDarkPrimary = getLuminance(primaryColor) <= 0.5;

  const defaultSurfaceBg = isDarkPrimary ? DEFAULT_SURFACE_DARK : DEFAULT_SURFACE_LIGHT;
  const defaultCardBorder = isDarkPrimary ? DEFAULT_BORDER_DARK : DEFAULT_BORDER_LIGHT;
  const defaultSubtextColor = isDarkPrimary ? DEFAULT_SUBTEXT_COLOR_DARK : DEFAULT_SUBTEXT_COLOR_LIGHT;

  const surfaceBg =
    normalizeHexColor((safeBrand as { surfaceBg?: string }).surfaceBg ?? '') ?? defaultSurfaceBg;
  const cardBorder =
    normalizeHexColor((safeBrand as { cardBorder?: string }).cardBorder ?? '') ?? defaultCardBorder;
  let subtextColor =
    normalizeHexColor((safeBrand as { subtextColor?: string }).subtextColor ?? '') ?? defaultSubtextColor;

  // Ensure subtextColor has at least large-text contrast (>= 3.0:1) against primaryColor or clamp to textColor
  if (getContrastRatio(subtextColor, primaryColor) < WCAG_AA_LARGE_TEXT_RATIO) {
    subtextColor = textColor;
  }

  const logoUrl = sanitizeImageUrl(safeBrand.logoUrl);
  const cardArtUrl = sanitizeImageUrl(safeBrand.cardArtUrl);

  const tagline =
    safeBrand.tagline && safeBrand.tagline.trim().length > 0
      ? safeBrand.tagline.trim()
      : null;

  const socialReward = safeBrand.socialReward?.trim() || 'Free upsize';
  const socialRewardEnabled = safeBrand.socialRewardEnabled ?? true;
  const socialLinks: TenantSocialLinks = safeBrand.socialLinks ?? {};

  return {
    primaryColor,
    accentColor,
    textColor,
    subtextColor,
    surfaceBg,
    cardBorder,
    logoUrl,
    cardArtUrl,
    tagline,
    stampIcon: isStampIconId(safeBrand.stampIcon) ? safeBrand.stampIcon : DEFAULT_STAMP_ICON,
    socialReward,
    socialRewardEnabled,
    socialLinks,
    passesAA,
  };
}

function isResolvedCardTheme(
  input: TenantBrand | ResolvedCardTheme | null | undefined,
): input is ResolvedCardTheme {
  return Boolean(input && typeof input === 'object' && 'passesAA' in input && 'subtextColor' in input);
}

/**
 * Derives a complete, WCAG AA-compliant adaptive palette for every element on the loyalty card
 * (headlines, body values, secondary labels, stamp circles, dashed reward rings, status pills, and surfaces).
 */
export function deriveCardPalette(
  input?: TenantBrand | ResolvedCardTheme | null,
): DerivedCardPalette {
  const theme = isResolvedCardTheme(input) ? input : resolveCardTheme(input);
  const bg = theme.primaryColor;
  const isDefaultMono = bg === DEFAULT_PRIMARY_COLOR && theme.accentColor === DEFAULT_ACCENT_COLOR;

  // True W3C contrast crossover: white text beats #0A0A0A when luminance(bg) <= ~0.179
  const isDark =
    getContrastRatio(FALLBACK_LIGHT_TEXT, bg) >= getContrastRatio(FALLBACK_DARK_TEXT, bg);

  const ink = ensureContrastColor(theme.textColor, bg, WCAG_AA_NORMAL_TEXT_RATIO);

  const bodyInk = isDefaultMono
    ? DEFAULT_TEXT_COLOR
    : isDark
      ? ensureContrastColor(mixHexColors('#FFFFFF', ink, 0.12), bg, WCAG_AA_NORMAL_TEXT_RATIO)
      : ensureContrastColor(mixHexColors('#111111', ink, 0.22), bg, WCAG_AA_NORMAL_TEXT_RATIO);

  const mutedInk = isDefaultMono
    ? DEFAULT_SUBTEXT_COLOR_DARK
    : ensureContrastColor(
        mixHexColors(bg, bodyInk, isDark ? 0.68 : 0.65),
        bg,
        WCAG_AA_NORMAL_TEXT_RATIO,
      );

  const surface =
    bg === DEFAULT_PRIMARY_COLOR
      ? DEFAULT_SURFACE_DARK
      : isDark
        ? mixHexColors(bg, '#FFFFFF', 0.07)
        : mixHexColors(bg, bodyInk, 0.06);

  const elevatedSurface = isDark
    ? mixHexColors(bg, '#FFFFFF', 0.11)
    : mixHexColors(bg, bodyInk, 0.1);

  const border =
    bg === DEFAULT_PRIMARY_COLOR
      ? DEFAULT_BORDER_DARK
      : mixHexColors(bg, bodyInk, isDark ? 0.18 : 0.17);

  // Filled stamp ink: honor `accentColor` ("Text & stamps") whenever it stands out from `bg` (>= 3.0:1),
  // otherwise shift its lightness or fall back to `ink` so filled stamps never vanish on light cards.
  const rawAccentContrast = getContrastRatio(theme.accentColor, bg);
  const stampFilledBg =
    rawAccentContrast >= 3.0
      ? theme.accentColor
      : rawAccentContrast >= 1.55
        ? ensureContrastColor(theme.accentColor, bg, 3.4)
        : ink;

  // Foreground icon/text inside filled stamps: use card `bg` when crisp (>= 4.5:1 and either dark bg or very light bg),
  // otherwise pick whichever of white or near-black reads clearest.
  const bgOnStampContrast = getContrastRatio(bg, stampFilledBg);
  const bgLum = getLuminance(bg);
  let stampFilledFg: string;
  if (bgOnStampContrast >= WCAG_AA_NORMAL_TEXT_RATIO && (isDark || bgLum >= 0.72)) {
    stampFilledFg = bg;
  } else {
    stampFilledFg =
      getContrastRatio(FALLBACK_LIGHT_TEXT, stampFilledBg) >=
      getContrastRatio(FALLBACK_DARK_TEXT, stampFilledBg)
        ? FALLBACK_LIGHT_TEXT
        : FALLBACK_DARK_TEXT;
  }

  const stampEmptyBg = surface;
  const stampEmptyBorder = mixHexColors(bg, bodyInk, isDark ? 0.2 : 0.18);
  const stampEmptyFg = mixHexColors(surface, bodyInk, isDark ? 0.34 : 0.36);

  const rewardSlotBorder = ensureContrastColor(mixHexColors(bg, ink, 0.58), bg, 2.8);
  const rewardSlotFg = ink;

  const successBg = mixHexColors(bg, '#10B981', isDark ? 0.14 : 0.12);
  const successBorder = mixHexColors(bg, isDark ? '#34D399' : '#059669', isDark ? 0.34 : 0.34);
  const successFg = ensureContrastColor(
    isDark ? '#6EE7B7' : '#065F46',
    successBg,
    WCAG_AA_NORMAL_TEXT_RATIO,
  );
  const successMutedFg = ensureContrastColor(
    isDark ? '#34D399' : '#047857',
    successBg,
    WCAG_AA_NORMAL_TEXT_RATIO,
  );

  const warningBg = mixHexColors(bg, '#F59E0B', isDark ? 0.14 : 0.12);
  const warningBorder = mixHexColors(bg, isDark ? '#FBBF24' : '#D97706', 0.38);
  const warningFg = ensureContrastColor(
    isDark ? '#FDE68A' : '#78350F',
    warningBg,
    WCAG_AA_NORMAL_TEXT_RATIO,
  );
  const warningMutedFg = ensureContrastColor(
    isDark ? '#FEF3C7' : '#92400E',
    warningBg,
    WCAG_AA_NORMAL_TEXT_RATIO,
  );

  return {
    isDark,
    bg,
    ink,
    bodyInk,
    mutedInk,
    surface,
    elevatedSurface,
    border,
    stampFilledBg,
    stampFilledFg,
    stampEmptyBg,
    stampEmptyBorder,
    stampEmptyFg,
    rewardSlotBorder,
    rewardSlotFg,
    pillActiveBg: stampFilledBg,
    pillActiveFg: stampFilledFg,
    pillSecondaryBg: surface,
    pillSecondaryBorder: border,
    pillSecondaryFg: mutedInk,
    successBg,
    successBorder,
    successFg,
    successMutedFg,
    warningBg,
    warningBorder,
    warningFg,
    warningMutedFg,
  };
}

export const DEFAULT_CARD_PALETTE: DerivedCardPalette = deriveCardPalette({});

/**
 * Exposes `DerivedCardPalette` tokens as `--card-*` CSS custom properties on a card container
 * so nested client panels (QR, social perks, backup, onboarding CTAs) inherit readable colors
 * on light, pastel, bright, and dark cards while preserving standalone dark fallbacks.
 */
export function cardPaletteVars(palette: DerivedCardPalette): Record<string, string> {
  return {
    '--card-bg': palette.bg,
    '--card-ink': palette.ink,
    '--card-body': palette.bodyInk,
    '--card-muted': palette.mutedInk,
    '--card-surface': palette.surface,
    '--card-elevated': palette.elevatedSurface,
    '--card-border': palette.border,
    '--card-pill-bg': palette.pillActiveBg,
    '--card-pill-fg': palette.pillActiveFg,
    '--card-sec-bg': palette.pillSecondaryBg,
    '--card-sec-border': palette.pillSecondaryBorder,
    '--card-sec-fg': palette.pillSecondaryFg,
    '--card-success-bg': palette.successBg,
    '--card-success-border': palette.successBorder,
    '--card-success-fg': palette.successFg,
    '--card-success-muted': palette.successMutedFg,
    '--card-warning-bg': palette.warningBg,
    '--card-warning-border': palette.warningBorder,
    '--card-warning-fg': palette.warningFg,
    '--card-warning-muted': palette.warningMutedFg,
  };
}

/**
 * Derives 1-2 uppercase initials from a shop name for tenant-neutral logo placeholders.
 */
export function getShopInitials(name: string): string {
  const [first, second] = name.trim().split(/\s+/).filter(Boolean);
  if (first && second) {
    return `${first.charAt(0)}${second.charAt(0)}`.toUpperCase();
  }
  return (first ?? 'LC').slice(0, 2).toUpperCase();
}
