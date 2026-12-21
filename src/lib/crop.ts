// Pure math shared by the live canvas render (ItemView.tsx), the PNG/PDF
// export (boardRender.ts) and CropEditor.tsx's own drag math — one place for
// "what does this crop rectangle mean," so the three don't drift apart.

export type Crop = { x: number; y: number; w: number; h: number };

export const FULL_CROP: Crop = { x: 0, y: 0, w: 1, h: 1 };

/**
 * CSS for an oversized, absolutely-positioned `<img>` inside an
 * `overflow: hidden` container sized to the item's own box, such that only
 * the cropped sub-rectangle is visible, filling the container exactly.
 * Assumes the container's own aspect ratio already matches the crop
 * rectangle's aspect ratio (enforced when a crop is committed — see
 * `cropAdjustedSize` below) — this is a plain percentage scale-up, not an
 * `object-fit`, so a mismatched aspect ratio here would distort the image.
 */
export function cropImageStyle(crop: Crop | undefined): { width: string; height: string; left: string; top: string } {
  const c = crop ?? FULL_CROP;
  return {
    width: `${100 / c.w}%`,
    height: `${100 / c.h}%`,
    left: `${(-c.x / c.w) * 100}%`,
    top: `${(-c.y / c.h) * 100}%`,
  };
}

/** The crop rectangle in natural source-image pixels — exactly the args a
 *  9-argument `ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)` needs for
 *  its source rect. */
export function cropToSourceRect(crop: Crop | undefined, naturalW: number, naturalH: number) {
  const c = crop ?? FULL_CROP;
  return { sx: c.x * naturalW, sy: c.y * naturalH, sw: c.w * naturalW, sh: c.h * naturalH };
}

/**
 * The item box size that keeps a newly-committed crop undistorted: same
 * width as before, height recomputed from the crop rectangle's own aspect
 * ratio (in natural pixels). Mirrors how the very first `createImage` scales
 * from the original image's natural aspect ratio — this is that same idea,
 * applied to the crop's aspect ratio instead of the full image's.
 */
export function cropAdjustedSize(crop: Crop, naturalW: number, naturalH: number, currentW: number): { w: number; h: number } {
  const cropW = crop.w * naturalW;
  const cropH = crop.h * naturalH;
  if (cropW <= 0) return { w: currentW, h: currentW };
  return { w: currentW, h: currentW * (cropH / cropW) };
}
