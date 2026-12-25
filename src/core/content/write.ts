import type { Operand } from './commands.ts';

/** Writes drawing commands. */

export const number = (value: number): string => String(Math.round(value * 10_000) / 10_000 || 0);
export const numbers = (values: readonly number[]): string => values.map(number).join(' ');
const hex = (code: number): string => code.toString(16).padStart(2, '0');
/** The hex form needs no signs of escape. */
export const letters = (bytes: string): string => `<${Array.from(bytes, (letter) => hex(letter.charCodeAt(0))).join('')}>`;
export const name = (text: string): string => `/${Array.from(text.slice(1), (letter) => (/[\w.+*'"!$&:;=?@^`|~,-]/.test(letter) ? letter : `#${hex(letter.charCodeAt(0))}`)).join('')}`;
export function operand(value: Operand): string {
  if (typeof value === 'number') return number(value);
  if (typeof value === 'string') return name(value);
  if (value === null || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `[${value.map(operand).join(' ')}]`;
  return 'bytes' in value ? letters(value.bytes) : `<<${Object.entries(value.dict).map(([key, entry]) => `${name(key)} ${operand(entry)}`).join(' ')}>>`;
}

/** Copies bytes, but writes something else in some places. The places must come in order. */
export class Patch {
  private readonly parts: Uint8Array[] = [];
  private readonly bytes: Uint8Array;
  private at = 0;
  changed = false;
  constructor(bytes: Uint8Array) { this.bytes = bytes; }

  replace(from: number, to: number, text: string): void {
    this.parts.push(this.bytes.subarray(this.at, from), Uint8Array.from(` ${text} `, (letter) => letter.charCodeAt(0)));
    this.at = to;
    this.changed = true;
  }

  /** The new bytes. "end" stands after them. */
  done(end = ''): Uint8Array {
    const all = [...this.parts, this.bytes.subarray(this.at), Uint8Array.from(end, (letter) => letter.charCodeAt(0))];
    const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of all) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  }
}
