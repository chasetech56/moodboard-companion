// Samples a color at a screen position, for the palette eyedropper. No
// native EyeDropper API here — it's a web standard, but not implemented in
// WebKit, which is what the macOS app's webview runs on. Instead: if the
// click landed on an image, read the real pixel from it (precise, works at
// any zoom); otherwise fall back to the nearest opaque CSS background
// behind that point (a palette swatch, a note, the canvas itself, etc.).

import { rgbToHex } from "./color";

function opaqueBackgroundColor(start: Element): string {
  let el: Element | null = start;
  while (el) {
    const bg = getComputedStyle(el).backgroundColor;
    const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/.exec(bg);
    if (m && (m[4] === undefined || parseFloat(m[4]) > 0)) {
      return rgbToHex([Number(m[1]), Number(m[2]), Number(m[3])]);
    }
    el = el.parentElement;
  }
  return "#DCDCDC"; // the canvas background, if nothing on the way up was opaque
}

/** The exact pixel from an `<img>`, at the natural (not displayed) resolution. */
function samplePixelFromImage(img: HTMLImageElement, clientX: number, clientY: number): string | null {
  const rect = img.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  const fx = (clientX - rect.left) / rect.width;
  const fy = (clientY - rect.top) / rect.height;
  const sx = Math.min(img.naturalWidth - 1, Math.max(0, Math.floor(fx * img.naturalWidth)));
  const sy = Math.min(img.naturalHeight - 1, Math.max(0, Math.floor(fy * img.naturalHeight)));

  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  try {
    ctx.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return rgbToHex([r, g, b]);
  } catch {
    return null; // a tainted canvas — a remotely-linked (not locally saved) image
  }
}

/** Returns the color at a screen position, or null if nothing readable is there. */
export function samplePixelAt(clientX: number, clientY: number): string | null {
  const el = document.elementFromPoint(clientX, clientY);
  if (el instanceof HTMLImageElement) {
    const fromPixel = samplePixelFromImage(el, clientX, clientY);
    if (fromPixel) return fromPixel;
  }
  return el instanceof Element ? opaqueBackgroundColor(el) : null;
}
