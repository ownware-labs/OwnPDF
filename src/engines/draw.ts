import {
  BlendMode, LineCapStyle, LineJoinStyle, PDFDocument, PDFHexString, PDFName, degrees, drawSvgPath, rgb, setLineJoin,
  type PDFImage, type PDFOperator, type PDFPage,
} from '@cantoo/pdf-lib';
import { NOTE_LINES, NOTE_PATH, markPath, paintOf, rgbParts } from '../core/markShapes.ts';
import { BASELINE, LINE_HEIGHT, NOTE_SIZE, type FieldMark, type InkMark, type Mark, type NoteMark, type PictureMark, type ShapeMark, type TextMark } from '../core/marks.ts';
import type { PageFacts } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { Fonts } from './fonts.ts';
import type { JobPicture } from './protocol.ts';

/** Draws marks into a new PDF with one page for each page that has marks. qpdf then lays it over or under the original. */

const paint = (color: string) => rgb(...rgbParts(color));
/** The bundled fonts have no slanted letters, so the letters lean by this many degrees. */
const SLANT = 12;
const DARK = rgb(0.08, 0.15, 0.12);

async function drawText(page: PDFPage, mark: TextMark, fonts: Fonts): Promise<void> {
  const height = page.getHeight();
  const [cx, cy] = [mark.x + mark.width / 2, height - (mark.y + mark.height / 2)];
  const turn = (mark.angle * Math.PI) / 180;
  for (const [i, line] of mark.text.split('\n').entries()) {
    const runs = await fonts.runs(line, mark.font, mark.bold);
    const widths = runs.map((run) => run.font.widthOfTextAtSize(run.text, mark.size));
    const free = mark.width - widths.reduce((sum, width) => sum + width, 0);
    // The place of the letters, measured from the middle of the box, which is also the middle of the rotation.
    let dx = -mark.width / 2 + { left: 0, center: free / 2, right: free }[mark.align];
    const dy = mark.height / 2 - (i * LINE_HEIGHT + BASELINE) * mark.size;
    for (const [n, run] of runs.entries()) {
      page.drawText(run.text, {
        x: cx + dx * Math.cos(turn) - dy * Math.sin(turn), y: cy + dx * Math.sin(turn) + dy * Math.cos(turn),
        size: mark.size, font: run.font, color: paint(mark.color), opacity: mark.opacity, rotate: degrees(mark.angle), ...(mark.italic && { ySkew: degrees(SLANT) }),
      });
      dx += widths[n]!;
    }
  }
}

function drawPicture(page: PDFPage, mark: PictureMark, picture: PDFImage): void {
  const turn = (mark.angle * Math.PI) / 180;
  const [dx, dy] = [-mark.width / 2, -mark.height / 2];
  page.drawImage(picture, {
    x: mark.x + mark.width / 2 + dx * Math.cos(turn) - dy * Math.sin(turn), y: page.getHeight() - mark.y - mark.height / 2 + dx * Math.sin(turn) + dy * Math.cos(turn),
    width: mark.width, height: mark.height, rotate: degrees(mark.angle), opacity: mark.opacity, ...(mark.multiply && { blendMode: BlendMode.Multiply }),
  });
}

function drawPath(page: PDFPage, mark: ShapeMark | InkMark): void {
  const { stroke, line, fill, opacity, multiply } = paintOf(mark);
  page.drawSvgPath(markPath(mark), {
    x: 0, y: page.getHeight(), opacity, borderOpacity: opacity, borderLineCap: LineCapStyle.Round, ...(fill && { color: paint(fill) }),
    ...(stroke && { borderColor: paint(stroke), borderWidth: line }), ...(multiply && { blendMode: BlendMode.Multiply }),
  });
}

/** A real comment: a reader shows its text when the user opens it. It brings its own picture, so it looks the same everywhere. */
function addNote(pdf: PDFDocument, page: PDFPage, mark: NoteMark): void {
  const place = { x: 0, y: NOTE_SIZE, scale: 1, rotate: degrees(0) };
  const plain = { color: undefined, borderColor: undefined, borderWidth: 0, borderLineCap: LineCapStyle.Round };
  const icon: PDFOperator[] = [
    ...drawSvgPath(NOTE_PATH, { ...place, ...plain, color: paint(mark.color), borderColor: DARK, borderWidth: 1.2 }),
    ...drawSvgPath(NOTE_LINES, { ...place, ...plain, borderColor: DARK, borderWidth: 1.2 }),
  ];
  const look = pdf.context.register(pdf.context.formXObject(icon, { BBox: pdf.context.obj([0, 0, NOTE_SIZE, NOTE_SIZE]) }));
  const bottom = page.getHeight() - mark.y - NOTE_SIZE;
  const note = pdf.context.obj({
    Type: 'Annot', Subtype: 'Text', Name: 'Comment', F: 4, C: rgbParts(mark.color), Rect: [mark.x, bottom, mark.x + NOTE_SIZE, bottom + NOTE_SIZE],
    Contents: PDFHexString.fromText(mark.text), AP: { N: look },
  });
  page.node.addAnnot(pdf.context.register(note));
}

const LOOK = { borderColor: rgb(0.35, 0.45, 0.41), borderWidth: 1, backgroundColor: rgb(1, 1, 1), textColor: rgb(0, 0, 0) };

async function addField(pdf: PDFDocument, page: PDFPage, mark: FieldMark, fonts: Fonts): Promise<void> {
  const form = pdf.getForm();
  const { x, width, height } = mark;
  const y = page.getHeight() - mark.y - height;
  const require = (field: { enableRequired: () => void }) => { if (mark.required) field.enableRequired(); };
  switch (mark.field) {
    case 'text': {
      const field = form.createTextField(mark.name);
      if (mark.multiline) field.enableMultiline();
      field.addToPage(page, { x, y, width, height, ...LOOK });
      field.setFontSize(mark.multiline ? 12 : Math.max(6, Math.min(12, height * 0.62)));
      return require(field);
    }
    case 'check': {
      const field = form.createCheckBox(mark.name);
      field.addToPage(page, { x, y, width, height, ...LOOK });
      return require(field);
    }
    case 'choice': {
      const field = form.createDropdown(mark.name);
      field.setOptions(mark.options);
      field.addToPage(page, { x, y, width, height, ...LOOK });
      field.setFontSize(Math.max(6, Math.min(12, height * 0.62)));
      return require(field);
    }
    case 'radio': {
      const field = form.createRadioGroup(mark.name);
      const row = height / mark.options.length;
      const side = Math.min(row * 0.8, 16);
      for (const [i, option] of mark.options.entries()) {
        const top = mark.y + i * row;
        field.addOptionToPage(option, page, { x, y: page.getHeight() - top - (row + side) / 2, width: side, height: side, ...LOOK });
        const size = side * 0.8;
        const label: TextMark = {
          kind: 'text', id: '', page: mark.page, text: option, font: 'sans', bold: false, size, color: '#000000', opacity: 1, angle: 0, align: 'left',
          x: x + side + 6, y: top + (row - size * LINE_HEIGHT) / 2, width: width - side - 6, height: size * LINE_HEIGHT,
        };
        await drawText(page, label, fonts);
      }
      return require(field);
    }
  }
}

/** "stand" is the sign for letters that no font has. Without it, such a letter stops the work. */
export async function drawMarks(marks: Mark[], sizes: PageFacts[], pictures: JobPicture[], stand: string | null = null): Promise<{ bytes: Uint8Array; pages: number[] }> {
  const pdf = await PDFDocument.create();
  const fonts = new Fonts(pdf, stand);
  const embedded = new Map<string, PDFImage>();
  const pages = [...new Set(marks.map((mark) => mark.page))].sort((a, b) => a - b);
  for (const number of pages) {
    const size = sizes[number - 1]!;
    const page = pdf.addPage([size.width, size.height]);
    page.pushOperators(setLineJoin(LineJoinStyle.Round));
    for (const mark of marks.filter((entry) => entry.page === number)) {
      if (mark.kind === 'text') await drawText(page, mark, fonts);
      else if (mark.kind === 'shape' || mark.kind === 'ink') drawPath(page, mark);
      else if (mark.kind === 'note') addNote(pdf, page, mark);
      else if (mark.kind === 'field') await addField(pdf, page, mark, fonts);
      // A place of a signature request is a stamp and not a part of the page: see request.ts.
      else if (mark.kind === 'picture') {
        let picture = embedded.get(mark.asset);
        if (!picture) {
          const bytes = await bytesOf(pictures.find((entry) => entry.id === mark.asset)!.blob);
          picture = bytes[0] === 0xff ? await pdf.embedJpg(bytes) : await pdf.embedPng(bytes);
          embedded.set(mark.asset, picture);
        }
        drawPicture(page, mark, picture);
      }
    }
  }
  pdf.catalog.delete(PDFName.of('Metadata'));
  return { bytes: await pdf.save({ updateFieldAppearances: false }), pages };
}
