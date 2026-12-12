import QRCode from 'qrcode';

export interface QrMatrixSvgData {
  /** Number of modules along one side (including quiet zone margin). */
  viewBoxSize: number;
  /** Compact SVG path drawing all dark QR modules. */
  pathData: string;
}

/**
 * Generates a deterministic, pure-vector QR code path synchronously from any URL.
 * Works identically in SSR, Vitest, Cloudflare Workers, and browsers without DOM APIs.
 */
export function buildQrSvgPath(url: string, quietZone = 2): QrMatrixSvgData {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const moduleCount = qr.modules.size;
  const segments: string[] = [];

  for (let row = 0; row < moduleCount; row++) {
    let col = 0;
    while (col < moduleCount) {
      if (!qr.modules.get(row, col)) {
        col++;
        continue;
      }
      const startCol = col;
      while (col < moduleCount && qr.modules.get(row, col)) {
        col++;
      }
      const runLen = col - startCol;
      const x = startCol + quietZone;
      const y = row + quietZone;
      segments.push(`M${x} ${y}h${runLen}v1h-${runLen}z`);
    }
  }

  return {
    viewBoxSize: moduleCount + quietZone * 2,
    pathData: segments.join(''),
  };
}
