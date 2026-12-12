import {
  ensureContrastColor,
  getContrastRatio,
  getLuminance,
  mixHexColors,
  rgbToHex,
  rgbToHsl,
  WCAG_AA_NORMAL_TEXT_RATIO,
} from '@/lib/brand/contrast';

export interface LogoStylePreset {
  id: string;
  name: string;
  primary: string;
  accent: string;
}

export interface LogoPaletteResult {
  /** 3–4 WCAG AA-verified card color styles synthesized from the uploaded logo. */
  presets: LogoStylePreset[];
  /** Up to 5 extracted/derived brand hex swatches for 1-tap manual tweaking. */
  swatches: string[];
}

interface ColorCluster {
  r: number;
  g: number;
  b: number;
  count: number;
  weight: number;
  h: number;
  s: number;
  l: number;
}

function rgbDistance(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function hueDifference(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Checks whether `candidate` is an anti-aliased edge pixel sitting on the straight RGB line
 * between `backdrop` and an established foreground cluster `ink`.
 */
function isAntiAliasedEdgeBlend(
  candidate: readonly [number, number, number],
  ink: readonly [number, number, number],
  backdrop: readonly [number, number, number],
): boolean {
  const vx = backdrop[0] - ink[0];
  const vy = backdrop[1] - ink[1];
  const vz = backdrop[2] - ink[2];
  const segLenSq = vx * vx + vy * vy + vz * vz;
  if (segLenSq < 900) return false; // ink and backdrop too close for meaningful blend line

  const wx = candidate[0] - ink[0];
  const wy = candidate[1] - ink[1];
  const wz = candidate[2] - ink[2];
  const t = (wx * vx + wy * vy + wz * vz) / segLenSq;
  if (t <= 0.12 || t >= 0.92) return false;

  const projX = ink[0] + t * vx;
  const projY = ink[1] + t * vy;
  const projZ = ink[2] + t * vz;
  const perpDist = Math.hypot(candidate[0] - projX, candidate[1] - projY, candidate[2] - projZ);
  return perpDist <= 22;
}

/**
 * Detects whether the logo image sits inside a solid opaque box/badge (e.g. white JPG/PNG square
 * or dark navy badge) by inspecting the outer 2px perimeter ring.
 */
function detectBackdropRgb(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): [number, number, number] | null {
  if (width < 4 || height < 4) return null;

  let totalBorder = 0;
  let opaqueBorder = 0;
  const bins = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();

  const visit = (x: number, y: number) => {
    totalBorder++;
    const idx = (y * width + x) * 4;
    const a = data[idx + 3] ?? 0;
    if (a < 128) return;
    opaqueBorder++;
    const r = data[idx] ?? 0;
    const g = data[idx + 1] ?? 0;
    const b = data[idx + 2] ?? 0;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = bins.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count++;
    } else {
      bins.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  };

  const ring = Math.min(2, Math.floor(Math.min(width, height) / 4));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < ring || x >= width - ring || y < ring || y >= height - ring) {
        visit(x, y);
      }
    }
  }

  // Mostly transparent perimeter -> cutout PNG logo with no background box
  if (totalBorder === 0 || opaqueBorder / totalBorder < 0.45) {
    return null;
  }

  const sortedBins = Array.from(bins.values()).sort((a, b) => b.count - a.count);
  const lead = sortedBins[0];
  if (!lead) return null;

  const leadRgb: [number, number, number] = [
    lead.rSum / lead.count,
    lead.gSum / lead.count,
    lead.bSum / lead.count,
  ];

  let mergedR = 0;
  let mergedG = 0;
  let mergedB = 0;
  let mergedCount = 0;

  for (const bin of sortedBins) {
    const avg: [number, number, number] = [
      bin.rSum / bin.count,
      bin.gSum / bin.count,
      bin.bSum / bin.count,
    ];
    if (rgbDistance(avg, leadRgb) <= 32) {
      mergedR += bin.rSum;
      mergedG += bin.gSum;
      mergedB += bin.bSum;
      mergedCount += bin.count;
    }
  }

  if (mergedCount / opaqueBorder < 0.45) {
    return null;
  }

  return [
    Math.round(mergedR / mergedCount),
    Math.round(mergedG / mergedCount),
    Math.round(mergedB / mergedCount),
  ];
}

/**
 * Pure, deterministic logo color extractor operating on raw RGBA pixels.
 * Separates background canvas boxes from foreground brand inks, suppresses anti-aliased edge
 * halos, and generates 3–4 distinct WCAG AA-compliant card presets + up to 5 swatches.
 */
export function extractLogoPaletteFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): LogoPaletteResult {
  const totalPixels = Math.min(width * height, Math.floor(data.length / 4));
  if (width <= 0 || height <= 0 || totalPixels === 0) {
    return fallbackLogoPalette();
  }

  const backdropRgb = detectBackdropRgb(data, width, height);
  const backdropHex = backdropRgb ? rgbToHex(backdropRgb[0], backdropRgb[1], backdropRgb[2]) : null;

  // Quantize opaque foreground pixels into 16x16x16 bins
  const stride = Math.max(1, Math.floor(totalPixels / 9600));
  const bins = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();

  for (let p = 0; p < totalPixels; p += stride) {
    const idx = p * 4;
    const a = data[idx + 3] ?? 0;
    if (a < 128) continue;

    const r = data[idx] ?? 0;
    const g = data[idx + 1] ?? 0;
    const b = data[idx + 2] ?? 0;

    if (backdropRgb && rgbDistance([r, g, b], backdropRgb) <= 34) {
      continue;
    }

    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const existing = bins.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count++;
    } else {
      bins.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
  }

  // Prioritize rich, chromatic ink bins first so anti-aliased edge blends get absorbed cleanly
  const rawBins = Array.from(bins.values())
    .map((bin) => {
      const r = bin.rSum / bin.count;
      const g = bin.gSum / bin.count;
      const b = bin.bSum / bin.count;
      const [h, s, l] = rgbToHsl(r, g, b);
      // Chroma weight favors vivid brand inks while keeping dark/light monochrome inks viable
      const vividness = s * (1 - Math.abs(2 * l - 1) * 0.55);
      const priority = Math.pow(bin.count, 0.65) * (0.35 + 2.1 * vividness);
      return { r, g, b, count: bin.count, h, s, l, priority };
    })
    .sort((a, b) => b.priority - a.priority);

  const clusters: ColorCluster[] = [];

  for (const bin of rawBins) {
    let handled = false;
    for (const cluster of clusters) {
      // Absorb anti-aliased border halos without diluting the crisp core brand ink color
      if (
        backdropRgb &&
        isAntiAliasedEdgeBlend([bin.r, bin.g, bin.b], [cluster.r, cluster.g, cluster.b], backdropRgb)
      ) {
        cluster.count += bin.count;
        handled = true;
        break;
      }

      const dist = rgbDistance([bin.r, bin.g, bin.b], [cluster.r, cluster.g, cluster.b]);
      const sameHueFamily =
        bin.s >= 0.2 &&
        cluster.s >= 0.2 &&
        hueDifference(bin.h, cluster.h) <= 22 &&
        Math.abs(bin.l - cluster.l) <= 0.26;

      if (dist <= 44 || sameHueFamily) {
        const total = cluster.weight + bin.priority;
        cluster.r = (cluster.r * cluster.weight + bin.r * bin.priority) / total;
        cluster.g = (cluster.g * cluster.weight + bin.g * bin.priority) / total;
        cluster.b = (cluster.b * cluster.weight + bin.b * bin.priority) / total;
        cluster.count += bin.count;
        cluster.weight = total;
        const [nh, ns, nl] = rgbToHsl(cluster.r, cluster.g, cluster.b);
        cluster.h = nh;
        cluster.s = ns;
        cluster.l = nl;
        handled = true;
        break;
      }
    }

    if (!handled) {
      clusters.push({
        r: bin.r,
        g: bin.g,
        b: bin.b,
        count: bin.count,
        weight: bin.priority,
        h: bin.h,
        s: bin.s,
        l: bin.l,
      });
    }
  }

  // Final cluster ranking balances pixel area and color richness
  clusters.sort((a, b) => {
    const scoreA = Math.pow(a.count, 0.6) * (0.32 + 1.9 * a.s);
    const scoreB = Math.pow(b.count, 0.6) * (0.32 + 1.9 * b.s);
    return scoreB - scoreA;
  });

  if (clusters.length === 0) {
    if (backdropHex) {
      const isDarkBackdrop = getLuminance(backdropHex) <= 0.22;
      const contrastInk = isDarkBackdrop ? '#FAF7F4' : '#141416';
      return buildPresetsFromBrandColors({
        primaryInkHex: contrastInk,
        secondaryInkHex: null,
        backdropHex,
        isMonochrome: true,
      });
    }
    return fallbackLogoPalette();
  }

  const primaryCluster = clusters[0]!;
  const primaryInkHex = rgbToHex(primaryCluster.r, primaryCluster.g, primaryCluster.b);

  const secondaryCluster = clusters.slice(1).find((c) => {
    const dist = rgbDistance([c.r, c.g, c.b], [primaryCluster.r, primaryCluster.g, primaryCluster.b]);
    if (dist < 52) return false;
    if (c.s >= 0.18 && primaryCluster.s >= 0.18) {
      return hueDifference(c.h, primaryCluster.h) >= 26;
    }
    return dist >= 75;
  });

  const secondaryInkHex = secondaryCluster
    ? rgbToHex(secondaryCluster.r, secondaryCluster.g, secondaryCluster.b)
    : null;

  const isMonochrome =
    primaryCluster.s < 0.12 && (!secondaryCluster || secondaryCluster.s < 0.12);

  return buildPresetsFromBrandColors({
    primaryInkHex,
    secondaryInkHex,
    backdropHex,
    isMonochrome,
  });
}

function makeTintedLightBg(brandHex: string, backdropHex: string | null): string {
  const baseLight =
    backdropHex && getLuminance(backdropHex) >= 0.72
      ? mixHexColors('#FAF7F4', backdropHex, 0.45)
      : '#FAF7F4';
  return mixHexColors(baseLight, brandHex, 0.06);
}

function makeRichCardPair(brandHex: string): { primary: string; accent: string } {
  const lum = getLuminance(brandHex);
  // Bright brand colors (like warm gold or citrus) read best with dark ink on the vivid surface
  if (lum > 0.34) {
    return {
      primary: brandHex,
      accent: ensureContrastColor('#141416', brandHex, 4.6),
    };
  }
  const richPrimary = ensureContrastColor(brandHex, '#FAF7F4', 4.6);
  return {
    primary: richPrimary,
    accent: ensureContrastColor('#FAF7F4', richPrimary, 4.6),
  };
}

function buildPresetsFromBrandColors(params: {
  primaryInkHex: string;
  secondaryInkHex: string | null;
  backdropHex: string | null;
  isMonochrome: boolean;
}): LogoPaletteResult {
  const { primaryInkHex, secondaryInkHex, backdropHex, isMonochrome } = params;
  const hasDarkBackdrop = Boolean(backdropHex && getLuminance(backdropHex) <= 0.24);

  const candidates: LogoStylePreset[] = [];

  if (isMonochrome) {
    const lightBg =
      backdropHex && getLuminance(backdropHex) >= 0.78 ? backdropHex : '#FAF8F5';
    const darkBg =
      backdropHex && getLuminance(backdropHex) <= 0.24 ? backdropHex : '#111113';

    const cleanPreset: LogoStylePreset = {
      id: 'logo-light',
      name: 'Logo Light',
      primary: lightBg,
      accent: ensureContrastColor(primaryInkHex, lightBg, 4.6),
    };
    const darkPreset: LogoStylePreset = {
      id: 'logo-dark',
      name: 'Logo Dark',
      primary: darkBg,
      accent: ensureContrastColor('#FAF8F5', darkBg, 4.6),
    };
    const warmPreset: LogoStylePreset = {
      id: 'logo-warm',
      name: 'Logo Sand',
      primary: '#EAE0D0',
      accent: ensureContrastColor('#261C14', '#EAE0D0', 4.6),
    };
    const slatePreset: LogoStylePreset = {
      id: 'logo-slate',
      name: 'Logo Slate',
      primary: '#1E293B',
      accent: '#F8FAFC',
    };

    if (hasDarkBackdrop) {
      candidates.push(darkPreset, cleanPreset, warmPreset, slatePreset);
    } else {
      candidates.push(cleanPreset, darkPreset, warmPreset, slatePreset);
    }
  } else if (hasDarkBackdrop && backdropHex) {
    // Dark-badge logo (e.g. gold emblem on navy): lead with the logo's native dark surface
    candidates.push({
      id: 'logo-original',
      name: 'Logo Dark',
      primary: backdropHex,
      accent: ensureContrastColor(primaryInkHex, backdropHex, 4.6),
    });

    const lightBg = makeTintedLightBg(primaryInkHex, null);
    const lightAccentSource =
      getContrastRatio(primaryInkHex, lightBg) >= 2.4 ? primaryInkHex : backdropHex;
    candidates.push({
      id: 'logo-light',
      name: 'Logo Light',
      primary: lightBg,
      accent: ensureContrastColor(lightAccentSource, lightBg, 4.6),
    });

    const boldPair = makeRichCardPair(primaryInkHex);
    candidates.push({
      id: 'logo-bold',
      name: 'Logo Bold',
      primary: boldPair.primary,
      accent:
        getContrastRatio(backdropHex, boldPair.primary) >= WCAG_AA_NORMAL_TEXT_RATIO
          ? backdropHex
          : boldPair.accent,
    });

    if (secondaryInkHex) {
      const accentPair = makeRichCardPair(secondaryInkHex);
      candidates.push({
        id: 'logo-accent',
        name: 'Logo Accent',
        primary: accentPair.primary,
        accent: accentPair.accent,
      });
    }
  } else {
    // Light-box or transparent logo (e.g. Isla red & palm green on white)
    const lightBg = makeTintedLightBg(primaryInkHex, backdropHex);
    candidates.push({
      id: 'logo-light',
      name: 'Logo Light',
      primary: lightBg,
      accent: ensureContrastColor(primaryInkHex, lightBg, 4.6),
    });

    const boldPair = makeRichCardPair(primaryInkHex);
    candidates.push({
      id: 'logo-bold',
      name: 'Logo Bold',
      primary: boldPair.primary,
      accent: boldPair.accent,
    });

    if (secondaryInkHex) {
      const accentPair = makeRichCardPair(secondaryInkHex);
      candidates.push({
        id: 'logo-accent',
        name: 'Logo Accent',
        primary: accentPair.primary,
        accent: accentPair.accent,
      });
    }

    const darkUndertone = mixHexColors('#121113', primaryInkHex, 0.14);
    const softBrandTint = mixHexColors(primaryInkHex, '#FFFFFF', 0.56);
    candidates.push({
      id: 'logo-dark',
      name: 'Logo Dark',
      primary: darkUndertone,
      accent: ensureContrastColor(softBrandTint, darkUndertone, 4.6),
    });
  }

  // Deduplicate presets whose primary & accent pairs look practically identical
  const presets: LogoStylePreset[] = [];
  for (const candidate of candidates) {
    const pRgb = hexToTriplet(candidate.primary);
    const aRgb = hexToTriplet(candidate.accent);
    const isDuplicate = presets.some((existing) => {
      const ep = hexToTriplet(existing.primary);
      const ea = hexToTriplet(existing.accent);
      return rgbDistance(pRgb, ep) < 26 && rgbDistance(aRgb, ea) < 26;
    });
    if (!isDuplicate) {
      presets.push(candidate);
    }
    if (presets.length === 4) break;
  }

  // Guarantee at least 3 presets
  if (presets.length < 3) {
    for (const extra of fallbackLogoPalette().presets) {
      if (presets.length >= 3) break;
      const pRgb = hexToTriplet(extra.primary);
      if (!presets.some((p) => rgbDistance(hexToTriplet(p.primary), pRgb) < 30)) {
        presets.push(extra);
      }
    }
  }

  // Collect up to 5 distinct brand swatches for 1-tap manual tweaking
  const rawSwatches = [
    primaryInkHex,
    secondaryInkHex,
    presets[0]?.primary,
    presets[0]?.accent,
    backdropHex,
    presets[presets.length - 1]?.primary,
  ].filter((v): v is string => Boolean(v));

  const swatches: string[] = [];
  for (const hex of rawSwatches) {
    const rgb = hexToTriplet(hex);
    if (!swatches.some((s) => rgbDistance(hexToTriplet(s), rgb) < 18)) {
      swatches.push(hex);
    }
    if (swatches.length === 5) break;
  }

  return { presets, swatches };
}

function hexToTriplet(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function fallbackLogoPalette(): LogoPaletteResult {
  return {
    presets: [
      { id: 'logo-light', name: 'Logo Light', primary: '#FAF8F5', accent: '#18181B' },
      { id: 'logo-dark', name: 'Logo Dark', primary: '#111113', accent: '#FAF8F5' },
      { id: 'logo-warm', name: 'Logo Sand', primary: '#EAE0D0', accent: '#261C14' },
    ],
    swatches: ['#18181B', '#FAF8F5', '#EAE0D0'],
  };
}

/**
 * Loads a dropped `File` / `Blob` or saved `https://` logo URL into an offscreen 96px canvas
 * in the browser and extracts a ready-to-apply `LogoPaletteResult`.
 * Returns `null` cleanly if running on the server or if remote CORS prevents reading pixels.
 */
export async function analyzeLogoImage(
  source: File | Blob | string,
): Promise<LogoPaletteResult | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return null;
  }

  let objectUrl: string | null = null;
  try {
    const src =
      typeof source === 'string'
        ? source
        : (objectUrl = URL.createObjectURL(source));

    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      if (typeof source === 'string' && !source.startsWith('blob:') && !source.startsWith('data:')) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode logo image'));
      el.src = src;
    });

    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) return null;

    const maxSide = 96;
    const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH));
    const width = Math.max(1, Math.round(naturalW * scale));
    const height = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    return extractLogoPaletteFromRgba(imageData.data, width, height);
  } catch {
    return null;
  } finally {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
