import { rgbToHex, hexToRgb, type RGB } from "./color";
import type { Swatch } from "../types";

const SAMPLE = 64; // the image is shrunk to 64x64 before clustering

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

async function samplePixels(src: string): Promise<RGB[]> {
  const img = await loadImage(src);
  const canvas = document.createElement("canvas");
  canvas.width = SAMPLE;
  canvas.height = SAMPLE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const data = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
  const pixels: RGB[] = [];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue; // skip transparent pixels
    pixels.push([data[i], data[i + 1], data[i + 2]]);
  }
  return pixels;
}

const dist2 = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** k-means with k-means++ seeding. Random seeding means re-running gives variations. */
function kmeans(pixels: RGB[], k: number, iterations = 10): { color: RGB; count: number }[] {
  if (pixels.length === 0) return [];
  const centers: RGB[] = [pixels[Math.floor(Math.random() * pixels.length)]];
  while (centers.length < k) {
    const d = pixels.map((p) => Math.min(...centers.map((c) => dist2(p, c))));
    const total = d.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = Math.random() * total;
    let idx = 0;
    while (r > d[idx] && idx < d.length - 1) r -= d[idx++];
    centers.push(pixels[idx]);
  }
  let counts = new Array(centers.length).fill(0);
  for (let it = 0; it < iterations; it++) {
    const sums = centers.map(() => [0, 0, 0]);
    counts = new Array(centers.length).fill(0);
    for (const p of pixels) {
      let best = 0, bestD = Infinity;
      centers.forEach((c, i) => {
        const dd = dist2(p, c);
        if (dd < bestD) { bestD = dd; best = i; }
      });
      sums[best][0] += p[0]; sums[best][1] += p[1]; sums[best][2] += p[2];
      counts[best]++;
    }
    centers.forEach((_, i) => {
      if (counts[i]) centers[i] = [sums[i][0] / counts[i], sums[i][1] / counts[i], sums[i][2] / counts[i]];
    });
  }
  return centers
    .map((color, i) => ({ color, count: counts[i] }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.count - a.count);
}

/** Pull `count` colors from an image, most common first. */
export async function extractPalette(src: string, count = 5): Promise<Swatch[]> {
  const clusters = kmeans(await samplePixels(src), count);
  return clusters.map((c) => ({ hex: rgbToHex(c.color), locked: false }));
}

/**
 * Keep locked swatches and fill the unlocked slots with fresh colors from the
 * image, skipping colors too close to the locked ones.
 */
export async function reextract(src: string, current: Swatch[]): Promise<Swatch[]> {
  const locked = current.filter((s) => s.locked).map((s) => hexToRgb(s.hex));
  const clusters = kmeans(await samplePixels(src), current.length + locked.length + 2);
  const fresh = clusters
    .map((c) => c.color)
    .filter((c) => locked.every((l) => dist2(c, l) > 40 ** 2));
  let next = 0;
  return current.map((s) =>
    s.locked ? s : { hex: fresh[next] ? rgbToHex(fresh[next++]) : s.hex, locked: false },
  );
}
