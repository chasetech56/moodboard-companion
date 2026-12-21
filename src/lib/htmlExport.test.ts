import { describe, expect, it } from "vitest";
import { renderBoardToHtml } from "./htmlExport";
import type { Board, CommentItem, FontItem, Item, LineItem, NoteItem, PaletteItem } from "../types";

function board(items: Item[], name = "My Board"): Board {
  return { id: "b1", name, items, sampleText: "The quick brown fox", view: { x: 0, y: 0, zoom: 1 }, schemaVersion: 1 };
}

describe("renderBoardToHtml", () => {
  it("escapes HTML-significant characters in the board name and note text", () => {
    const note: NoteItem = { id: "n1", type: "note", x: 0, y: 0, w: 100, h: 50, text: "<script>alert(1)</script> & co" };
    const html = renderBoardToHtml(board([note], "A <b>bold</b> board & friends"));
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; co");
    expect(html).toContain("A &lt;b&gt;bold&lt;/b&gt; board &amp; friends");
  });

  it("excludes comments from both the rendered output and the layout bounds", () => {
    const comment: CommentItem = { id: "c1", type: "comment", x: 5000, y: 5000, w: 100, h: 100, text: "needs review" };
    const note: NoteItem = { id: "n1", type: "note", x: 0, y: 0, w: 100, h: 50, text: "hello" };
    const html = renderBoardToHtml(board([note, comment]));
    expect(html).not.toContain("needs review");
    // Bounds should be driven only by the note (at x=0), not the far-away
    // comment — the board-canvas width should be small, not ~5000+.
    const widthMatch = html.match(/board-canvas" style="width:(\d+)px/);
    expect(widthMatch).not.toBeNull();
    expect(Number(widthMatch![1])).toBeLessThan(1000);
  });

  it("positions an item relative to the board's own bounding box, offset by the padding", () => {
    const note: NoteItem = { id: "n1", type: "note", x: 250, y: 400, w: 100, h: 50, text: "" };
    const html = renderBoardToHtml(board([note]));
    // Only item on the board, so bounds start exactly at its own x/y — it
    // should land at the fixed 48px padding, not at its raw board coordinates.
    expect(html).toContain("left:48px;top:48px;width:100px;height:50px;");
  });

  it("renders a palette's swatches and hex labels", () => {
    const palette: PaletteItem = {
      id: "p1",
      type: "palette",
      x: 0,
      y: 0,
      w: 300,
      h: 150,
      name: "Brand",
      swatches: [
        { hex: "#FF0000", locked: false },
        { hex: "#00FF00", locked: false },
      ],
    };
    const html = renderBoardToHtml(board([palette]));
    expect(html).toContain("background:#FF0000;");
    expect(html).toContain("background:#00FF00;");
    expect(html).toContain(">FF0000<");
    expect(html).toContain(">00FF00<");
    expect(html).toContain("Brand");
  });

  it("renders a font card's family, weight and the board's sample text, applied as real CSS", () => {
    const font: FontItem = { id: "f1", type: "font", x: 0, y: 0, w: 300, h: 120, family: "Fraunces", role: "heading", weight: 600, italic: true };
    const html = renderBoardToHtml(board([font], "Board"));
    expect(html).toContain('font-family:"Fraunces"');
    expect(html).toContain("font-weight:600");
    expect(html).toContain("font-style:italic");
    expect(html).toContain("The quick brown fox");
  });

  it("only draws an arrowhead polygon when the line item asks for one", () => {
    const base: Omit<LineItem, "arrow"> = { id: "l1", type: "line", x: 0, y: 0, w: 100, h: 0, stroke: "#333333" };
    const withArrow = renderBoardToHtml(board([{ ...base, arrow: true }]));
    const withoutArrow = renderBoardToHtml(board([{ ...base, arrow: false }]));
    expect(withArrow).toContain("<polygon");
    expect(withoutArrow).not.toContain("<polygon");
  });

  it("falls back to a default bounding box for an empty board without throwing", () => {
    expect(() => renderBoardToHtml(board([]))).not.toThrow();
    expect(renderBoardToHtml(board([]))).toContain("<html");
  });
});
