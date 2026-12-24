/** Builds a TrueType font with two empty signs. An invisible text needs a font inside the file, but nothing of it is ever seen. */

const UNITS = 1000;
const ADVANCE = 500;
const ASCENT = 800;
const DESCENT = -200;

/** Two bytes for each number, high byte first. A negative number wraps around, as the format wants. */
const shorts = (...values: number[]): number[] => values.flatMap((value) => [(value >> 8) & 255, value & 255]);
const longs = (...values: number[]): number[] => values.flatMap((value) => [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);

function checksum(bytes: number[]): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4) sum = (sum + (((bytes[i] ?? 0) << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0))) >>> 0;
  return sum;
}

export function blankFont(): Uint8Array<ArrayBuffer> {
  const head = (adjust: number) => [...longs(0x10000, 0x10000, adjust, 0x5f0f3cf5), ...shorts(3, UNITS), ...longs(0, 0, 0, 0), ...shorts(0, 0, 0, 0, 0, 8, 2, 0, 0)];
  // The tables must stand in the order of their names.
  const build = (adjust: number): number[] => {
    const tables: [string, number[]][] = [
      ['glyf', [0, 0]],
      ['head', head(adjust)],
      ['hhea', [...longs(0x10000), ...shorts(ASCENT, DESCENT, 0, ADVANCE, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 2)]],
      ['hmtx', shorts(ADVANCE, 0, ADVANCE, 0)],
      ['loca', shorts(0, 0, 0)],
      ['maxp', [...longs(0x10000), ...shorts(2, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0)]],
    ];
    const index: number[] = [];
    const body: number[] = [];
    const start = 12 + tables.length * 16;
    for (const [name, bytes] of tables) {
      // The sum of "head" is taken before its own number for the whole file is known.
      index.push(...Array.from(name, (letter) => letter.charCodeAt(0)), ...longs(checksum(name === 'head' ? head(0) : bytes), start + body.length, bytes.length));
      body.push(...bytes, ...Array.from({ length: (4 - (bytes.length % 4)) % 4 }, () => 0));
    }
    return [...longs(0x10000), ...shorts(tables.length, 64, 2, tables.length * 16 - 64), ...index, ...body];
  };
  return Uint8Array.from(build((0xb1b0afba - checksum(build(0))) >>> 0));
}
