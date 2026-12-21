// Exported so anything deciding "is a thumbnail good enough here" (the
// canvas's level-of-detail swap, the lazy-image resolver) uses the same
// number a thumbnail was actually generated at, instead of a second,
// separately-maintained 480 that could drift from this one.
export const THUMB_MAX_SIDE = 480;

/**
 * Downscales an image (any `<img>`-loadable src, typically a full-resolution
 * data URL) to a small JPEG data URL, so the canvas, Dock and Home can
 * render many images without decoding full-resolution ones for each.
 */
export function makeThumbnail(src: string, maxSide = THUMB_MAX_SIDE): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas 2D context unavailable"));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = () => reject(new Error("Could not load image for thumbnail"));
    img.src = src;
  });
}
