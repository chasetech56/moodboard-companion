// The pen tool's freehand strokes are captured as a raw list of sampled
// points; this turns them into a smooth, pressure-shaped outline instead of
// a jagged fixed-width polyline, without changing the stored point data at
// all. Built on `perfect-freehand` (MIT, from the tldraw/Excalidraw author)
// rather than hand-rolled bezier smoothing (the original approach here) —
// it simulates pressure from drawing speed, so a stroke tapers naturally at
// its ends and varies in width along its length, which a fixed-width
// centerline can't do regardless of how smooth the curve through it is.
// Shared between the live canvas (ItemView's DrawingView and Canvas's
// in-progress preview) and board export, so a finished drawing looks the
// same everywhere it's rendered.

import getStroke from "perfect-freehand";

type Point = { x: number; y: number };

const STROKE_OPTIONS = { thinning: 0.6, smoothing: 0.5, streamline: 0.5 };

/** The standard way to turn `getStroke`'s outline polygon into an SVG path
 *  `d` string — a closed shape smoothed through each pair of points'
 *  midpoint, the same quadratic-through-midpoints trick this module used
 *  for the centerline before, just applied to the outline instead. */
function outlineToPathD(outline: [number, number][]): string {
  if (outline.length === 0) return "";
  const d = outline.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ["M", ...outline[0], "Q"] as (string | number)[],
  );
  d.push("Z");
  return d.join(" ");
}

/** An SVG path `d` string for the filled outline of a stroke through
 *  `points` at the given base width — render with `fill` (the stroke's
 *  color) and no `stroke`, not the other way around: the path already *is*
 *  the stroke's shape, not a centerline to trace. */
export function strokeOutlinePath(points: Point[], width: number): string {
  if (points.length === 0) return "";
  const outline = getStroke(
    points.map((p) => [p.x, p.y]),
    { size: width, ...STROKE_OPTIONS },
  );
  return outlineToPathD(outline);
}

/** The same outline, filled directly into a Canvas 2D context (for export,
 *  which draws with the Canvas API rather than SVG) — must already have
 *  `ctx.fillStyle` set to the stroke's color. */
export function fillStrokeOutline(ctx: CanvasRenderingContext2D, points: Point[], width: number): void {
  const d = strokeOutlinePath(points, width);
  if (d) ctx.fill(new Path2D(d));
}
