import { describe, expect, it } from "vitest";
import { cropAdjustedSize, cropImageStyle, cropToSourceRect, FULL_CROP } from "./crop";

describe("cropImageStyle", () => {
  it("renders the full image at 100% with no offset when uncropped", () => {
    expect(cropImageStyle(undefined)).toEqual({ width: "100%", height: "100%", left: "0%", top: "0%" });
    expect(cropImageStyle(FULL_CROP)).toEqual({ width: "100%", height: "100%", left: "0%", top: "0%" });
  });

  it("scales up and offsets for a centered half-size crop", () => {
    const style = cropImageStyle({ x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
    expect(style.width).toBe("200%");
    expect(style.height).toBe("200%");
    expect(style.left).toBe("-50%");
    expect(style.top).toBe("-50%");
  });

  it("offsets to the far edge for a corner crop", () => {
    // The bottom-right quarter of the image: nothing to shift on either axis
    // beyond the oversized scale itself, since the crop's own origin is 0.5.
    const style = cropImageStyle({ x: 0.5, y: 0.5, w: 0.5, h: 0.5 });
    expect(style.width).toBe("200%");
    expect(style.left).toBe("-100%");
    expect(style.top).toBe("-100%");
  });
});

describe("cropToSourceRect", () => {
  it("is the full natural image when uncropped", () => {
    expect(cropToSourceRect(undefined, 1000, 500)).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 500 });
  });

  it("scales a fractional crop to natural pixels", () => {
    expect(cropToSourceRect({ x: 0.1, y: 0.2, w: 0.5, h: 0.4 }, 1000, 500)).toEqual({ sx: 100, sy: 100, sw: 500, sh: 200 });
  });
});

describe("cropAdjustedSize", () => {
  it("keeps the current width and derives height from the crop's own aspect ratio", () => {
    // A 1000x500 image, cropped to its left half (500x500 natural px — a
    // square) — at any item width, height should come out equal to width.
    const { w, h } = cropAdjustedSize({ x: 0, y: 0, w: 0.5, h: 1 }, 1000, 500, 240);
    expect(w).toBe(240);
    expect(h).toBe(240);
  });

  it("preserves a non-square crop's own aspect ratio", () => {
    // Crop is 800x200 natural px (4:1) — height should be a quarter of width.
    const { w, h } = cropAdjustedSize({ x: 0, y: 0, w: 0.8, h: 0.4 }, 1000, 500, 400);
    expect(w).toBe(400);
    expect(h).toBe(100);
  });

  it("falls back to a square when the crop has zero width", () => {
    const { w, h } = cropAdjustedSize({ x: 0, y: 0, w: 0, h: 0.5 }, 1000, 500, 200);
    expect(w).toBe(200);
    expect(h).toBe(200);
  });
});
