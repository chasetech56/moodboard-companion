// Starter boards offered from Home's "New board" flow, so a new board isn't
// always a blank canvas. Each template is just a list of ordinary items
// built with the same factory functions a user's own board-building actions
// use (createSection/createPalette/createFont/createNote/createText) —
// nothing new on the data model, no special "template" flag on the saved
// board. Picking "Blank board" (the first, always-present option) is
// identical to the pre-existing plain "New board" behavior.

import { createFont, createNote, createPalette, createSection, createText } from "./factory";
import type { Item } from "../types";

export type BoardTemplate = {
  id: string;
  name: string;
  description: string;
  build: () => Item[];
};

/** A template's title label — `createText` always starts blank/20px, so
 *  every template builds its own title the same oversized way. */
function title(text: string): Item {
  return { ...createText(40, 32), text, w: 400, h: 48, fontSize: 28 };
}

export const BOARD_TEMPLATES: BoardTemplate[] = [
  {
    id: "brand-kit",
    name: "Brand kit",
    description: "A section for logo/reference images, a color palette, and heading/body font cards.",
    build: () => [
      title("Brand kit"),
      createSection(40, 100, "Logo & references"),
      createPalette(560, 100, undefined, undefined, "Brand colors"),
      createFont(560, 300, "Fraunces", "heading", 600),
      createFont(560, 460, "Inter", "body", 400),
      createNote(40, 500, "What makes this brand feel like itself?"),
    ],
  },
  {
    id: "moodboard-starter",
    name: "Mood board starter",
    description: "A big section to drop reference images into, plus a palette and a notes card.",
    build: () => [
      title("Mood board starter"),
      createSection(40, 100, "References"),
      createPalette(560, 100, undefined, undefined, "Color palette"),
      createNote(560, 300, "First impressions, words that come to mind…"),
    ],
  },
];
