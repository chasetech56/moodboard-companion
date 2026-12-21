// Adobe Swatch Exchange (.ase) writer — a flat list of named RGB swatches
// wrapped in one group, named after the palette. Byte layout verified
// against the documented format and a real sample file's hex dump
// (selapa.net/swatches/colors/fileformats.php), not just written from memory.

function u16be(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function u32be(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function f32be(n: number): number[] {
  const buf = new ArrayBuffer(4);
  new DataView(buf).setFloat32(0, n, false);
  return Array.from(new Uint8Array(buf));
}

/** A name as ASE wants it: UTF-16BE code units, null-terminated, length-prefixed. */
function nameField(name: string): number[] {
  const units: number[] = [];
  for (let i = 0; i < name.length; i++) units.push(name.charCodeAt(i));
  units.push(0);
  const bytes: number[] = [];
  for (const u of units) bytes.push((u >> 8) & 0xff, u & 0xff);
  return [...u16be(units.length), ...bytes];
}

function hexToRgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const RGB_MODEL = [0x52, 0x47, 0x42, 0x20]; // "RGB " — color model strings are padded to 4 chars

function colorEntryBlock(hex: string): number[] {
  const [r, g, b] = hexToRgb01(hex);
  const body = [
    ...nameField(hex.replace("#", "").toUpperCase()),
    ...RGB_MODEL,
    ...f32be(r),
    ...f32be(g),
    ...f32be(b),
    ...u16be(2), // color type: 2 = Normal (a plain design color, not a spot/global ink)
  ];
  return [0x00, 0x01, ...u32be(body.length), ...body];
}

/** Builds a complete .ase file: one group (named after the palette) containing one swatch per hex color. */
export function buildAseFile(paletteName: string, hexes: string[]): Uint8Array {
  const groupBody = nameField(paletteName || "Palette");
  const groupStart = [0xc0, 0x01, ...u32be(groupBody.length), ...groupBody];
  const colorBlocks = hexes.flatMap(colorEntryBlock);
  const groupEnd = [0xc0, 0x02, ...u32be(0)];

  const numBlocks = 1 + hexes.length + 1;
  const header = [0x41, 0x53, 0x45, 0x46, ...u16be(1), ...u16be(0), ...u32be(numBlocks)];

  return new Uint8Array([...header, ...groupStart, ...colorBlocks, ...groupEnd]);
}
