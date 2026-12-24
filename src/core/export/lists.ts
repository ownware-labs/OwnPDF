import type { Paragraph } from '../layout/paragraphs.ts';
import { esc } from './xml.ts';

/** Makes real Word lists from the signs in front of the items. */

interface Level { format: 'bullet' | 'decimal' | 'lowerLetter' | 'upperLetter' | 'lowerRoman' | 'upperRoman'; before: string; after: string; start: number; last: number }

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10 };
const roman = (text: string): number => Array.from(text.toLowerCase()).reduce((sum, sign, i, all) => sum + (ROMAN[sign]! < (ROMAN[all[i + 1] ?? ''] ?? 0) ? -ROMAN[sign]! : ROMAN[sign]!), 0);

/** Reads "1.", "(b)" or "iv)". "last" tells whether "i" comes after "h" or starts a Roman list. */
function read(text: string, last: Level | undefined): Level | null {
  const found = /^(\(?)(\w+)([.)])$/.exec(text);
  if (!found) return null;
  const [, before, core, after] = found as unknown as [string, string, string, string];
  const rest = { before, after };
  if (/^\d+$/.test(core)) return { format: 'decimal', ...rest, start: Number(core), last: Number(core) };
  const upper = core === core.toUpperCase();
  const letter = core.toLowerCase().charCodeAt(0) - 96;
  const follows = last?.format === (upper ? 'upperLetter' : 'lowerLetter') && last.last + 1 === letter;
  if (/^[ivx]+$/i.test(core) && (core.length > 1 || (core.toLowerCase() === 'i' && !follows) || last?.format.endsWith('Roman'))) return { format: upper ? 'upperRoman' : 'lowerRoman', ...rest, start: roman(core), last: roman(core) };
  return core.length === 1 ? { format: upper ? 'upperLetter' : 'lowerLetter', ...rest, start: letter, last: letter } : null;
}

const same = (a: Level, b: Level): boolean => a.format === b.format && a.before === b.before && a.after === b.after;

export class Lists {
  private readonly lists: Level[][] = [];
  private open: Level[] | null = null;

  /** The number of the list for this paragraph, or 0 when it is not in a list. */
  place({ marker, depth }: Paragraph): number {
    if (!marker) {
      this.open = null;
      return 0;
    }
    const last = this.open?.[depth];
    const level: Level | null = marker.ordered ? read(marker.text, last) : { format: 'bullet', before: marker.text, after: '', start: 1, last: 0 };
    if (!level) return 0;
    const goesOn = last && same(last, level) && (level.format === 'bullet' || last.last + 1 === level.start);
    // A list inside another one starts again at each item of the outer list. Word does that by itself.
    const again = last && same(last, level) && depth > 0 && level.start === last.start;
    if (goesOn || again) last.last = level.last;
    else if (this.open && !last && depth > 0) this.open[depth] = level;
    else this.lists.push((this.open = Array.from({ length: depth + 1 }, (_, i) => (i === depth ? level : { ...level })) as Level[]));
    return this.lists.length;
  }

  xml(): string {
    const all = this.lists.map((levels, i) => `<w:abstractNum w:abstractNumId="${i}"><w:multiLevelType w:val="multilevel"/>${Array.from({ length: Math.min(9, levels.length) }, (_, depth) => {
      const level = levels[depth] ?? { format: 'bullet', before: '•', after: '', start: 1 };
      const text = level.format === 'bullet' ? level.before : `${level.before}%${depth + 1}${level.after}`;
      return `<w:lvl w:ilvl="${depth}"><w:start w:val="${level.start}"/><w:numFmt w:val="${level.format}"/><w:lvlText w:val="${esc(text)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${(depth + 1) * 400}" w:hanging="400"/></w:pPr></w:lvl>`;
    }).join('')}</w:abstractNum>`).join('');
    return all + this.lists.map((_, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${i}"/></w:num>`).join('');
  }
}
