import type { Paragraph } from '../layout/paragraphs.ts';
import { isBold } from '../layout/paragraphs.ts';
import type { Story, Table } from '../layout/story.ts';
import { cellNumber, type CellNumber } from './numbers.ts';
import { itemText } from './text.ts';
import { OFFICE, contentTypes, esc, relations, xmlFile, type Parts } from './xml.ts';

/** Writes the tables of a document as the parts of an Excel file. */

const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export type SheetMode = 'table' | 'page' | 'one';

interface SheetCell { row: number; col: number; text: string; number: CellNumber | null; bold: boolean }
export interface Sheet { name: string; cells: SheetCell[]; merges: string[]; widths: number[] }

export function columnName(index: number): string {
  let [name, rest] = ['', index];
  do {
    name = String.fromCharCode(65 + (rest % 26)) + name;
    rest = Math.floor(rest / 26) - 1;
  } while (rest >= 0);
  return name;
}

const cellText = (paragraphs: Paragraph[]): string => paragraphs.map(itemText).join('\n').replaceAll('\t', ' ').trim();

/** Adds rows to a sheet and remembers where the next free row is. */
class SheetWriter {
  readonly sheet: Sheet;
  private next = 0;
  constructor(name: string) {
    this.sheet = { name, cells: [], merges: [], widths: [] };
  }
  table(table: Table): void {
    if (this.next) this.next += 1;
    for (const { row, col, rows, cols, paragraphs } of table.cells) {
      const text = cellText(paragraphs);
      if (text) this.sheet.cells.push({ row: this.next + row, col, text, number: cellNumber(text), bold: isBold(paragraphs.flatMap((paragraph) => paragraph.runs)) });
      if (rows * cols > 1) this.sheet.merges.push(`${columnName(col)}${this.next + row + 1}:${columnName(col + cols - 1)}${this.next + row + rows}`);
    }
    // About 5.5 points for each letter. A column never gets smaller than its place in the PDF.
    for (const [i, x] of table.xs.slice(1).entries()) this.sheet.widths[i] = Math.min(80, Math.max(this.sheet.widths[i] ?? 0, 8, (x - table.xs[i]!) / 5.5));
    this.next += table.rows;
  }
  line(paragraph: Paragraph): void {
    this.sheet.cells.push(...itemText(paragraph).split('\t').map((text, col) => ({ row: this.next, col, text: text.trim(), number: cellNumber(text), bold: isBold(paragraph.runs) })));
    this.next += 1;
  }
}

export interface SheetNames { table: string; page: string; one: string }

export function sheetsOf(story: Story, mode: SheetMode, names: SheetNames): Sheet[] {
  if (mode === 'page') {
    return story.pages.flatMap((page, i) => {
      const writer = new SheetWriter(`${names.page} ${i + 1}`);
      for (const block of page.blocks) {
        if (block.kind === 'table') writer.table(block.table);
        else if (block.kind === 'paragraph') writer.line(block.paragraph);
      }
      return writer.sheet.cells.length ? [writer.sheet] : [];
    });
  }
  const tables = story.pages.flatMap((page) => page.blocks.flatMap((block) => (block.kind === 'table' ? [block.table] : [])));
  if (!tables.length) return [];
  const writers = mode === 'one' ? [new SheetWriter(names.one)] : tables.map((_, i) => new SheetWriter(`${names.table} ${i + 1}`));
  for (const [i, table] of tables.entries()) writers[mode === 'one' ? 0 : i]!.table(table);
  return writers.map((writer) => writer.sheet);
}

/** Excel keeps the look of cells in one list. Each number format gets two looks: normal and bold. */
class Looks {
  private readonly formats = ['General'];
  id(format: string, bold: boolean): number {
    if (!this.formats.includes(format)) this.formats.push(format);
    return this.formats.indexOf(format) * 2 + (bold ? 1 : 0);
  }
  xml(): string {
    const codes = this.formats.slice(1).map((format, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(format)}"/>`).join('');
    const looks = this.formats.flatMap((_, i) => [0, 1].map((bold) => `<xf numFmtId="${i ? 163 + i : 0}" fontId="${bold}" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyAlignment="1"><alignment vertical="top"${i ? '' : ' wrapText="1"'}/></xf>`));
    const font = (bold: string) => `<font>${bold}<sz val="11"/><name val="Calibri"/><family val="2"/></font>`;
    return xmlFile(`<styleSheet xmlns="${MAIN}">${codes ? `<numFmts count="${this.formats.length - 1}">${codes}</numFmts>` : ''}<fonts count="2">${font('')}${font('<b/>')}</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${looks.length}">${looks.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  }
}

function sheetXml({ cells, merges, widths }: Sheet, looks: Looks): string {
  const rows = new Map<number, SheetCell[]>();
  for (const cell of [...cells].sort((a, b) => a.row - b.row || a.col - b.col)) rows.set(cell.row, [...(rows.get(cell.row) ?? []), cell]);
  const data = [...rows].map(([row, list]) => `<row r="${row + 1}">${list.map(({ col, text, number, bold }) => {
    const at = `r="${columnName(col)}${row + 1}" s="${looks.id(number?.format ?? 'General', bold)}"`;
    return number ? `<c ${at}><v>${number.value}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(text.slice(0, 32_767))}</t></is></c>`;
  }).join('')}</row>`).join('');
  const columns = widths.length ? `<cols>${widths.map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width.toFixed(1)}" customWidth="1"/>`).join('')}</cols>` : '';
  return xmlFile(`<worksheet xmlns="${MAIN}">${columns}<sheetData>${data}</sheetData>${merges.length ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>` : ''}</worksheet>`);
}

export function xlsxParts(sheets: Sheet[]): Parts {
  const looks = new Looks();
  const file = (i: number) => `worksheets/sheet${i + 1}.xml`;
  const pages = Object.fromEntries(sheets.map((sheet, i) => [`xl/${file(i)}`, sheetXml(sheet, looks)]));
  return {
    '[Content_Types].xml': contentTypes({ 'xl/workbook.xml': 'spreadsheetml.sheet.main', 'xl/styles.xml': 'spreadsheetml.styles', ...Object.fromEntries(sheets.map((_, i) => [`xl/${file(i)}`, 'spreadsheetml.worksheet'])) }),
    '_rels/.rels': relations([{ id: 'rId1', type: 'officeDocument', target: 'xl/workbook.xml' }]),
    'xl/workbook.xml': xmlFile(`<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>${sheets.map(({ name }, i) => `<sheet name="${esc(name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': relations([...sheets.map((_, i) => ({ id: `rId${i + 1}`, type: 'worksheet', target: file(i) })), { id: `rId${sheets.length + 1}`, type: 'styles', target: 'styles.xml' }]),
    'xl/styles.xml': looks.xml(),
    ...pages,
  };
}
