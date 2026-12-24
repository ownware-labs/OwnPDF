import { gridsOf, type Grid } from './grids.ts';
import { plain, rowsOf, type Line, type Row } from './lines.ts';
import { around, isWide, leaning, median, within, type Area, type Letter, type PageText } from './page.ts';
import { append, isBold, paragraphsOf, type Paragraph } from './paragraphs.ts';
import { regionsOf, type TableLines } from './regions.ts';

/** The whole document as blocks in reading order. All "PDF to ..." tools use it. */

export interface TableCell { row: number; col: number; rows: number; cols: number; paragraphs: Paragraph[] }
/** "xs" and "ys" are the edges of the columns and rows. "ruled": the table has lines in the PDF. */
export interface Table extends Area { xs: number[]; ys: number[]; rows: number; cells: TableCell[]; ruled: boolean }
/** "turned": the text stands on its side in the PDF. Its places are those that it has after it is turned back. */
export type Block = { kind: 'paragraph'; paragraph: Paragraph; turned: boolean } | { kind: 'table'; table: Table } | { kind: 'picture'; spot: number; area: Area };
export interface StoryPage { width: number; height: number; blocks: Block[]; text: Area | null }
export interface Story { pages: StoryPage[]; size: number }

export const areaOf = (block: Block): Area => (block.kind === 'paragraph' ? block.paragraph : block.kind === 'table' ? block.table : block.area);

/** Text that stands on the side, or on its head, is turned back before it is read. */
const leans = (letter: Letter): number => leaning(letter.angle);

function turnedBack(letters: Letter[], angle: number): Letter[] {
  const turn = (angle * Math.PI) / 180;
  return letters.map((letter) => {
    // The angle counts against the clock, and y grows downwards here.
    const x = letter.x * Math.cos(turn) - letter.base * Math.sin(turn);
    return { ...letter, x, right: x + letter.right - letter.x, base: letter.x * Math.sin(turn) + letter.base * Math.cos(turn), angle: 0 };
  });
}

const EDGE = 0.13;
/** The text of a row in every form that can come back on another page: each number stays the same, or it counts the pages. */
function forms(row: Row, page: number): string[] {
  const parts = row.pieces.map((piece) => plain(piece.runs)).join(' ').replaceAll(/\s+/g, ' ').split(/(\d+)/);
  let out = [''];
  for (const [i, part] of parts.entries()) out = i % 2 && i < 8 ? out.flatMap((form) => [form + part, `${form}#${Number(part) - page}`]) : out.map((form) => form + part);
  return out;
}

/** The repeated rows that stand at the edge, with a clear gap to the text. A line of the text can come back at the same place too. */
function outermost(rows: Row[], isRepeated: (row: Row) => boolean): Row[] {
  const count = rows.findIndex((row) => !isRepeated(row));
  if (count < 1) return count ? rows : [];
  const [last, next] = [rows[count - 1]!, rows[count]!];
  const size = Math.max(...next.pieces.map((piece) => piece.size));
  const usual = median(rows.slice(1).map((row, i) => Math.abs(row.base - rows[i]!.base)));
  return Math.abs(next.base - last.base) > Math.max(1.6 * size, 1.1 * Math.min(usual, 2.2 * size)) ? rows.slice(0, count) : [];
}

/** Books put a different line on left and right pages. */
const mostPages = (count: number): number => Math.max(2, Math.ceil(count * (count > 5 ? 0.4 : 0.6)));

const placeKey = (area: Area): string => [area.x, area.y, area.right, area.bottom].map(Math.round).join(' ');
/** A picture at the edge that comes back at the same place, such as a logo. */
function repeatedPlaces(pages: PageText[]): Set<string> {
  const counts = new Map<string, number>();
  for (const { height, pictures } of pages) for (const key of new Set(pictures.filter(({ y, bottom }) => bottom < EDGE * height || y > (1 - EDGE) * height).map(placeKey))) counts.set(key, (counts.get(key) ?? 0) + 1);
  return new Set([...counts].flatMap(([key, count]) => (count >= mostPages(pages.length) ? [key] : [])));
}

/** Rows at the top or bottom edge that come back on most pages: page numbers, titles, dates. */
function repeated(pages: { height: number; rows: Row[] }[]): Set<Row> {
  const out = new Set<Row>();
  if (pages.length < 2) return out;
  const found = new Map<string, Row[]>();
  for (const [i, { height, rows }] of pages.entries()) {
    for (const row of rows) {
      if (row.base > EDGE * height && row.base < (1 - EDGE) * height) continue;
      const place = Math.round((row.base > height / 2 ? height - row.base : row.base) / 4);
      for (const form of forms(row, i)) found.set(`${form}|${place}`, [...(found.get(`${form}|${place}`) ?? []), row]);
    }
  }
  const least = mostPages(pages.length);
  for (const rows of found.values()) if (rows.length >= least) for (const row of rows) out.add(row);
  return new Set(pages.flatMap(({ height, rows }) => {
    const top = rows.filter((row) => row.base <= height / 2 || !out.has(row));
    const bottom = rows.filter((row) => row.base > height / 2 || !out.has(row)).reverse();
    return [...outermost(top, (row) => out.has(row)), ...outermost(bottom, (row) => out.has(row))];
  }));
}

const spread = (values: number[]): number => Math.max(...values) - Math.min(...values);

/** One cell alone does not show how its text is set. The whole column does: numbers often end at the same place. The first row can be different. */
function setAligns(table: Table): Table {
  for (let col = 0; col < table.xs.length - 1; col += 1) {
    const cells = table.cells.filter((cell) => cell.col === col && cell.cols === 1 && cell.paragraphs.length > 0);
    const body = cells.filter((cell) => cell.row > 0).flatMap((cell) => cell.paragraphs);
    if (body.length < 2) continue;
    const [left, right, middle] = [body.map((item) => item.x), body.map((item) => item.right), body.map((item) => item.x + item.right)];
    const align = spread(left) < 2 ? 'left' : spread(right) < 2 ? 'right' : spread(middle) < 4 ? 'center' : null;
    if (!align) continue;
    for (const item of cells.flatMap((cell) => cell.paragraphs)) {
      const fits = align === 'left' ? Math.abs(item.x - left[0]!) < 2 : align === 'right' ? Math.abs(item.right - right[0]!) < 2 : true;
      item.align = fits ? align : 'left';
    }
  }
  return table;
}

const asTable = (table: TableLines): Table => setAligns({
  ...table, ruled: false,
  cells: table.cells.map(({ lines, ...cell }) => ({ ...cell, paragraphs: paragraphsOf(lines, { x: table.xs[cell.col]!, right: table.xs[cell.col + 1]! }) })),
});

/** A ruled table, when enough of its cells have text. Otherwise the lines are a drawing or a frame. */
function filled(grid: Grid, page: PageText): { table: Table; letters: Set<Letter> } | null {
  const inside = page.letters.filter((letter) => leans(letter) === 0 && within(grid, (letter.x + letter.right) / 2, letter.base - letter.style.size * 0.3));
  const cells = grid.cells.map((cell): TableCell => {
    const own = inside.filter((letter) => within(cell, (letter.x + letter.right) / 2, letter.base - letter.style.size * 0.3));
    const lines = regionsOf(rowsOf(own, page.links)).flatMap((region): Line[] => (region.kind === 'lines' ? region.lines : region.table.cells.flatMap((part) => part.lines)));
    return { row: cell.row, col: cell.col, rows: cell.rows, cols: cell.cols, paragraphs: paragraphsOf(lines, { x: cell.x + 2, right: cell.right - 2 }) };
  });
  const full = cells.filter((cell) => cell.paragraphs.length > 0).length;
  if (full < 2 || full < cells.length * 0.15) return null;
  return { table: setAligns({ x: grid.x, y: grid.y, right: grid.right, bottom: grid.bottom, xs: grid.xs, ys: grid.ys, rows: grid.ys.length - 1, cells, ruled: true }), letters: new Set(inside) };
}

const bodySize = (pages: Paragraph[]): number => {
  const sums = new Map<number, number>();
  for (const { size, runs } of pages) sums.set(Math.round(size * 2) / 2, (sums.get(Math.round(size * 2) / 2) ?? 0) + plain(runs).length);
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
};

const isBullet = (item: Paragraph): boolean => item.marker !== null && !item.marker.ordered;

/** Large text is a heading. So is a short bold line of the normal size. */
function setHeadings(paragraphs: Paragraph[], size: number): void {
  const text = (item: Paragraph) => plain(item.runs).trim();
  const large = paragraphs.filter((item) => item.size >= size * 1.12 && item.lines <= 3 && text(item).length <= 200 && /\p{L}/u.test(text(item)) && !isBullet(item));
  const sizes: number[] = [];
  for (const value of large.map((item) => item.size).sort((a, b) => b - a)) if (!sizes.length || sizes.at(-1)! - value > 0.6) sizes.push(value);
  for (const item of large) item.heading = Math.min(4, sizes.findIndex((value) => value - item.size <= 0.6) + 1);
  for (const item of paragraphs) {
    if (item.heading || isBullet(item) || item.lines > 1 || !isBold(item.runs) || Math.abs(item.size - size) > 0.12 * size) continue;
    if (text(item).length <= 80 && /\p{L}/u.test(text(item)) && !/[.,;:。，；：]$/.test(text(item)) && !text(item).includes('\t')) item.heading = Math.min(5, sizes.length + 1);
  }
  // "1. Introduction" is a heading with a number and no list.
  for (const item of paragraphs) if (item.heading && item.marker) [item.runs, item.marker] = [[{ ...item.runs[0]!, text: `${item.marker.text} ${item.runs[0]!.text}` }, ...item.runs.slice(1)], null];
}

/** True when a paragraph goes on in the next column or on the next page. */
function goesOn(a: Paragraph, b: Paragraph): boolean {
  if (a.heading || b.heading || b.marker || a.align !== b.align || Math.abs(a.size - b.size) > 0.08 * a.size) return false;
  const [end, start] = [plain(a.runs).trimEnd(), plain(b.runs)];
  return (/[\p{L}\p{N},;-]$/u.test(end) && /^\p{Ll}/u.test(start)) || (isWide(end.slice(-1)) && isWide(start) && !/[。！？：；”）]$/.test(end) && a.lines > 1);
}

function joinParts(blocks: Block[]): Block[] {
  const out: Block[] = [];
  for (const block of blocks) {
    const last = out.at(-1);
    if (last?.kind === 'paragraph' && block.kind === 'paragraph' && last.turned === block.turned && goesOn(last.paragraph, block.paragraph)) {
      const runs = [...last.paragraph.runs];
      append(runs, block.paragraph.runs);
      out[out.length - 1] = { ...last, paragraph: { ...last.paragraph, runs, lines: last.paragraph.lines + block.paragraph.lines } };
    } else out.push(block);
  }
  return out;
}

/** The whole text as one stream, with no page ends in it. */
export const flowOf = (story: Story): Block[] => joinParts(story.pages.flatMap((page) => page.blocks));

/** Puts a picture before the first block that starts below it in the same column. */
function insert(blocks: Block[], picture: Block): void {
  const area = areaOf(picture);
  const at = blocks.findIndex((block) => {
    const other = areaOf(block);
    return other.y >= area.y - 2 && other.x < area.right && other.right > area.x;
  });
  blocks.splice(at < 0 ? blocks.length : at, 0, picture);
}

export interface StoryOptions { withoutEdges: boolean }

export function storyOf(pages: PageText[], { withoutEdges }: StoryOptions): Story {
  const parts = pages.map((page) => {
    const tables = gridsOf(page.rules).flatMap((grid) => filled(grid, page) ?? []);
    const free = page.letters.filter((letter) => !tables.some((table) => table.letters.has(letter)));
    const turned = [...new Set(free.map(leans))].filter((angle) => angle !== 0);
    return {
      page, height: page.height, tables: tables.map(({ table }) => table), rows: rowsOf(free.filter((letter) => leans(letter) === 0), page.links),
      turned: turned.map((angle) => rowsOf(turnedBack(free.filter((letter) => leans(letter) === angle), angle), [])),
    };
  });
  const edges = withoutEdges ? repeated(parts) : new Set<Row>();
  const logos = withoutEdges ? repeatedPlaces(pages) : new Set<string>();
  const out = parts.map(({ page, tables, rows, turned }): StoryPage => {
    const kept = rows.filter((row) => !edges.has(row));
    // A ruled table divides the text above it from the text below it.
    const tops = tables.map((table) => table.y).sort((a, b) => a - b);
    const bands = [...tops, Infinity].map((to, i) => kept.filter((row) => row.base <= to && row.base > (tops[i - 1] ?? -Infinity)));
    const column = around([...kept.flatMap((row) => row.pieces), ...tables]);
    const blocks = bands.flatMap((band, i): Block[] => [
      ...regionsOf(band, column).flatMap((region): Block[] => (region.kind === 'table' ? [{ kind: 'table', table: asTable(region.table) }] : paragraphsOf(region.lines, region.column).map((paragraph) => ({ kind: 'paragraph', paragraph, turned: false })))),
      ...tables.filter((table) => table.y === tops[i]).map((table): Block => ({ kind: 'table', table })),
    ]);
    const whole = page.width * page.height;
    const seen = page.pictures.filter((picture) => !logos.has(placeKey(picture))).map((picture) => ({ spot: picture.spot, x: Math.max(0, picture.x), y: Math.max(0, picture.y), right: Math.min(page.width, picture.right), bottom: Math.min(page.height, picture.bottom) }));
    for (const { spot, ...area } of seen) {
      const [width, height] = [area.right - area.x, area.bottom - area.y];
      // A picture behind the whole page is a scan or a background.
      if (Math.min(width, height) >= 8 && !(page.letters.length && width * height > 0.85 * whole)) insert(blocks, { kind: 'picture', spot, area });
    }
    const text = blocks.length ? around(blocks.map(areaOf)) : null;
    for (const part of turned) for (const region of regionsOf(part)) if (region.kind === 'lines') blocks.push(...paragraphsOf(region.lines, region.column).map((paragraph): Block => ({ kind: 'paragraph', paragraph, turned: true })));
    return { width: page.width, height: page.height, blocks, text };
  });
  const free = out.flatMap((page) => page.blocks.flatMap((block) => (block.kind === 'paragraph' ? [block.paragraph] : [])));
  const size = bodySize([...free, ...out.flatMap((page) => page.blocks.flatMap((block) => (block.kind === 'table' ? block.table.cells.flatMap((cell) => cell.paragraphs) : [])))]);
  setHeadings(free, size);
  return { pages: out.map((page) => ({ ...page, blocks: joinParts(page.blocks) })), size };
}
