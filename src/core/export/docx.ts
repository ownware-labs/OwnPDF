import type { Run } from '../layout/lines.ts';
import { isWide } from '../layout/page.ts';
import type { Paragraph } from '../layout/paragraphs.ts';
import { areaOf, flowOf, type Block, type Story, type Table } from '../layout/story.ts';
import { familyOf } from './fontNames.ts';
import { Lists } from './lists.ts';
import { OFFICE, contentTypes, esc, relations, xmlFile, type Parts, type Relation } from './xml.ts';

/** Writes a document as the parts of a Word file. */

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DRAW = 'http://schemas.openxmlformats.org/drawingml/2006';
/** Word counts in twentieths of a point, and pictures in parts of 1/12700 point. */
const twips = (points: number): number => Math.round(points * 20);
const EMU = 12_700;
const MOST_COLUMNS = 63;

export interface WordOptions { pageBreaks: boolean }
interface Frame { left: number; right: number; top: number; bottom: number; width: number; height: number }

/** White text stands on a dark ground in the PDF. The Word file does not have that ground, so the text gets dark. */
const isPale = (color: string): boolean => [1, 3, 5].reduce((sum, at, i) => sum + parseInt(color.slice(at, at + 2), 16) * [0.3, 0.59, 0.11][i]!, 0) > 215;

class WordWriter {
  readonly links: Relation[] = [];
  readonly lists = new Lists();
  private readonly pictures: ReadonlyMap<string, string>;
  private readonly size: number;
  private readonly font: string;
  private drawings = 0;

  constructor(pictures: ReadonlyMap<string, string>, size: number, font: string) {
    this.pictures = pictures;
    this.size = size;
    this.font = font;
  }

  private relation(type: string, target: string, outside = false): string {
    const known = this.links.find((link) => link.type === type && link.target === target);
    if (known) return known.id;
    const id = `rId${this.links.length + 10}`;
    this.links.push({ id, type, target, outside });
    return id;
  }

  private run({ text, style, raise }: Run, size: number): string {
    const family = familyOf(style.font);
    const font = family === this.font ? '' : `<w:rFonts w:ascii="${esc(family)}" w:hAnsi="${esc(family)}" w:cs="${esc(family)}"${isWide(text) ? ` w:eastAsia="${esc(family)}"` : ''}/>`;
    const half = Math.round((raise ? size : style.size) * 2);
    const look = `${font}${style.bold ? '<w:b/>' : ''}${style.italic ? '<w:i/>' : ''}${style.color === '#000000' || isPale(style.color) ? '' : `<w:color w:val="${style.color.slice(1)}"/>`}${half === Math.round(this.size * 2) ? '' : `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>`}${raise ? `<w:vertAlign w:val="${raise === 'up' ? 'superscript' : 'subscript'}"/>` : ''}`;
    const body = text.split('\t').map((part) => (part ? `<w:t xml:space="preserve">${esc(part)}</w:t>` : '')).join('<w:tab/>');
    return `<w:r>${look ? `<w:rPr>${look}</w:rPr>` : ''}${body}</w:r>`;
  }

  paragraph(paragraph: Paragraph, before: number, extra: { front?: string; after?: number } = {}): string {
    const list = this.lists.place(paragraph);
    const { step, size, inset, first, align } = paragraph;
    const line = step ? Math.min(2, Math.max(0.85, step / (1.2 * size))) : 1;
    const indent = list ? '' : align === 'left' && (inset > 6 || Math.abs(first) > 4)
      ? `<w:ind w:left="${twips(Math.max(0, inset))}"${first > 0 ? ` w:firstLine="${twips(first)}"` : first < 0 ? ` w:hanging="${twips(Math.min(-first, Math.max(0, inset)))}"` : ''}/>` : '';
    const properties = [
      paragraph.heading ? `<w:pStyle w:val="Heading${paragraph.heading}"/>` : '', extra.front ?? '', list ? `<w:numPr><w:ilvl w:val="${paragraph.depth}"/><w:numId w:val="${list}"/></w:numPr>` : '',
      `<w:spacing w:before="${twips(Math.min(48, Math.max(0, before)))}" w:after="${twips(extra.after ?? 0)}" w:line="${Math.round(line * 240)}" w:lineRule="auto"/>`,
      indent, align === 'left' ? '' : `<w:jc w:val="${align}"/>`,
    ].join('');
    const own = paragraph.marker && !list ? [{ ...paragraph.runs[0]!, text: `${paragraph.marker.text} ` }, ...paragraph.runs] : paragraph.runs;
    const runs = own.map((run) => (run.url ? `<w:hyperlink r:id="${this.relation('hyperlink', run.url, true)}">${this.run(run, size)}</w:hyperlink>` : this.run(run, size))).join('');
    return `<w:p><w:pPr>${properties}</w:pPr>${runs}</w:p>`;
  }

  /** An empty line. Word needs one between two tables, and a table cannot start a page by itself. */
  filler(properties = ''): string {
    return `<w:p><w:pPr>${properties.startsWith('<w:page') ? properties : ''}<w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/>${properties.startsWith('<w:sect') ? properties : ''}</w:pPr></w:p>`;
  }

  table(table: Table, left: number): string {
    const widths = table.xs.slice(1).map((x, i) => Math.max(1, twips(x - table.xs[i]!)));
    const line = table.ruled ? 'w:val="single" w:sz="4" w:space="0" w:color="auto"' : 'w:val="nil"';
    const rows = Array.from({ length: table.rows }, (_, row) => {
      let out = '';
      for (let col = 0; col < widths.length;) {
        const cell = table.cells.find((entry) => row >= entry.row && row < entry.row + entry.rows && col >= entry.col && col < entry.col + entry.cols);
        const cols = cell?.cols ?? 1;
        const width = widths.slice(col, col + cols).reduce((sum, value) => sum + value, 0);
        const merge = !cell || cell.rows === 1 ? '' : cell.row === row ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>';
        const text = cell && cell.row === row ? cell.paragraphs.map((paragraph) => this.paragraph({ ...paragraph, inset: 0, first: 0 }, 0)).join('') : '';
        out += `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${cols > 1 ? `<w:gridSpan w:val="${cols}"/>` : ''}${merge}</w:tcPr>${text || '<w:p/>'}</w:tc>`;
        col += cols;
      }
      const height = twips(table.ys[row + 1]! - table.ys[row]!);
      return `<w:tr><w:trPr><w:trHeight w:val="${Math.max(1, height)}" w:hRule="atLeast"/></w:trPr>${out}</w:tr>`;
    }).join('');
    const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} ${line}/>`).join('');
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((sum, value) => sum + value, 0)}" w:type="dxa"/><w:tblInd w:w="${twips(Math.max(0, table.x - left))}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;
  }

  picture(block: Extract<Block, { kind: 'picture' }>, page: number, frame: Frame, front: string): string {
    const name = this.pictures.get(`${page}:${block.spot}`);
    if (!name) return front ? this.filler(front) : '';
    const { area } = block;
    const room = frame.width - frame.left - frame.right;
    const scale = Math.min(1, room / (area.right - area.x));
    const [width, height] = [Math.round((area.right - area.x) * scale * EMU), Math.round((area.bottom - area.y) * scale * EMU)];
    const middle = Math.abs((area.x + area.right) / 2 - (frame.left + room / 2)) < 12 && area.x > frame.left + 12;
    this.drawings += 1;
    const id = this.drawings;
    const shape = `<pic:pic xmlns:pic="${DRAW}/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${this.relation('image', `media/${name}`)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${width}" cy="${height}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`;
    const inline = `<wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${width}" cy="${height}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic xmlns:a="${DRAW}/main"><a:graphicData uri="${DRAW}/picture">${shape}</a:graphicData></a:graphic></wp:inline>`;
    return `<w:p><w:pPr>${front}<w:spacing w:before="60" w:after="60"/>${middle ? '<w:jc w:val="center"/>' : ''}</w:pPr><w:r><w:drawing>${inline}</w:drawing></w:r></w:p>`;
  }
}

/** Pages of the same size that follow each other share one section. */
function sections(story: Story): { frame: Frame; pages: number[] }[] {
  const out: { frame: Frame; pages: number[] }[] = [];
  for (const [i, { width, height, text }] of story.pages.entries()) {
    const last = out.at(-1);
    const own = text ? { left: text.x, right: width - text.right, top: text.y, bottom: height - text.bottom } : { left: 72, right: 72, top: 72, bottom: 72 };
    if (last && Math.abs(last.frame.width - width) < 3 && Math.abs(last.frame.height - height) < 3) {
      last.pages.push(i);
      if (text) for (const side of ['left', 'right', 'top', 'bottom'] as const) last.frame[side] = Math.min(last.frame[side], own[side]);
    } else out.push({ frame: { width, height, ...own }, pages: [i] });
  }
  for (const { frame } of out) {
    for (const side of ['left', 'right', 'top'] as const) frame[side] = Math.min(Math.max(18, frame[side]), 0.3 * frame.width);
    // Word fonts can be a little higher, so the text gets more room at the bottom.
    frame.bottom = Math.min(Math.max(14, frame.bottom * 0.6), 72);
  }
  return out;
}

const sectionEnd = ({ width, height, left, right, top, bottom }: Frame): string =>
  `<w:sectPr><w:pgSz w:w="${twips(width)}" w:h="${twips(height)}"${width > height ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${twips(top)}" w:right="${twips(right)}" w:bottom="${twips(bottom)}" w:left="${twips(left)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;

function styles(font: string, size: number): string {
  const heading = (level: number) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${level - 1}"/></w:pPr></w:style>`;
  const half = Math.round(size * 2);
  return xmlFile(`<w:styles xmlns:w="${WORD}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${esc(font)}" w:hAnsi="${esc(font)}" w:eastAsia="Microsoft YaHei" w:cs="${esc(font)}"/><w:sz w:val="${half}"/><w:szCs w:val="${half}"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[1, 2, 3, 4, 5].map(heading).join('')}</w:styles>`);
}

function mainFont(blocks: Block[]): string {
  const sums = new Map<string, number>();
  const all = blocks.flatMap((block) => (block.kind === 'paragraph' ? [block.paragraph] : block.kind === 'table' ? block.table.cells.flatMap((cell) => cell.paragraphs) : []));
  for (const { runs } of all) for (const { style, text } of runs) if (!isWide(text)) sums.set(style.font, (sums.get(style.font) ?? 0) + text.length);
  return familyOf([...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '');
}

export function docxParts(story: Story, { pageBreaks }: WordOptions, pictures: ReadonlyMap<string, string>): Parts {
  const size = Math.round(story.size * 2) / 2;
  const font = mainFont(story.pages.flatMap((page) => page.blocks));
  const writer = new WordWriter(pictures, size, font);
  const pageOf = new Map(story.pages.flatMap((page, i) => page.blocks.flatMap((block) => (block.kind === 'picture' ? [[block, i] as const] : []))));
  const parts = sections(story);
  let body = '';
  for (const [number, { frame, pages }] of parts.entries()) {
    const groups = pageBreaks ? pages.map((page) => story.pages[page]!.blocks) : [flowOf({ ...story, pages: pages.map((page) => story.pages[page]!) })];
    for (const [i, blocks] of groups.entries()) {
      let front = i ? '<w:pageBreakBefore/>' : '';
      if (!blocks.length && front) body += writer.filler(front);
      let last: Block | null = null;
      for (const [at, block] of blocks.entries()) {
        const next = blocks[at + 1];
        const [area, above] = [areaOf(block), last ? areaOf(last) : null];
        const gap = above && area.y > above.y ? area.y - above.bottom : 0;
        if (block.kind === 'paragraph') body += writer.paragraph(block.paragraph, gap - Math.max(0, block.paragraph.step - block.paragraph.size), { front, after: next?.kind === 'table' ? Math.min(24, Math.max(0, next.table.y - block.paragraph.bottom)) : 0 });
        else if (block.kind === 'picture') body += writer.picture(block, pageOf.get(block)!, frame, front);
        else body += (front || last?.kind === 'table' ? writer.filler(front) : '') + (block.table.xs.length - 1 > MOST_COLUMNS ? '' : writer.table(block.table, frame.left));
        front = '';
        last = block;
      }
      if (last?.kind === 'table') body += writer.filler();
    }
    if (number < parts.length - 1) body += writer.filler(sectionEnd(frame));
  }
  body += sectionEnd(parts.at(-1)!.frame);
  return {
    '[Content_Types].xml': contentTypes({ 'word/document.xml': 'wordprocessingml.document.main', 'word/styles.xml': 'wordprocessingml.styles', 'word/numbering.xml': 'wordprocessingml.numbering' }),
    '_rels/.rels': relations([{ id: 'rId1', type: 'officeDocument', target: 'word/document.xml' }]),
    'word/document.xml': xmlFile(`<w:document xmlns:w="${WORD}" xmlns:r="${OFFICE}" xmlns:wp="${DRAW}/wordprocessingDrawing" xmlns:a="${DRAW}/main"><w:body>${body}</w:body></w:document>`),
    'word/styles.xml': styles(font, size),
    'word/numbering.xml': xmlFile(`<w:numbering xmlns:w="${WORD}">${writer.lists.xml()}</w:numbering>`),
    'word/_rels/document.xml.rels': relations([{ id: 'rId1', type: 'styles', target: 'styles.xml' }, { id: 'rId2', type: 'numbering', target: 'numbering.xml' }, ...writer.links]),
  };
}
