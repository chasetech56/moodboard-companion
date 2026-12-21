import { describe, expect, it } from "vitest";
import {
  accentPalette,
  contrastRatio,
  contrastVerdict,
  formatColor,
  hexToRgb,
  hslToRgb,
  luminance,
  notePalette,
  paletteAsCss,
  readableOn,
  rgbToHex,
  rgbToHsl,
} from "./color";

describe("hexToRgb / rgbToHex", () => {
  it("round-trips a 6-digit hex", () => {
    expect(hexToRgb("#FF0000")).toEqual([255, 0, 0]);
    expect(rgbToHex([255, 0, 0])).toBe("#FF0000");
  });

  it("expands a 3-digit shorthand hex", () => {
    expect(hexToRgb("#0F0")).toEqual([0, 255, 0]);
  });

  it("clamps and rounds out-of-range channels", () => {
    expect(rgbToHex([300, -10, 127.6])).toBe("#FF0080");
  });
});

describe("rgbToHsl / hslToRgb", () => {
  it("round-trips pure red", () => {
    const [h, s, l] = rgbToHsl([255, 0, 0]);
    expect(h).toBe(0);
    expect(s).toBe(100);
    expect(l).toBe(50);
    expect(rgbToHex(hslToRgb([h, s, l]))).toBe("#FF0000");
  });

  it("treats gray as zero saturation", () => {
    const [, s] = rgbToHsl([128, 128, 128]);
    expect(s).toBe(0);
  });
});

describe("formatColor", () => {
  it("formats hex, rgb and hsl", () => {
    expect(formatColor("#ff0000", "hex")).toBe("#FF0000");
    expect(formatColor("#ff0000", "rgb")).toBe("rgb(255, 0, 0)");
    expect(formatColor("#ff0000", "hsl")).toBe("hsl(0, 100%, 50%)");
  });
});

describe("luminance / contrastRatio / contrastVerdict", () => {
  it("gives white a higher luminance than black", () => {
    expect(luminance("#FFFFFF")).toBeGreaterThan(luminance("#000000"));
  });

  it("gives black-on-white the maximum 21:1 contrast", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 0);
  });

  it("is symmetric regardless of argument order", () => {
    expect(contrastRatio("#123456", "#FEDCBA")).toBeCloseTo(contrastRatio("#FEDCBA", "#123456"), 10);
  });

  it("verdicts follow the WCAG thresholds", () => {
    expect(contrastVerdict(21)).toBe("Passes AA and AAA");
    expect(contrastVerdict(5)).toBe("Passes AA");
    expect(contrastVerdict(3.5)).toBe("AA for large text only");
    expect(contrastVerdict(1)).toBe("Fails");
  });
});

describe("readableOn", () => {
  it("picks dark text on a light swatch and white text on a dark one", () => {
    expect(readableOn("#FFFFFF")).toBe("#1F1F1F");
    expect(readableOn("#000000")).toBe("#FFFFFF");
  });
});

describe("accentPalette", () => {
  it("keeps the exact accent hex and derives a lighter soft / darker text pair", () => {
    const { accent, soft, text } = accentPalette("#2f6fed");
    expect(accent).toBe("#2F6FED");
    expect(luminance(soft)).toBeGreaterThan(luminance(accent));
    expect(luminance(text)).toBeLessThan(luminance(accent));
  });
});

describe("notePalette", () => {
  it("derives a lighter bg and a darker border from the same hue", () => {
    const { bg, border } = notePalette("#2f6fed");
    expect(luminance(bg)).toBeGreaterThan(luminance(border));
  });

  it("gives different hues visibly different results", () => {
    const red = notePalette("#FF0000");
    const blue = notePalette("#0000FF");
    expect(red.bg).not.toBe(blue.bg);
  });
});

describe("paletteAsCss", () => {
  it("slugifies the palette name and numbers each variable from 1", () => {
    const css = paletteAsCss("My Brand!", ["#FF0000", "#00FF00"]);
    expect(css).toBe(":root {\n  --my-brand-1: #FF0000;\n  --my-brand-2: #00FF00;\n}");
  });

  it("falls back to 'palette' when the name has no usable characters", () => {
    expect(paletteAsCss("!!!", ["#FFFFFF"])).toContain("--palette-1: #FFFFFF;");
  });
});
