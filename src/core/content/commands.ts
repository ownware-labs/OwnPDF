import { isSpace, latin } from '../repair/syntax.ts';

/** Reads the drawing commands of a page: values first, then the command that uses them. */

/** A name is a text that starts with "/". A string of the file is an object, because its bytes are no text yet. */
export type Operand = number | boolean | null | string | { bytes: string } | Operand[] | { dict: Record<string, Operand> };
/** "from" and "to" say where the command stands in the bytes, together with its values. */
export type Visit = (command: string, operands: Operand[], from: number, to: number) => void;

const code = (text: string): number => text.charCodeAt(0);
const [SLASH, PERCENT, OPEN, CLOSE, LESS, MORE, LEFT, RIGHT, BACK] = ['/', '%', '(', ')', '<', '>', '[', ']', '\\'].map(code) as [number, number, number, number, number, number, number, number, number];
const DELIMITERS = new Set([SLASH, PERCENT, OPEN, CLOSE, LESS, MORE, LEFT, RIGHT, code('{'), code('}')]);
const ESCAPES: Record<string, string> = { n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' };
const NUMBER = /^[+-]*\d*\.?\d*(?:-\d*)?$/;
const WORDS: Record<string, Operand> = { true: true, false: false, null: null };

class Reader {
  at = 0;
  readonly bytes: Uint8Array;
  constructor(bytes: Uint8Array) { this.bytes = bytes; }

  skip(): void {
    const { bytes } = this;
    for (; this.at < bytes.length; this.at += 1) {
      if (bytes[this.at] === PERCENT) while (this.at < bytes.length && bytes[this.at] !== 10 && bytes[this.at] !== 13) this.at += 1;
      else if (!isSpace(bytes[this.at])) return;
    }
  }

  private word(): string {
    const from = this.at;
    while (this.at < this.bytes.length && !isSpace(this.bytes[this.at]) && !DELIMITERS.has(this.bytes[this.at]!)) this.at += 1;
    return this.latin(from, this.at);
  }

  private latin(from: number, to: number): string { return latin(this.bytes.subarray(from, to)); }

  private name(): string {
    this.at += 1;
    return `/${this.word().replace(/#([\da-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))}`;
  }

  private text(): { bytes: string } {
    let [out, depth] = ['', 1];
    for (this.at += 1; this.at < this.bytes.length; this.at += 1) {
      const byte = this.bytes[this.at]!;
      if (byte === BACK) {
        this.at += 1;
        const octal = /^[0-7]{1,3}/.exec(this.latin(this.at, this.at + 3))?.[0];
        const next = String.fromCharCode(this.bytes[this.at] ?? 0);
        if (octal) {
          out += String.fromCharCode(parseInt(octal, 8) & 255);
          this.at += octal.length - 1;
        } else if (next === '\r') this.at += this.bytes[this.at + 1] === 10 ? 1 : 0;
        else if (next !== '\n') out += ESCAPES[next] ?? next;
        continue;
      }
      if (byte === OPEN) depth += 1;
      if (byte === CLOSE && (depth -= 1) === 0) break;
      out += String.fromCharCode(byte);
    }
    this.at += 1;
    return { bytes: out };
  }

  private hexText(): { bytes: string } {
    let digits = '';
    for (this.at += 1; this.at < this.bytes.length && this.bytes[this.at] !== MORE; this.at += 1) digits += String.fromCharCode(this.bytes[this.at]!);
    this.at += 1;
    digits = digits.replace(/[^\da-f]/gi, '');
    return { bytes: (digits.match(/../g) ?? []).map((pair) => String.fromCharCode(parseInt(pair, 16))).join('') + (digits.length % 2 ? String.fromCharCode(parseInt(`${digits.at(-1)}0`, 16)) : '') };
  }

  /** The next value, or a command. "end" closes a list. */
  next(): { value: Operand } | { command: string } | { end: string } | null {
    this.skip();
    const byte = this.bytes[this.at];
    if (byte === undefined) return null;
    if (byte === SLASH) return { value: this.name() };
    if (byte === OPEN) return { value: this.text() };
    if (byte === LEFT) return { value: this.list(']') };
    if (byte === LESS) {
      if (this.bytes[this.at + 1] !== LESS) return { value: this.hexText() };
      this.at += 1;
      return { value: { dict: pairs(this.list('>>')) } };
    }
    if (byte === MORE && this.bytes[this.at + 1] === MORE) {
      this.at += 2;
      return { end: '>>' };
    }
    if (DELIMITERS.has(byte)) {
      this.at += 1;
      return byte === RIGHT ? { end: ']' } : { command: String.fromCharCode(byte) };
    }
    const word = this.word();
    if (NUMBER.test(word) && /\d/.test(word)) return { value: parseFloat(word.replace(/^[+-]*(?=[+-])/, '')) };
    return Object.hasOwn(WORDS, word) ? { value: WORDS[word]! } : { command: word };
  }

  list(end: string): Operand[] {
    this.at += 1;
    const out: Operand[] = [];
    for (let part = this.next(); part && !('end' in part && part.end === end); part = this.next()) if ('value' in part) out.push(part.value);
    return out;
  }

  /** The values of a small picture that stands between the commands. They end at "ID", and its data ends at "EI". */
  inlinePicture(): Record<string, Operand> {
    const parts: Operand[] = [];
    for (let part = this.next(); part && !('command' in part); part = this.next()) if ('value' in part) parts.push(part.value);
    const { bytes } = this;
    for (this.at += 1; this.at < bytes.length; this.at += 1) {
      if (bytes[this.at] !== 69 || bytes[this.at + 1] !== 73 || !isSpace(bytes[this.at - 1]) || !isSpace(bytes[this.at + 2] ?? 0)) continue;
      // Data can hold the same letters. Real commands follow only after the true end.
      if (bytes.subarray(this.at + 2, this.at + 12).every((byte) => (byte > 31 && byte < 127) || (isSpace(byte) && byte !== 0))) break;
    }
    this.at += 2;
    return pairs(parts);
  }
}

function pairs(parts: Operand[]): Record<string, Operand> {
  const out: Record<string, Operand> = {};
  for (let i = 0; i + 1 < parts.length; i += 2) if (typeof parts[i] === 'string') out[parts[i] as string] = parts[i + 1]!;
  return out;
}

/** Goes through all commands. A small picture comes as the command "BI" with its settings. */
export function eachCommand(bytes: Uint8Array, visit: Visit): void {
  const reader = new Reader(bytes);
  let operands: Operand[] = [];
  let from = 0;
  for (;;) {
    reader.skip();
    if (!operands.length) from = reader.at;
    const part = reader.next();
    if (!part) return;
    if ('value' in part) operands.push(part.value);
    else if ('command' in part) {
      if (part.command === 'BI') operands = [{ dict: reader.inlinePicture() }];
      visit(part.command, operands, from, Math.min(reader.at, bytes.length));
      operands = [];
    }
  }
}
