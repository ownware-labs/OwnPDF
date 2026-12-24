/** Writes small color profiles in the ICC format, version 2. A profile says what the numbers of a color mean. */

const VERSION = 0x02100000;
/** White in the space that connects profiles. */
const WHITE = [0.9642, 1, 0.8249];
/** Red, green and blue of sRGB for that white. */
const PRIMARIES = [[0.43607, 0.22249, 0.01392], [0.38515, 0.71687, 0.09708], [0.14307, 0.06061, 0.7141]] as const;
const CURVE = 1024;
export const STEPS = 9;

const u16 = (value: number): number[] => [(value >> 8) & 255, value & 255];
const u32 = (value: number): number[] => [...u16(value >>> 16), ...u16(value & 0xffff)];
const fixed = (value: number): number[] => u32(Math.round(value * 65_536) >>> 0);
const letters = (text: string): number[] => Array.from(text, (letter) => letter.charCodeAt(0));
const place = (point: readonly number[]): number[] => [...letters('XYZ '), ...u32(0), ...point.flatMap(fixed)];
const described = (text: string): number[] => [...letters('desc'), ...u32(0), ...u32(text.length + 1), ...letters(text), 0, ...u32(0), ...u32(0), ...u16(0), 0, ...Array.from({ length: 67 }, () => 0)];
const rights = [...letters('text'), ...u32(0), ...letters('No copyright, use freely'), 0];

function profile(kind: string, space: string, connection: string, tags: [string, number[]][]): Uint8Array {
  const start = 128 + 4 + tags.length * 12;
  const [index, body]: [number[], number[]] = [[], []];
  const places = new Map<number[], number>();
  for (const [name, data] of tags) {
    if (!places.has(data)) {
      places.set(data, start + body.length);
      for (const byte of data) body.push(byte);
      while (body.length % 4) body.push(0);
    }
    index.push(...letters(name), ...u32(places.get(data)!), ...u32(data.length));
  }
  const head = [
    ...u32(start + body.length), ...u32(0), ...u32(VERSION), ...letters(kind), ...letters(space), ...letters(connection), ...[2026, 1, 1, 0, 0, 0].flatMap(u16), ...letters('acsp'),
    ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...u32(0), ...WHITE.flatMap(fixed), ...u32(0),
  ];
  return Uint8Array.from([...head, ...Array.from({ length: 128 - head.length }, () => 0), ...u32(tags.length), ...index, ...body]);
}

/** The light for a value from 0 to 1 on a normal screen. */
const light = (value: number): number => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

export function screenProfile(): Uint8Array {
  const curve = [...letters('curv'), ...u32(0), ...u32(CURVE), ...Array.from({ length: CURVE }, (_, i) => Math.round(light(i / (CURVE - 1)) * 65_535)).flatMap(u16)];
  const [red, green, blue] = PRIMARIES;
  return profile('mntr', 'RGB ', 'XYZ ', [
    ['desc', described('sRGB')], ['cprt', rights], ['wtpt', place(WHITE)], ['rXYZ', place(red)], ['gXYZ', place(green)], ['bXYZ', place(blue)], ['rTRC', curve], ['gTRC', curve], ['bTRC', curve],
  ]);
}

/** Lightness and two color axes, in the 16-bit form of version 2. */
function labOf(red: number, green: number, blue: number): number[] {
  const rgb = [red, green, blue].map((value) => light(value / 255));
  const [x, y, z] = [0, 1, 2].map((axis) => {
    const share = PRIMARIES.reduce((sum, primary, i) => sum + primary[axis]! * rgb[i]!, 0) / WHITE[axis]!;
    return share > 216 / 24_389 ? Math.cbrt(share) : (share * 24_389 / 27 + 16) / 116;
  }) as [number, number, number];
  const near = (value: number) => Math.min(65_535, Math.max(0, Math.round(value)));
  return [near((116 * y - 16) * 652.8), near((500 * (x - y) + 128) * 256), near((200 * (y - z) + 128) * 256)];
}

/** "colors" has red, green and blue for each mix of four inks in nine steps. The last ink changes first. */
export function printProfile(colors: Uint8Array): Uint8Array {
  const table: number[] = [];
  for (let i = 0; i < colors.length; i += 3) for (const value of labOf(colors[i]!, colors[i + 1]!, colors[i + 2]!)) table.push(...u16(value));
  const line = [...u16(0), ...u16(65_535)];
  const mixes = [
    ...letters('mft2'), ...u32(0), 4, 3, STEPS, 0, ...[1, 0, 0, 0, 1, 0, 0, 0, 1].flatMap(fixed), ...u16(2), ...u16(2), ...line, ...line, ...line, ...line, ...table, ...line, ...line, ...line,
  ];
  return profile('scnr', 'CMYK', 'Lab ', [['desc', described('Print colors as OwnPDF shows them')], ['cprt', rights], ['wtpt', place(WHITE)], ['A2B0', mixes]]);
}
