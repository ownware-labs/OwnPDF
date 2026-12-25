import type { Box, PageFacts } from '../geometry.ts';
import type { Area } from '../layout/page.ts';
import { LINE_HEIGHT, fitText, textWidth, type Mark, type Signature } from '../marks.ts';

/** Draws what people see at the place of a certificate signature: a written signature, the name, the date and the reason. */

/** Where a signature goes: into a field that waits for it, or into a new one. No area: nobody sees it. */
export interface SealPlace { field: string | null; page: number; area: Area | null }
/** The size of the drawing for a place. */
export const sealSize = ({ area }: SealPlace): PageFacts | null => area && { width: area.right - area.x, height: area.bottom - area.y };

export interface SealWords { by: string; date: string; reason: string; place: string }
export interface SealLook { signature: Signature | null; name: string; date: boolean; reason: string; place: string; words: SealWords }

const INK = '#14261f';
const [LARGEST, SMALLEST, STEP] = [12, 3, 0.5];
const PAD = 3;
/** A frame that is this much wider than high has room for the two parts side by side. */
const WIDE = 1.8;
/** The real letters can be a little wider than the known widths. */
const SPARE = 0.96;

/** Breaks a line at its spaces, and a long word anywhere. */
function broken(text: string, width: number, size: number): string[] {
  const fits = (line: string) => textWidth({ text: line, font: 'sans', bold: false, size }) <= width;
  const lines: string[] = [];
  let line = '';
  // Chinese text has no spaces, so each of its letters can start a line.
  for (const word of text.match(/[\u2e80-\u9fff\uf900-\uffef]|[^\s\u2e80-\u9fff\uf900-\uffef]+\s*|\s+/g) ?? []) {
    if (fits((line + word).trimEnd())) {
      line += word;
      continue;
    }
    if (line.trim()) lines.push(line.trimEnd());
    line = '';
    for (const letter of word.trimEnd()) {
      if (line && !fits(line + letter)) {
        lines.push(line);
        line = '';
      }
      line += letter;
    }
    if (word.endsWith(' ')) line += ' ';
  }
  return line.trim() ? [...lines, line.trimEnd()] : lines;
}

const style = { font: 'sans', bold: false, opacity: 1, angle: 0, align: 'left' } as const;

/** Writes the lines as large as their part allows, up to the usual size. */
export function fitLines(lines: string[], part: Box): Mark[] {
  for (let size = LARGEST; size >= SMALLEST; size -= STEP) {
    const all = lines.flatMap((line) => broken(line, part.width * SPARE, size));
    const height = all.length * LINE_HEIGHT * size;
    if (height > part.height && size > SMALLEST) continue;
    return [fitText({ kind: 'text', id: 'words', page: 1, ...style, x: part.x, y: part.y + Math.max(0, (part.height - height) / 2), width: 0, height: 0, text: all.join('\n'), size, color: INK })];
  }
  return [];
}

/** Makes a written signature as large as its part allows, in the middle. */
export function fitSignature(signature: Signature, part: Box): Mark {
  const base = { id: 'signature', page: 1, x: 0, y: 0, opacity: 1 };
  if (signature.kind === 'text') {
    const full = textWidth({ text: signature.text, font: signature.font, bold: false, size: 1 });
    const size = Math.max(1, Math.min(part.width / full, part.height / LINE_HEIGHT));
    const mark = fitText({ ...base, ...style, kind: 'text', text: signature.text, font: signature.font, size, color: signature.color, width: 0, height: 0 });
    return { ...mark, x: part.x + (part.width - mark.width) / 2, y: part.y + (part.height - mark.height) / 2 };
  }
  const { width, height } = signature.kind === 'ink' ? signature : signature.picture;
  const scale = Math.min(part.width / width, part.height / height);
  const place = { x: part.x + (part.width - width * scale) / 2, y: part.y + (part.height - height * scale) / 2, width: width * scale, height: height * scale };
  if (signature.kind === 'ink') return { ...base, ...place, kind: 'ink', strokes: signature.strokes, color: signature.color, line: Math.max(0.8, 2 * Math.min(1, scale)) };
  return { ...base, ...place, kind: 'picture', asset: signature.picture.asset, src: signature.picture.src, angle: 0, multiply: true };
}

/** "2026-03-04T10:15:00+08:00" becomes "2026-03-04 10:15 +08:00". It means the same in every country. */
export const readableTime = (iso: string): string => `${iso.slice(0, 10)} ${iso.slice(11, 16)} ${iso.slice(19)}`;

/** "when" is the date as people read it. The marks lie on a page of the given size. */
export function sealMarks({ signature, name, date, reason, place, words }: SealLook, { width, height }: PageFacts, when: string): Mark[] {
  const lines = [`${words.by} ${name}`, ...(date ? [`${words.date} ${when}`] : []), ...(reason.trim() ? [`${words.reason} ${reason.trim()}`] : []), ...(place.trim() ? [`${words.place} ${place.trim()}`] : [])];
  const whole: Box = { x: PAD, y: PAD, width: Math.max(1, width - 2 * PAD), height: Math.max(1, height - 2 * PAD) };
  if (!signature) return fitLines(lines, whole);
  if (width / height >= WIDE) {
    // The last stroke of a handwriting font goes past the width of its letters.
    const gap = Math.min(4 * PAD, whole.width / 10);
    const half = (whole.width - gap) / 2;
    return [fitSignature(signature, { ...whole, width: half }), ...fitLines(lines, { ...whole, x: PAD + half + gap, width: half })];
  }
  const half = (whole.height - PAD) / 2;
  return [fitSignature(signature, { ...whole, height: half }), ...fitLines(lines, { ...whole, y: PAD + half + PAD, height: half })];
}
