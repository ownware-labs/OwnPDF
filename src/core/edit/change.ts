import type { Dict, PdfObjects, Value } from '../archive/objects.ts';
import { seenMatrix } from '../boxes.ts';
import { contentOf, joined } from '../content/prune.ts';
import { Rewriter, type Glyph, type Rules } from '../content/rewriter.ts';
import type { StandardFonts } from '../content/textFont.ts';
import { letters as hex, number, numbers } from '../content/write.ts';
import { likeFont } from '../fonts/like.ts';
import type { Area, Letter } from '../layout/page.ts';
import { BASELINE, LINE_HEIGHT, type TextMark } from '../marks.ts';
import { rgbParts } from '../markShapes.ts';
import { inverse, move, times, type Matrix } from '../matrix.ts';
import type { BlockEdit } from './blocks.ts';
import { flowOf, otherWords, type Flow, type Fonts, type OtherWord, type Written } from './flow.ts';

/** Changes the texts of one page: takes the old letters out of its commands and writes the new lines with the same fonts. */

/** A word for a bundled font. The engine measures it. */
export type Measured = Pick<TextMark, 'text' | 'font' | 'bold'>;
/** The key of a word in the list of widths. A width is a share of the letter size. */
export const keyOf = ({ text, font, bold }: Measured): string => `${font} ${bold} ${text}`;

export interface PageResult {
  /** Words for the bundled fonts. */
  marks: TextMark[];
  /** Where the page can look different. */
  areas: Area[];
  /** What must be readable afterwards. */
  lines: { area: Area; text: string }[];
  /** New letters that the font of the document writes. Each one must leave something on the page. */
  fresh: Area[];
}
export interface PageChange {
  /** The start of a text whose letters cannot be found in the commands of the page. */
  stuck: string | null;
  measure: Measured[];
  finish: (widths: ReadonlyMap<string, number>) => PageResult;
}

interface Found { glyph: Glyph; at: number; seen: Matrix }
/** Two engines can place a letter a little differently: a share of its size, and points. */
const [NEAR, NEARLY] = [0.12, 0.3];
/** Lines of letters reach over their usual height by this share of their size. */
const [ABOVE, BELOW] = [1.05, 0.4];
const NO_RULES: Omit<Rules, 'standard'> = { holes: [], isOff: () => false };
const ascii = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
const isBlank = (glyph: Glyph): boolean => glyph.letters !== null && !glyph.letters.trim();

const lettersIn = ({ block }: BlockEdit): Letter[] => block.lines.flatMap((line) => line.pieces.flatMap((piece) => piece.letter ?? []));

/** Finds the command of each letter. A letter that was painted two times has two of them. */
function match(edit: BlockEdit, all: Found[]): Map<Letter, Found[]> {
  const { block } = edit;
  const near = all.filter(({ seen: [, , , , x, y] }) => x > block.x - block.size && x < block.right + block.size && y > block.y - block.size && y < block.bottom + block.size);
  return new Map(lettersIn(edit).map((letter) => {
    const reach = NEAR * letter.style.size + NEARLY;
    const start = letter.origin ?? letter.x;
    const far = ({ seen }: Found): number => Math.hypot(seen[4] - start, seen[5] - letter.base);
    const beside = near.filter((found) => !isBlank(found.glyph) && Math.abs(found.seen[4] - start) <= reach && Math.abs(found.seen[5] - letter.base) <= reach).sort((a, b) => far(a) - far(b));
    const best = beside.find(({ glyph }) => glyph.letters === letter.text) ?? beside[0];
    return [letter, best ? [best, ...beside.filter((found) => found !== best && found.glyph.bytes === best.glyph.bytes)] : []];
  }));
}

/** One letter to write. "x" and "base" are its place on the page as it is seen. */
interface Drawn { glyph: Glyph; bytes: string; width: number; x: number; base: number; paint: string; edge: string }

/** Writes letters with the fonts that the page has. */
class Pen {
  private readonly objects: PdfObjects;
  private readonly toPdf: Matrix;
  private readonly names = new Map<string | Dict, string>();
  readonly parts: string[] = [];
  resources: Dict;
  constructor(objects: PdfObjects, toPdf: Matrix, resources: Dict) { [this.objects, this.toPdf, this.resources] = [objects, toPdf, resources]; }

  /** Gives a resource a name of its own. "key" says if it is there already. */
  private put(kind: '/Font' | '/ExtGState', value: Value, key: string | Dict): string {
    const known = this.names.get(key);
    if (known) return known;
    const list = this.objects.dict(this.resources[kind]) ?? {};
    let count = 1;
    while (`/OwnPDFe${count}` in list) count += 1;
    const made = `/OwnPDFe${count}`;
    this.resources = { ...this.resources, [kind]: { ...list, [made]: value } };
    this.names.set(key, made);
    return made;
  }

  /** The commands before the letters of one look. */
  private head({ glyph: { look, mode, matrix: [a, b, c, d] }, x, base, paint, edge }: Drawn, scale: number): string {
    const font = this.put('/Font', look.source, look.source as string | Dict);
    const alpha = look.alpha < 1 ? `${this.put('/ExtGState', { '/Type': '/ExtGState', '/ca': look.alpha, '/CA': look.alpha }, String(look.alpha))} gs ` : '';
    const [painted, line] = [mode % 4, mode % 4 ? `${edge} ${number(look.line * scale)} w ` : ''];
    const [px, py] = move(this.toPdf, [x, base]);
    return `q ${alpha}BT ${font} 1 Tf 0 Tc 0 Tw 100 Tz 0 Ts ${painted} Tr ${line}${paint} ${numbers([a * scale, b * scale, c * scale, d * scale, px, py])} Tm `;
  }

  write(letters: Drawn[], scale: number): void {
    let [key, start, cursor] = ['', 0, 0];
    let out: (string | number)[] = [];
    const close = () => { if (out.length) this.parts.push(`[${out.map((part) => (typeof part === 'number' ? number(part) : hex(part))).join(' ')}] TJ ET Q\n`); };
    for (const letter of letters) {
      const { glyph: { look, mode, matrix: [a, b, c, d] }, bytes, width, x, base, paint, edge } = letter;
      const own = [JSON.stringify(look.source), numbers([a, b, c, d]), number(base), mode, look.alpha, look.line, paint, edge].join();
      if (own !== key) {
        close();
        [key, start, cursor, out] = [own, x, 0, []];
        this.parts.push(this.head(letter, scale));
      }
      // The cursor stands after the last letter. A number moves it, in thousandths of the letter size.
      const jump = Math.round((cursor - (x - start) / (Math.hypot(a, b) * scale)) * 10_000) / 10;
      if (Math.abs(jump) >= 0.5) {
        out.push(jump);
        cursor -= jump / 1000;
      }
      const end = out.at(-1);
      if (typeof end === 'string') out[out.length - 1] = end + bytes;
      else out.push(bytes);
      cursor += width;
    }
    close();
  }
}

/** The bytes that write a letter, and the font that they are for. */
interface Hand { bytes: string; width: number; source: Value }

/** Finds a font of the page for a new letter. A program can split one font into many parts, so each part with the same name can help. */
function handsOf(objects: PdfObjects, all: Found[], read: Rewriter['font']): (text: string, like: Glyph) => Hand | null {
  const nameOf = (font: Dict): string => (objects.name(font['/BaseFont']) || objects.name(objects.dict(font['/FontDescriptor'])?.['/FontName']) || '').replace(/^\/[A-Z]{6}\+/, '/');
  const parts = new Map(all.map(({ glyph }) => [glyph.font, { source: glyph.look.source, name: nameOf(glyph.font) }]));
  return (text, like) => {
    const name = nameOf(like.font);
    const fonts: [Dict, Value][] = [[like.font, like.look.source], ...[...parts].flatMap(([font, part]): [Dict, Value][] => (name && part.name === name && font !== like.font ? [[font, part.source]] : []))];
    for (const [font, source] of fonts) {
      const known = read(font);
      const bytes = known?.bytes(text);
      if (known && bytes) return { bytes, width: known.width(bytes), source };
    }
    return null;
  };
}

/** "plain": the fonts of the document write no new letters, because they failed to do so before. */
export function changePage(objects: PdfObjects, page: Dict, edits: BlockEdit[], standard: StandardFonts, plain: boolean): PageChange {
  const view = seenMatrix(page);
  const [content, resources] = [contentOf(objects, page), objects.dict(page['/Resources']) ?? {}];
  const all: Found[] = [];
  const rules = { ...NO_RULES, standard };
  const reader = new Rewriter(objects, { ...rules, letter: (glyph) => { all.push({ glyph, at: all.length, seen: times(glyph.matrix, view) }); return false; } });
  reader.page(content, resources);

  const hands = handsOf(objects, all, (font) => reader.font(font));
  const works = edits.map((edit) => {
    const found = match(edit, all);
    const glyphOf = (letter: Letter): Glyph => found.get(letter)![0]!.glyph;
    const unitOf = (letter: Letter): number => { const { matrix: [a, b] } = glyphOf(letter); return Math.hypot(a, b); };
    const handFor = (text: string, like: Letter): Hand | null => (plain && text.trim() ? null : hands(text, glyphOf(like)));
    const room: Fonts['room'] = (text, like) => {
      const hand = handFor(text, like);
      return hand && (hand.width + glyphOf(like).look.gap) * unitOf(like);
    };
    const asMeasured = ({ text, like }: OtherWord): Measured => ({ text, font: edit.font === 'own' ? likeFont(like.style.font) : edit.font, bold: edit.font === 'own' ? like.style.bold : edit.bold });
    return { edit, found, glyphOf, unitOf, handFor, room, asMeasured };
  });
  type Work = (typeof works)[number];
  const lost = works.find(({ found }) => [...found.values()].some((places) => !places.length));
  if (lost) return { stuck: lost.edit.block.text, measure: [], finish: () => ({ marks: [], areas: [], lines: [], fresh: [] }) };

  /** The numbers of the letters and spaces that go away. */
  const goneIn = ({ edit: { block }, found }: Work, flow: Flow): number[] => flow.gone.map((n) => block.lines[n]!).flatMap((line) => [
    ...line.pieces.flatMap(({ letter }) => (letter ? found.get(letter)!.map(({ at }) => at) : [])),
    // The spaces between the words, and those after the last one.
    ...all.flatMap(({ glyph, at, seen: [, , , , x, y] }) => (isBlank(glyph) && Math.abs(y - line.base) < 0.3 * block.size && x > line.x - 0.5 * block.size && x < line.right + 1.2 * block.size ? [at] : [])),
  ]);

  const drawn = ({ edit: { color }, glyphOf, handFor }: Work, items: Written[]): Drawn[] => items.flatMap((item) => {
    if (item.kind === 'other') return [];
    const { from, like, text, x, base } = item;
    const glyph = glyphOf(like);
    const hand = from ? { bytes: glyph.bytes, width: glyph.width, source: glyph.look.source } : handFor(text, like);
    // A color space of the file is not known here. Its color in a simple form looks the same.
    const simple = numbers(rgbParts(color ?? like.style.color));
    return !hand ? [] : [{ glyph: { ...glyph, look: { ...glyph.look, source: hand.source } }, bytes: hand.bytes, width: hand.width, x, base, paint: (color === null && glyph.paint) || `${simple} rg`, edge: (color === null && glyph.look.edge) || `${simple} RG` }];
  });

  const finish = (widths: ReadonlyMap<string, number>): PageResult => {
    const out: PageResult = { marks: [], areas: [], lines: [], fresh: [] };
    const flows = works.map((work) => ({
      work, flow: flowOf(work.edit, {
        place: (letter) => ({ x: work.found.get(letter)![0]!.seen[4], wide: work.glyphOf(letter).width * work.unitOf(letter) }),
        room: work.room, other: (text, like) => widths.get(keyOf(work.asMeasured({ text, like })))! * like.style.size,
      }),
    }));
    const gone = new Set(flows.flatMap(({ work, flow }) => goneIn(work, flow)));
    let at = -1;
    const next = new Rewriter(objects, { ...rules, letter: () => gone.has((at += 1)) }).page(content, resources);
    const pen = new Pen(objects, inverse(view)!, next.resources);
    const areaOf = ({ x, right, base }: { x: number; right: number; base: number }, size: number): Area => ({ x: x - 0.2 * size, right: right + 0.2 * size, y: base - ABOVE * size, bottom: base + BELOW * size });
    for (const { work, flow } of flows) {
      const { edit: { page: number, block, color }, glyphOf, asMeasured } = work;
      out.areas.push(...flow.gone.map((n) => areaOf(block.lines[n]!, block.size)));
      for (const line of flow.lines.filter(({ items }) => items.length)) {
        pen.write(drawn(work, line.items), flow.scale);
        const area = areaOf(line, block.size * flow.scale);
        out.areas.push(area);
        out.lines.push({ area, text: line.items.map((item) => item.text).join('') });
        for (const item of line.items) {
          const size = item.like.style.size * flow.scale;
          if (item.kind === 'other') {
            out.marks.push({
              id: `e${out.marks.length}`, page: number, kind: 'text', ...asMeasured(item), italic: item.like.style.italic, size, color: color ?? item.like.style.color, opacity: glyphOf(item.like).look.alpha, angle: 0, align: 'left',
              x: item.x, y: item.base - BASELINE * size, width: item.wide, height: LINE_HEIGHT * size,
            });
          } else if (!item.from && item.text.trim()) out.fresh.push({ x: item.x, right: item.x + item.wide, y: item.base - 0.8 * size, bottom: item.base + 0.25 * size });
        }
      }
    }
    page['/Resources'] = pen.resources;
    // The old commands can leave a turned or moved space behind.
    page['/Contents'] = objects.add({}, joined([ascii('q'), next.content, ascii(`Q\n${pen.parts.join('')}`)]));
    return out;
  };
  const measure = works.flatMap(({ edit, room, asMeasured }) => otherWords(edit, room).map(asMeasured));
  return { stuck: null, measure: [...new Map(measure.map((word) => [keyOf(word), word])).values()], finish };
}
