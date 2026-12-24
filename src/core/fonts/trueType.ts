import { readCff } from './cff.ts';
import { Bytes, type FontProgram } from './program.ts';

/** Reads the tables of a TrueType or OpenType font that say which signs it has and how wide they are. */

function signMap(font: Bytes, at: number): (code: number) => number {
  const format = font.u16(at);
  if (format === 0) return (code) => (code < 256 ? font.u8(at + 6 + code) : 0);
  if (format === 6) {
    const [first, count] = [font.u16(at + 6), font.u16(at + 8)];
    return (code) => (code >= first && code < first + count ? font.u16(at + 10 + (code - first) * 2) : 0);
  }
  if (format === 4) {
    const twice = font.u16(at + 6);
    const [ends, starts, steps, offsets] = [at + 14, at + 16 + twice, at + 16 + twice * 2, at + 16 + twice * 3];
    return (code) => {
      for (let i = 0; i < twice; i += 2) {
        if (code > font.u16(ends + i)) continue;
        const start = font.u16(starts + i);
        if (code < start) return 0;
        const offset = font.u16(offsets + i);
        const sign = offset === 0 ? code : font.u16(offsets + i + offset + (code - start) * 2);
        return offset !== 0 && sign === 0 ? 0 : (sign + font.u16(steps + i)) & 0xffff;
      }
      return 0;
    };
  }
  if (format === 12) {
    const count = font.u32(at + 12);
    return (code) => {
      for (let i = 0; i < count; i += 1) {
        const group = at + 16 + i * 12;
        if (code >= font.u32(group) && code <= font.u32(group + 4)) return font.u32(group + 8) + code - font.u32(group);
      }
      return 0;
    };
  }
  return () => 0;
}

export function readTrueType(data: Uint8Array): FontProgram {
  const font = new Bytes(data);
  const tables = new Map<string, number>();
  for (let i = 0; i < font.u16(4); i += 1) tables.set(String.fromCharCode(...data.subarray(12 + i * 16, 16 + i * 16)), font.u32(20 + i * 16));
  const table = (name: string): number => {
    const at = tables.get(name);
    if (at === undefined) throw new RangeError(`The font has no table ${name}`);
    return at;
  };
  const cmap = tables.get('cmap');
  const maps = cmap === undefined ? [] : Array.from({ length: font.u16(cmap + 2) }, (_, i) => {
    const at = cmap + 4 + i * 8;
    return { platform: font.u16(at), kind: font.u16(at + 2), sign: signMap(font, cmap + font.u32(at + 4)) };
  });
  const own = tables.get('CFF ');
  if (own !== undefined) return { ...readCff(data.subarray(own)), maps };
  const [units, signs, wide, widths] = [font.u16(table('head') + 18), font.u16(table('maxp') + 4), font.u16(table('hhea') + 34), table('hmtx')];
  return { signs, maps, width: (sign) => (sign < signs && wide > 0 ? (font.u16(widths + Math.min(sign, wide - 1) * 4) / units) * 1000 : null) };
}
