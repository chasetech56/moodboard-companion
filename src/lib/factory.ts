import type { CommentItem, DrawingItem, FontItem, FontRole, ImageItem, LineItem, NoteItem, PaletteItem, SectionItem, ShapeItem, Swatch, TextItem } from "../types";
import { newId } from "./id";
import { notePalette } from "./color";

const MAX_IMAGE_SIDE = 360;

export function createImage(x: number, y: number, src: string, name: string, natural: { w: number; h: number }): ImageItem {
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(natural.w, natural.h));
  return { id: newId(), type: "image", x, y, w: Math.round(natural.w * scale), h: Math.round(natural.h * scale), src, name };
}

/** `color`: a hex from Settings' "Default note color," or undefined for the
 *  ordinary themed yellow (see NoteItem.bg/border). */
export function createNote(x: number, y: number, text = "", color?: string): NoteItem {
  const custom = color ? notePalette(color) : undefined;
  return { id: newId(), type: "note", x, y, w: 220, h: 120, text, ...custom };
}

const DEFAULT_SWATCHES: Swatch[] = ["#2B2B2B", "#6B6B6B", "#A8A8A8", "#D9D9D9", "#F4F4F4"].map((hex) => ({ hex, locked: false }));

export function createPalette(x: number, y: number, swatches: Swatch[] = DEFAULT_SWATCHES, sourceId?: string, name = "Palette"): PaletteItem {
  return { id: newId(), type: "palette", x, y, w: 340, h: 170, name, swatches, sourceId };
}

export function createFont(x: number, y: number, family = "Fraunces", role: FontRole = "heading", weight = 600): FontItem {
  return { id: newId(), type: "font", x, y, w: 340, h: 130, family, role, weight };
}

// Roomy default — a section exists to hold other items, not to fit one.
export function createSection(x: number, y: number, name = "Section"): SectionItem {
  return { id: newId(), type: "section", x, y, w: 480, h: 360, name };
}

// Outline by default — closer to a wireframe box than a filled shape.
export function createShape(x: number, y: number): ShapeItem {
  return { id: newId(), type: "shape", x, y, w: 180, h: 120, filled: false, fill: "#FFFFFF", stroke: "#6B6B6B" };
}

// A short horizontal default: the resize handle (bottom-right corner) is
// also what drags the line's own end point, so starting flat and short
// leaves the most room to drag it into whatever length/angle is wanted.
export function createLine(x: number, y: number): LineItem {
  return { id: newId(), type: "line", x, y, w: 160, h: 4, stroke: "#6B6B6B", arrow: true };
}

export function createText(x: number, y: number): TextItem {
  return { id: newId(), type: "text", x, y, w: 200, h: 40, text: "", fontSize: 20 };
}

export function createDrawing(x: number, y: number, w: number, h: number, points: { x: number; y: number }[]): DrawingItem {
  return { id: newId(), type: "drawing", x, y, w, h, stroke: "#6B6B6B", points };
}

export function createComment(x: number, y: number, text = ""): CommentItem {
  return { id: newId(), type: "comment", x, y, w: 220, h: 100, text };
}
