import {
  getContrastRatio,
  getLuminance,
  normalizeHexColor,
  parseHexColor,
  resolveCardTheme,
  WCAG_AA_NORMAL_TEXT_RATIO,
} from '@/lib/brand/contrast';
import { resolveActiveSocialLinks } from '@/lib/brand/social';
import {
  ROUTES,
  type StandeeLogoMode,
  type StandeeMode,
  type StandeeSize,
  type StandeeStyle,
  type TenantBrand,
  type TenantStandeeConfig,
} from '@/lib/contracts';

export interface StandeeDimensions {
  width: number;
  height: number;
  exportScale: number;
  printSizeCss: string;
  label: string;
}

export const STANDEE_DIMENSIONS: Record<StandeeSize, StandeeDimensions> = {
  '4x6': {
    width: 1200,
    height: 1800,
    exportScale: 2, // 2400x3600 px (600 DPI at 4" x 6")
    printSizeCss: '4in 6in',
    label: '4" × 6" Counter Standee',
  },
  a6: {
    width: 1240,
    height: 1748,
    exportScale: 2, // 2480x3496 px (600 DPI at A6)
    printSizeCss: '105mm 148mm',
    label: 'A6 / A5 ISO Portrait',
  },
};

export interface StandeeColorPreset {
  name: string;
  backgroundColor: string;
  textColor: string;
  highlightColor: string;
}

/** Curated high-contrast 3-tone palettes for counter standees (all >= 4.5:1 text contrast). */
export const STANDEE_COLOR_PRESETS: readonly StandeeColorPreset[] = [
  { name: 'Midnight Gold', backgroundColor: '#0D0D0D', textColor: '#F4F1EA', highlightColor: '#FFD100' },
  { name: 'Classic Mono', backgroundColor: '#0A0A0A', textColor: '#FFFFFF', highlightColor: '#FFFFFF' },
  { name: 'Espresso Cream', backgroundColor: '#2B1B12', textColor: '#F7EFE5', highlightColor: '#E8B87D' },
  { name: 'Matcha Studio', backgroundColor: '#1F3A2B', textColor: '#F2F6EC', highlightColor: '#C5E898' },
  { name: 'Warm Paper', backgroundColor: '#F6EFE4', textColor: '#1C1612', highlightColor: '#9A4E1C' },
  { name: 'Clean White', backgroundColor: '#FFFFFF', textColor: '#111111', highlightColor: '#0A0A0A' },
  { name: 'Odyssey Navy', backgroundColor: '#152839', textColor: '#F9F8F3', highlightColor: '#FF6F07' },
  { name: 'Berry Noir', backgroundColor: '#3B1228', textColor: '#FFF0F6', highlightColor: '#FF9EC4' },
];

export const DEFAULT_NFC_HEADLINE = 'TAP FOR YOUR\nLOYALTY CARD';
export const DEFAULT_QR_HEADLINE = 'SCAN FOR YOUR\nLOYALTY CARD';
export const DEFAULT_DATA_NOTICE_TITLE = 'MUST HAVE MOBILE DATA IN ORDER TO WORK';
export const DEFAULT_NFC_DATA_NOTICE_BODY = 'Please turn on Mobile Data (or Wi-Fi) & NFC before tapping.';
export const DEFAULT_QR_DATA_NOTICE_BODY = 'Please turn on Mobile Data (or Wi-Fi), then scan with your camera.';

export interface ResolvedStandeeModel {
  mode: StandeeMode;
  stylePreset: StandeeStyle;
  sizePreset: StandeeSize;
  dimensions: StandeeDimensions;
  logoMode: StandeeLogoMode;
  useCustomColors: boolean;
  /** Resolved palette */
  backgroundColor: string;
  surfaceColor: string;
  borderColor: string;
  textColor: string;
  mutedTextColor: string;
  highlightColor: string;
  isDark: boolean;
  contrastRatio: number;
  highlightContrastRatio: number;
  passesAA: boolean;
  /** Brand & copy */
  shopName: string;
  shopInitials: string;
  logoUrl: string | null;
  eyebrow: string;
  headlineLines: [string, string];
  subtitle: string;
  showDataNotice: boolean;
  dataNoticeTitle: string;
  dataNoticeBody: string;
  footerLeft: string;
  footerRight: string;
  /** QR target (used in QR mode) */
  qrTargetUrl: string;
  qrDisplayUrl: string;
}

/** Shifts an RGB hex color slightly lighter (on dark bg) or slightly darker (on light bg) for subtle card surfaces. */
function adjustHexLuminance(hex: string, delta: number): string {
  const rgb = parseHexColor(hex);
  if (!rgb) return hex;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const [r, g, b] = rgb.map((c) => clamp(c + delta)) as [number, number, number];
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Blends two hex colors by ratio t in [0, 1] (0 = colorA, 1 = colorB). */
function mixHex(colorA: string, colorB: string, t: number): string {
  const a = parseHexColor(colorA);
  const b = parseHexColor(colorB);
  if (!a || !b) return colorA;
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(a[0] + (b[0] - a[0]) * t);
  const g = clamp(a[1] + (b[1] - a[1]) * t);
  const bl = clamp(a[2] + (b[2] - a[2]) * t);
  const toHex = (n: number) => n.toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

export function splitHeadlineTwoLines(raw: string, fallback: string): [string, string] {
  const clean = (raw.trim() || fallback).trim();
  const explicitLines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (explicitLines.length >= 2) {
    return [explicitLines[0]!, explicitLines.slice(1).join(' ')];
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 2) {
    return [words[0] ?? '', words.slice(1).join(' ')];
  }
  const splitIdx = Math.ceil(words.length / 2);
  return [words.slice(0, splitIdx).join(' '), words.slice(splitIdx).join(' ')];
}

export function computeShopInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-z0-9]/i.test(w));
  if (words.length === 0) return 'LP';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

export function readableTextForBackground(bg: string): string {
  return getContrastRatio('#F4F1EA', bg) >= getContrastRatio('#111111', bg) ? '#F4F1EA' : '#111111';
}

export interface ResolveStandeeParams {
  tenantName: string;
  slug: string;
  brand?: TenantBrand | null;
  rewardThreshold: number;
  rewardLabel?: string | null;
  legacyInstagramHandle?: string | null;
  siteUrl: string;
  mode: StandeeMode;
  overrides?: TenantStandeeConfig | null;
}

/**
 * Pure theme & copy resolver for the Counter Standee graphic.
 * Inherits the shop's card palette & logo by default, or applies custom standee overrides
 * while keeping surface/border derivations and WCAG AA contrast metrics consistent.
 */
export function resolveStandeeTheme(params: ResolveStandeeParams): ResolvedStandeeModel {
  const {
    tenantName,
    slug,
    brand,
    rewardThreshold,
    rewardLabel,
    legacyInstagramHandle,
    siteUrl,
    mode,
    overrides,
  } = params;

  const cardTheme = resolveCardTheme(brand);
  const cfg: TenantStandeeConfig = overrides ?? brand?.standee ?? {};

  const stylePreset: StandeeStyle = cfg.stylePreset ?? 'minimal';
  const sizePreset: StandeeSize = cfg.sizePreset ?? '4x6';
  const dimensions = STANDEE_DIMENSIONS[sizePreset];
  const logoMode: StandeeLogoMode = cfg.logoMode ?? 'badge';
  const useCustomColors = Boolean(cfg.useCustomColors);

  const backgroundColor =
    (useCustomColors ? normalizeHexColor(cfg.backgroundColor ?? '') : null) ?? cardTheme.primaryColor;

  const isDark = getLuminance(backgroundColor) <= 0.42;

  const rawTextColor =
    (useCustomColors ? normalizeHexColor(cfg.textColor ?? '') : null) ??
    (isDark ? '#F4F1EA' : '#111111');

  const rawHighlightColor =
    (useCustomColors ? normalizeHexColor(cfg.highlightColor ?? '') : null) ?? cardTheme.accentColor;

  const contrastRatio = getContrastRatio(rawTextColor, backgroundColor);
  const highlightContrastRatio = getContrastRatio(rawHighlightColor, backgroundColor);
  const passesAA = contrastRatio >= WCAG_AA_NORMAL_TEXT_RATIO;

  const textColor = passesAA ? rawTextColor : readableTextForBackground(backgroundColor);
  const highlightColor =
    highlightContrastRatio >= 3.0 ? rawHighlightColor : textColor;

  const surfaceColor = isDark
    ? adjustHexLuminance(backgroundColor, 14)
    : adjustHexLuminance(backgroundColor, -9);
  const borderColor = mixHex(backgroundColor, textColor, isDark ? 0.18 : 0.2);
  const mutedTextColor = mixHex(backgroundColor, textColor, isDark ? 0.65 : 0.62);

  const cleanReward = (rewardLabel?.trim() || 'a free reward').replace(/\.+$/, '');
  const defaultSubtitle = `Collect ${rewardThreshold} stamps & get ${cleanReward.toLowerCase()}.`;

  const rawHeadline =
    mode === 'nfc'
      ? (cfg.nfcHeadline ?? DEFAULT_NFC_HEADLINE)
      : (cfg.qrHeadline ?? DEFAULT_QR_HEADLINE);
  const headlineLines = splitHeadlineTwoLines(
    rawHeadline,
    mode === 'nfc' ? DEFAULT_NFC_HEADLINE : DEFAULT_QR_HEADLINE,
  );

  const subtitle = cfg.subtitle?.trim() || defaultSubtitle;
  const showDataNotice = cfg.showDataNotice ?? true;
  const dataNoticeTitle = (cfg.dataNoticeTitle?.trim() || DEFAULT_DATA_NOTICE_TITLE).toUpperCase();
  const dataNoticeBody =
    cfg.dataNoticeBody?.trim() ||
    (mode === 'nfc' ? DEFAULT_NFC_DATA_NOTICE_BODY : DEFAULT_QR_DATA_NOTICE_BODY);

  const activeSocials = resolveActiveSocialLinks(brand, legacyInstagramHandle);
  const primarySocial = activeSocials[0]?.displayLabel ?? '';
  const cleanSiteBase = siteUrl.replace(/\/+$/, '');
  const cardPath = ROUTES.shopAddCard(slug);
  const qrTargetUrl = `${cleanSiteBase}${cardPath}`;
  const qrDisplayUrl = qrTargetUrl.replace(/^https?:\/\//i, '');

  const footerLeft = (primarySocial || qrDisplayUrl).toUpperCase();
  const footerRight = (cardTheme.tagline || `${rewardThreshold} STAMPS = ${cleanReward}`).toUpperCase();

  const eyebrow =
    mode === 'nfc'
      ? 'DIGITAL LOYALTY CARD  •  NO APP NEEDED'
      : 'NO NFC? NO PROBLEM  •  NO APP NEEDED';

  const hasExplicitLogo = Boolean(brand?.logoUrl?.trim());
  const resolvedLogoUrl = hasExplicitLogo ? cardTheme.logoUrl : null;

  return {
    mode,
    stylePreset,
    sizePreset,
    dimensions,
    logoMode,
    useCustomColors,
    backgroundColor,
    surfaceColor,
    borderColor,
    textColor,
    mutedTextColor,
    highlightColor,
    isDark,
    contrastRatio,
    highlightContrastRatio,
    passesAA,
    shopName: tenantName.trim() || 'LOYALTY SHOP',
    shopInitials: computeShopInitials(tenantName || 'LP'),
    logoUrl: resolvedLogoUrl,
    eyebrow,
    headlineLines,
    subtitle,
    showDataNotice,
    dataNoticeTitle,
    dataNoticeBody,
    footerLeft,
    footerRight,
    qrTargetUrl,
    qrDisplayUrl,
  };
}
