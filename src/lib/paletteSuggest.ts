// Suggests a few new colors for a palette, derived from its own swatches via
// plain color-wheel math (complementary = hue+180°, analogous = hue±30°) —
// no AI, no network call, same "pure function over hex strings" shape as
// `accentPalette`/`notePalette` in lib/color.ts.

import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from "./color";

function rotateHue(hex: string, degrees: number): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb([(h + degrees + 360) % 360, s, l]));
}

/**
 * `existing`: the palette's current swatch hexes, so a suggestion that
 * already matches one (case-insensitively) is skipped rather than offered
 * as "new." Based on the first swatch — a palette's first color is usually
 * its anchor/dominant one (it's also what extraction and the contrast
 * checker both already treat as the default foreground).
 */
export function suggestColors(existing: string[]): string[] {
  if (existing.length === 0) return [];
  const base = existing[0];
  const seen = new Set(existing.map((h) => h.toUpperCase()));
  const candidates = [rotateHue(base, 180), rotateHue(base, 30), rotateHue(base, -30)];
  const out: string[] = [];
  for (const hex of candidates) {
    const upper = hex.toUpperCase();
    if (seen.has(upper)) continue;
    seen.add(upper);
    out.push(upper);
  }
  return out;
}
