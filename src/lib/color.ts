import type { ColorFormat } from "../types";

export type RGB = [number, number, number];

export function hexToRgb(hex: string): RGB {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: RGB): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function hslToRgb([h, s, l]: [number, number, number]): RGB {
  const sn = s / 100, ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = ln - c / 2;
  const [r1, g1, b1] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [(r1 + m) * 255, (g1 + m) * 255, (b1 + m) * 255];
}

export function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, Math.round(l * 100)];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [Math.round(h * 60), Math.round(s * 100), Math.round(l * 100)];
}

/** The string copied to the clipboard for a swatch. */
export function formatColor(hex: string, format: ColorFormat): string {
  const rgb = hexToRgb(hex);
  if (format === "rgb") return `rgb(${rgb.join(", ")})`;
  if (format === "hsl") {
    const [h, s, l] = rgbToHsl(rgb);
    return `hsl(${h}, ${s}%, ${l}%)`;
  }
  return hex.toUpperCase();
}

function channel(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2 contrast ratio, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a), lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export function contrastVerdict(ratio: number): string {
  if (ratio >= 7) return "Passes AA and AAA";
  if (ratio >= 4.5) return "Passes AA";
  if (ratio >= 3) return "AA for large text only";
  return "Fails";
}

/** Text color that reads on top of a swatch. */
export function readableOn(hex: string): string {
  return luminance(hex) > 0.45 ? "#1F1F1F" : "#FFFFFF";
}

/**
 * Derives the two shades the UI needs alongside a custom accent color — a
 * light tint for "on"/selected backgrounds and a darker, readable shade for
 * text sitting on that tint — from the accent's own hue/saturation, so any
 * color the user picks gets a matching pair instead of two hardcoded hexes.
 */
export function accentPalette(hex: string): { accent: string; soft: string; text: string } {
  const [h, s] = rgbToHsl(hexToRgb(hex));
  return {
    accent: hex.toUpperCase(),
    soft: rgbToHex(hslToRgb([h, Math.min(s, 80), 94])),
    text: rgbToHex(hslToRgb([h, Math.min(Math.max(s, 50), 85), 38])),
  };
}

/**
 * Derives a note's pastel "paper" bg/border pair from one picked hex, same
 * "one hue in, a safe matching pair out" idea as accentPalette — lightness/
 * saturation targets chosen to land close to the app's own default yellow
 * (#fff8d6 bg / #e2d58a border, styles.css) for any hue, not just yellow.
 * Deliberately one pair, not a separate light/dark pair: accentPalette
 * doesn't special-case dark theme either (a user's own color choice applies
 * uniformly; only the *default*, pre-customization yellow gets a dark-theme
 * variant, since that one isn't a choice anyone made).
 */
export function notePalette(hex: string): { bg: string; border: string } {
  const [h, s] = rgbToHsl(hexToRgb(hex));
  return {
    bg: rgbToHex(hslToRgb([h, Math.min(Math.max(s, 40), 85), 90])),
    border: rgbToHex(hslToRgb([h, Math.min(Math.max(s, 40), 85), 72])),
  };
}

export function paletteAsCss(name: string, hexes: string[]): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "palette";
  return `:root {\n${hexes.map((h, i) => `  --${slug}-${i + 1}: ${h};`).join("\n")}\n}`;
}
