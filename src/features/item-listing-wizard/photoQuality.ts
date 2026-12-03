/**
 * In-browser photo coach (2026-12-02, Phase 2 of the owner's "5 + 4 + 11" pick).
 *
 * <p>Reads light and sharpness from the local preview the moment a photo is
 * picked, so the donor gets a tip while the upload is still running. It is
 * advice only: the server's screening (and its own ImageQualityAnalyzer) is
 * still the only thing that approves or rejects a photo. Thresholds are kept
 * loose on purpose — a cheap phone in a dim room must still get through.
 */

export type PhotoQuality = {
  /** Mean luminance, 0–255. */
  brightness: number;
  /** Variance of the Laplacian on a small grayscale copy. Higher = sharper. */
  sharpness: number;
  dark: boolean;
  bright: boolean;
  blurry: boolean;
};

const SAMPLE_EDGE = 256;
export const DARK_BELOW = 60;
export const BRIGHT_ABOVE = 235;
export const BLURRY_BELOW = 40;

/** Pure maths over RGBA pixels, kept separate so it can be unit-tested. */
export function measurePixels(data: Uint8ClampedArray, width: number, height: number): PhotoQuality {
  const gray = new Float32Array(width * height);
  let sum = 0;
  for (let i = 0, p = 0; p < gray.length; i += 4, p++) {
    const y = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    gray[p] = y;
    sum += y;
  }
  const brightness = gray.length ? sum / gray.length : 0;

  let lapSum = 0;
  let lapSq = 0;
  let n = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = y * width + x;
      const lap = gray[c - width] + gray[c + width] + gray[c - 1] + gray[c + 1] - 4 * gray[c];
      lapSum += lap;
      lapSq += lap * lap;
      n++;
    }
  }
  const mean = n ? lapSum / n : 0;
  const sharpness = n ? lapSq / n - mean * mean : 0;

  return {
    brightness,
    sharpness,
    dark: brightness < DARK_BELOW,
    bright: brightness > BRIGHT_ABOVE,
    blurry: sharpness < BLURRY_BELOW,
  };
}

/**
 * Measures a loaded <img>. Returns null when the browser will not let us read
 * the pixels (a remote photo without CORS) — "unknown", never "bad".
 */
export function measureImage(img: HTMLImageElement): PhotoQuality | null {
  try {
    const scale = Math.min(1, SAMPLE_EDGE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(3, Math.round(img.naturalWidth * scale));
    const h = Math.max(3, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, w, h);
    return measurePixels(ctx.getImageData(0, 0, w, h).data, w, h);
  } catch {
    return null;
  }
}

/**
 * A brightened full-size copy of the photo, as a new JPEG file — what
 * "Brighten it for me" uploads in place of the dark original.
 */
export function brightenImage(img: HTMLImageElement, brightness: number, name: string): Promise<File | null> {
  return new Promise(resolve => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return resolve(null);
      // Aim for a mid-grey average; cap the boost so noise doesn't explode.
      const factor = Math.min(2.4, Math.max(1.15, 120 / Math.max(brightness, 1)));
      ctx.filter = `brightness(${factor}) contrast(1.05)`;
      ctx.drawImage(img, 0, 0);
      canvas.toBlob(
        blob => resolve(blob ? new File([blob], name.replace(/\.\w+$/, "") + "-bright.jpg", { type: "image/jpeg" }) : null),
        "image/jpeg",
        0.9,
      );
    } catch {
      resolve(null);
    }
  });
}

/** The one plain-words tip for a photo, or null when it looks fine. */
export function qualityTip(q: PhotoQuality | undefined | null): string | null {
  if (!q) return null;
  if (q.dark) return "Too dark. Move near a window or turn on a light, then retake.";
  if (q.bright) return "Too bright. Move out of direct sun, then retake.";
  if (q.blurry) return "Might be blurry. Hold the phone still and tap the item to focus.";
  return null;
}
