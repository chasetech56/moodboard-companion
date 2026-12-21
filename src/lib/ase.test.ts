import { describe, expect, it } from "vitest";
import { buildAseFile } from "./ase";

function readU32be(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3];
}

describe("buildAseFile", () => {
  it("starts with the ASEF magic bytes and version 1.0", () => {
    const bytes = buildAseFile("Test", ["#FF0000"]);
    expect([...bytes.slice(0, 4)]).toEqual([0x41, 0x53, 0x45, 0x46]); // "ASEF"
    expect([...bytes.slice(4, 8)]).toEqual([0, 1, 0, 0]); // major 1, minor 0
  });

  it("reports one group-start + one color + one group-end block", () => {
    const bytes = buildAseFile("Test", ["#FF0000", "#00FF00"]);
    // block count is a u32be at offset 8
    const numBlocks = (bytes[8] << 24) | (bytes[9] << 16) | (bytes[10] << 8) | bytes[11];
    expect(numBlocks >>> 0).toBe(1 + 2 + 1);
  });

  it("includes the uppercased hex (no #) as the swatch name, UTF-16BE encoded", () => {
    const bytes = buildAseFile("Test", ["#ff0000"]);
    // group block starts at offset 12: type (2) + length (4) + name field
    const groupNameLen = readU32be(bytes, 14); // group body length
    const colorBlockStart = 12 + 6 + groupNameLen;
    // color block: type(2) + length(4) + name-length(2) + name(utf16be, null-terminated)
    const nameUnitCount = (bytes[colorBlockStart + 6] << 8) | bytes[colorBlockStart + 7];
    const nameBytes = bytes.slice(colorBlockStart + 8, colorBlockStart + 8 + nameUnitCount * 2 - 2); // exclude the null terminator
    const name = Array.from({ length: nameBytes.length / 2 }, (_, i) => String.fromCharCode((nameBytes[i * 2] << 8) | nameBytes[i * 2 + 1])).join("");
    expect(name).toBe("FF0000");
  });

  it("falls back to 'Palette' for a blank palette name", () => {
    const named = buildAseFile("", ["#FFFFFF"]);
    const fallback = buildAseFile("Palette", ["#FFFFFF"]);
    expect(named).toEqual(fallback);
  });

  it("produces no color blocks for an empty swatch list", () => {
    const bytes = buildAseFile("Empty", []);
    const numBlocks = readU32be(bytes, 8);
    expect(numBlocks).toBe(2); // just group-start + group-end
  });
});
