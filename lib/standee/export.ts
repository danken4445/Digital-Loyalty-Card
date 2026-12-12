'use client';

import type { StandeeLogoMode } from '@/lib/contracts';
import type { StandeeDimensions } from './theme';

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read blob as data URL'));
    };
    reader.onerror = () => reject(new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image failed to load'));
    img.src = src;
  });
}

/**
 * Converts an external/relative logo image URL into an inline PNG data URI.
 * When `logoMode === 'knockout-light'`, dark pixels on a white background are inverted and
 * black pixels are made transparent so the logo blends cleanly on dark standee canvases
 * even when rasterized via Canvas (where CSS mix-blend-mode inside SVG <img> isn't always honored).
 */
async function inlineLogoAsDataUrl(src: string, logoMode: StandeeLogoMode): Promise<string | null> {
  try {
    const response = await fetch(src, { mode: 'cors' });
    if (!response.ok) return null;
    const blob = await response.blob();
    const rawDataUrl = await blobToDataUrl(blob);

    if (logoMode !== 'knockout-light') {
      return rawDataUrl;
    }

    const img = await loadImage(rawDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 256;
    canvas.height = img.naturalHeight || 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUrl;

    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      // Invert RGB (black logo on white -> white logo on black) and map luminance to alpha
      const r = 255 - (d[i] ?? 0);
      const g = 255 - (d[i + 1] ?? 0);
      const b = 255 - (d[i + 2] ?? 0);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      d[i] = 244;
      d[i + 1] = 241;
      d[i + 2] = 234;
      d[i + 3] = Math.round(((d[i + 3] ?? 255) / 255) * lum);
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

let cachedFontCssPromise: Promise<string> | null = null;

/**
 * Extracts loaded local/Google `@font-face` WOFF2 rules from document.styleSheets and inlines
 * them as base64 data URIs so SVG-to-Canvas rasterization preserves the exact display & body fonts.
 */
async function collectEmbeddedFontCss(): Promise<string> {
  if (cachedFontCssPromise) return cachedFontCssPromise;

  cachedFontCssPromise = (async () => {
    const rules: string[] = [];
    const seenUrls = new Map<string, string>();

    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(cssRules)) {
        if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
        let text = rule.cssText;
        const urlMatches = Array.from(text.matchAll(/url\(["']?([^"')]+)["']?\)/g));
        for (const match of urlMatches) {
          const rawUrl = match[1];
          if (!rawUrl || rawUrl.startsWith('data:')) continue;
          try {
            const absUrl = new URL(rawUrl, sheet.href || window.location.href).href;
            let dataUrl = seenUrls.get(absUrl);
            if (!dataUrl) {
              const res = await fetch(absUrl);
              if (res.ok) {
                dataUrl = await blobToDataUrl(await res.blob());
                seenUrls.set(absUrl, dataUrl);
              }
            }
            if (dataUrl) {
              text = text.replace(rawUrl, dataUrl);
            }
          } catch {
            // Skip unreachable font face
          }
        }
        rules.push(text);
      }
    }

    return rules.join('\n');
  })();

  return cachedFontCssPromise;
}

/**
 * Clones the live Standee `<svg>` element, embeds fonts & logo data URIs,
 * rasterizes to a high-resolution PNG (`2×` = 2400×3600 for 4×6, 2480×3496 for A6),
 * and returns the PNG Blob.
 */
export async function renderStandeeSvgToPngBlob(
  svgElement: SVGSVGElement,
  dimensions: StandeeDimensions,
  logoMode: StandeeLogoMode,
): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
  clone.setAttribute('width', String(dimensions.width));
  clone.setAttribute('height', String(dimensions.height));

  // Resolve computed CSS font-family variables on the root so serialized SVG inherits real names
  const computed = window.getComputedStyle(document.documentElement);
  const displayFont = computed.getPropertyValue('--font-display').trim() || 'Oswald, Impact, sans-serif';
  const sansFont = computed.getPropertyValue('--font-sans').trim() || 'Space Grotesk, system-ui, sans-serif';
  const embeddedFonts = await collectEmbeddedFontCss();

  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = `
    :root {
      --font-display: ${displayFont};
      --font-sans: ${sansFont};
    }
    ${embeddedFonts}
  `;
  defs.appendChild(styleEl);
  clone.insertBefore(defs, clone.firstChild);

  // Inline any logo <image> elements to avoid tainted canvas
  const images = Array.from(clone.querySelectorAll('image'));
  for (const imgEl of images) {
    const href = imgEl.getAttribute('href') || imgEl.getAttribute('xlink:href');
    if (!href || href.startsWith('data:')) continue;
    const dataUrl = await inlineLogoAsDataUrl(href, logoMode);
    if (dataUrl) {
      imgEl.setAttribute('href', dataUrl);
      imgEl.removeAttribute('xlink:href');
      if (logoMode === 'knockout-light') {
        imgEl.style.filter = 'none';
        imgEl.style.mixBlendMode = 'normal';
      }
    } else {
      imgEl.remove();
    }
  }

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgObjectUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImage(svgObjectUrl);
    const canvas = document.createElement('canvas');
    canvas.width = dimensions.width * dimensions.exportScale;
    canvas.height = dimensions.height * dimensions.exportScale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context');
    }
    ctx.scale(dimensions.exportScale, dimensions.exportScale);
    ctx.drawImage(img, 0, 0, dimensions.width, dimensions.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png', 1),
    );
    if (!pngBlob) {
      throw new Error('PNG encoding failed');
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgObjectUrl);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Opens a clean print-only window at 100% scale (`4in × 6in` or `A6`) for direct printing or Save as PDF.
 */
export function printStandeeSvg(
  svgElement: SVGSVGElement,
  dimensions: StandeeDimensions,
  title: string,
): boolean {
  const printWin = window.open('', '_blank', 'width=720,height=960');
  if (!printWin) return false;

  const clone = svgElement.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('width', '100%');
  clone.setAttribute('height', '100%');
  const serialized = new XMLSerializer().serializeToString(clone);

  const fontLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map((l) => l.outerHTML)
    .join('\n');

  printWin.document.open();
  printWin.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${title.replace(/[<>]/g, '')}</title>
  ${fontLinks}
  <style>
    @page { size: ${dimensions.printSizeCss}; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; background: #000; display: flex; align-items: center; justify-content: center; }
    svg { display: block; width: 100%; height: 100%; max-width: 100vw; max-height: 100vh; }
  </style>
</head>
<body>
  ${serialized}
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); }, 250);
    });
  </script>
</body>
</html>`);
  printWin.document.close();
  return true;
}
