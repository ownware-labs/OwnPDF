/** What the checks need to know about the inside of a font. A sign has a number, starting at 0. Number 0 is the box for a missing sign. */
export interface FontProgram {
  signs: number;
  /** The width in thousandths of the letter height. Null: it cannot be found. */
  width: (sign: number) => number | null;
  /** The sign with a name. Only fonts of the PostScript family have names. */
  named?: (name: string) => number | null;
  /** The sign for a number of the text, in the order that the font itself gives. */
  own?: (code: number) => number | null;
  /** The sign for a character number of a large font. */
  character?: (cid: number) => number | null;
  /** The maps of a TrueType font, from letters or numbers to signs. */
  maps?: { platform: number; kind: number; sign: (code: number) => number }[];
}

/** Reads numbers from bytes, the high byte first. */
export class Bytes {
  readonly data: Uint8Array;
  constructor(data: Uint8Array) { this.data = data; }
  u8(at: number): number {
    const byte = this.data[at];
    if (byte === undefined) throw new RangeError('The font ends too early');
    return byte;
  }
  u16(at: number): number { return (this.u8(at) << 8) | this.u8(at + 1); }
  i16(at: number): number { return (this.u16(at) << 16) >> 16; }
  u32(at: number): number { return this.u16(at) * 65536 + this.u16(at + 2); }
  /** A number of one to four bytes. */
  number(at: number, size: number): number {
    let out = 0;
    for (let i = 0; i < size; i += 1) out = out * 256 + this.u8(at + i);
    return out;
  }
}
