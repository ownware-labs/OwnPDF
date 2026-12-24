import { plain, type Row } from '../layout/lines.ts';
import { isWide, median, type PageText } from '../layout/page.ts';
import type { Paragraph } from '../layout/paragraphs.ts';
import type { Block, Table } from '../layout/story.ts';

/** Writes a document as plain text. */

/** The text of each cell. A cell that covers several places has its text in the first one. */
export function gridOf(table: Table, write: (paragraphs: Paragraph[]) => string): string[][] {
  const grid = Array.from({ length: table.rows }, () => Array.from({ length: table.xs.length - 1 }, () => ''));
  for (const cell of table.cells) grid[cell.row]![cell.col] = write(cell.paragraphs);
  return grid;
}

export const itemText = ({ marker, runs }: Paragraph): string => (marker ? `${marker.text} ` : '') + plain(runs);

export function flowText(blocks: Block[]): string {
  let [out, listed] = ['', false];
  for (const block of blocks) {
    if (block.kind === 'picture') continue;
    const item = block.kind === 'paragraph' && block.paragraph.marker !== null;
    const text = block.kind === 'paragraph' ? '    '.repeat(block.paragraph.depth) + itemText(block.paragraph)
      : gridOf(block.table, (paragraphs) => paragraphs.map(itemText).join(' ').replaceAll('\t', ' ')).map((row) => row.join('\t').trimEnd()).join('\n');
    out += `${out ? (item && listed ? '\n' : '\n\n') : ''}${text}`;
    listed = item;
  }
  return out ? `${out}\n` : '';
}

const cells = (text: string): number => Array.from(text).reduce((sum, char) => sum + (isWide(char) ? 2 : 1), 0);

/** Every line at its place, with spaces in between, as in a letter from a typewriter. */
export function placedText(page: PageText, rows: Row[]): string {
  const letters = page.letters.filter((letter) => letter.text.trim());
  if (!letters.length) return '';
  const width = median(letters.map((letter) => (letter.right - letter.x) / cells(letter.text))) || 5;
  const left = Math.min(...rows.flatMap((row) => row.pieces.map((piece) => piece.x)));
  const usual = median(rows.slice(1).map((row, i) => row.base - rows[i]!.base)) || 12;
  return rows.map((row, i) => {
    let line = '';
    for (const piece of row.pieces) {
      const at = Math.round((piece.x - left) / width);
      line += ' '.repeat(Math.max(line ? 1 : 0, at - cells(line))) + plain(piece.runs);
    }
    const empty = i ? Math.min(3, Math.round((row.base - rows[i - 1]!.base) / usual) - 1) : 0;
    return '\n'.repeat(Math.max(0, empty)) + line;
  }).join('\n');
}
