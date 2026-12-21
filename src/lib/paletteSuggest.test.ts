import { describe, expect, it } from "vitest";
import { suggestColors } from "./paletteSuggest";

describe("suggestColors", () => {
  it("returns nothing for an empty palette", () => {
    expect(suggestColors([])).toEqual([]);
  });

  it("derives a complementary and two analogous colors from pure red", () => {
    expect(suggestColors(["#FF0000"])).toEqual(["#00FFFF", "#FF8000", "#FF0080"]);
  });

  it("skips a suggestion that already matches an existing swatch (case-insensitively)", () => {
    const suggestions = suggestColors(["#ff0000", "#00ffff"]);
    expect(suggestions).not.toContain("#00FFFF");
    expect(suggestions).toEqual(["#FF8000", "#FF0080"]);
  });

  it("is based on the first swatch, not later ones", () => {
    expect(suggestColors(["#FF0000", "#00FF00", "#0000FF"])).toEqual(suggestColors(["#FF0000"]));
  });
});
