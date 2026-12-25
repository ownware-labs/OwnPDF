import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fontkit from '@cantoo/fontkit';
import { PDFDict, PDFDocument, PDFHexString, PDFName, PDFString, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';

/** A file that holds private words in every way that a PDF can hold them. The tests redact all of them. */

const [HAN, NOTO] = ['node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf', 'node_modules/@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf'];
const SIZE = { width: 595, height: 842 };

/** Areas to remove, for each page as it is seen, in points from the upper left corner. */
export interface Secret { page: number; name: string; x: number; y: number; width: number; height: number }
export const SECRETS: Secret[] = [
  { page: 1, name: 'plain', x: 81, y: 85, width: 78, height: 20 },
  { page: 1, name: 'kerned', x: 81, y: 125, width: 78, height: 20 },
  { page: 1, name: 'commands', x: 80, y: 165, width: 70, height: 20 },
  { page: 1, name: 'own font', x: 84, y: 205, width: 72, height: 20 },
  { page: 1, name: 'chinese', x: 88.2, y: 245, width: 55.6, height: 20 },
  { page: 1, name: 'spoken', x: 81, y: 285, width: 78, height: 20 },
  { page: 1, name: 'turned', x: 80.5, y: 420, width: 60.5, height: 51 },
  { page: 2, name: 'group', x: 81, y: 85, width: 78, height: 20 },
  { page: 2, name: 'drawn letters', x: 95, y: 245, width: 60, height: 20 },
  { page: 2, name: 'pattern', x: 60, y: 330, width: 120, height: 40 },
  { page: 2, name: 'shading', x: 300, y: 330, width: 60, height: 40 },
  { page: 3, name: 'photo', x: 80, y: 100, width: 60, height: 40 },
  { page: 3, name: 'clear picture', x: 330, y: 100, width: 60, height: 40 },
  { page: 3, name: 'small picture', x: 65, y: 410, width: 20, height: 20 },
  { page: 3, name: 'stencil', x: 325, y: 410, width: 20, height: 40 },
  { page: 4, name: 'outlines', x: 70, y: 80, width: 100, height: 40 },
  { page: 4, name: 'on a colour', x: 81, y: 205, width: 68, height: 20 },
  { page: 5, name: 'turned page', x: 81, y: 85, width: 74, height: 20 },
];

const stream = (page: PDFPage, content: string) => page.node.addContentStream(page.doc.context.register(page.doc.context.flateStream(content)));
function resource(page: PDFPage, kind: string, name: string, value: object): void {
  const { context } = page.doc;
  const resources = page.node.Resources()!;
  const entries = resources.lookupMaybe(PDFName.of(kind), PDFDict) ?? context.obj({});
  entries.set(PDFName.of(name), 'objectNumber' in value ? (value as never) : context.obj(value as never));
  resources.set(PDFName.of(kind), entries);
}
const hex = (font: PDFFont, text: string): string => font.encodeText(text).toString();

export async function secrets(): Promise<PDFDocument> {
  const pdf = await PDFDocument.create();
  const { context } = pdf;
  pdf.registerFontkit(fontkit as unknown as Parameters<PDFDocument['registerFontkit']>[0]);
  const own = await pdf.embedFont(readFileSync(NOTO), { subset: true });
  const han = await pdf.embedFont(readFileSync(HAN), { subset: true });
  const plain = context.register(context.obj({ Type: 'Font', Subtype: 'Type1', BaseFont: 'Helvetica', Encoding: 'WinAnsiEncoding' }));
  const add = (): PDFPage => {
    const page = pdf.addPage([SIZE.width, SIZE.height]);
    resource(page, 'Font', 'P', plain);
    resource(page, 'Font', 'O', own.ref);
    resource(page, 'Font', 'H', han.ref);
    return page;
  };

  const [text, groups, pictures, shapes, turned] = [add(), add(), add(), add(), add()] as [PDFPage, PDFPage, PDFPage, PDFPage, PDFPage];
  stream(text, [
    'BT /P 14 Tf 60 742 Td (left SECRETAA right) Tj ET',
    'BT /P 14 Tf 0.5 Tc 1 Tw 0 1 1 0 k 60 702 Td [(le) 20 (ft ) -30 (SEC) 40 (RETBB ) 10 (right)] TJ ET',
    '0 g BT /P 14 Tf 90 Tz 60 662 Td 0 TL 0 0 (left SECRETCC right) " 100 Tz ET',
    `BT /O 14 Tf 60 622 Td ${hex(own, 'left SECRETDD right')} Tj ET`,
    `BT /H 14 Tf 60 582 Td ${hex(han, '左边机密文字右边')} Tj ET`,
    'BT /P 14 Tf 60 542 Td (left ) Tj /Span <</ActualText (SECRETEE)>> BDC (SECRETEE) Tj EMC ( right) Tj ET',
    'q 0.866 0.5 -0.5 0.866 60 360 cm BT /P 14 Tf 0 0 Td (left SECRETFF right) Tj ET Q',
    'BT /P 14 Tf 3 Tr 60 300 Td (hidden words) Tj 0 Tr ET',
  ].join('\n'));

  const group = context.register(context.flateStream('BT /P 14 Tf 0 0 Td (left SECRETGG right) Tj ET 0 0 1 rg 0 -8 60 3 re f', { Type: 'XObject', Subtype: 'Form', BBox: [-5, -20, 200, 20], Resources: { Font: { P: plain } } }));
  const outer = context.register(context.flateStream('q 1 0 0 1 10 0 cm /In Do Q', { Type: 'XObject', Subtype: 'Form', BBox: [-5, -20, 220, 20], Resources: { XObject: { In: group } } }));
  resource(groups, 'XObject', 'Out', outer);
  const box = (w: number) => context.register(context.stream(`600 0 0 0 ${w} 600 d1 0 0 ${w} 600 re f`));
  resource(groups, 'Font', 'T3', {
    Type: 'Font', Subtype: 'Type3', FontBBox: [0, 0, 600, 600], FontMatrix: [0.001, 0, 0, 0.001, 0, 0], FirstChar: 65, LastChar: 66, Widths: [600, 600],
    CharProcs: { A: box(300), B: box(500) }, Encoding: { Type: 'Encoding', Differences: [65, 'A', 'B'] }, Resources: {},
  });
  resource(groups, 'Pattern', 'Tile', context.register(context.flateStream('BT /P 6 Tf 1 2 Td (SECRETHH) Tj ET', { Type: 'Pattern', PatternType: 1, PaintType: 1, TilingType: 1, BBox: [0, 0, 40, 10], XStep: 40, YStep: 10, Resources: { Font: { P: plain } } })));
  resource(groups, 'Shading', 'Sh', { ShadingType: 2, ColorSpace: 'DeviceRGB', Coords: [260, 0, 460, 0], Function: { FunctionType: 2, Domain: [0, 1], C0: [1, 0, 0], C1: [0, 0, 1], N: 1 } });
  stream(groups, [
    'q 1 0 0 1 50 742 cm /Out Do Q', 'q 1 0 0 1 50 662 cm /Out Do Q', 'BT /T3 14 Tf 60 582 Td (ABABABABABAB) Tj ET',
    '/Pattern cs /Tile scn 40 440 160 90 re f', 'q 260 440 200 90 re W n /Sh sh Q',
    'q 0 0 0 1 K 2 w 60 380 200 30 re S 1 0 0 0 k BT /P 14 Tf 70 390 Td (cyan stays cyan) Tj ET Q',
  ].join('\n'));

  const images = join(import.meta.dirname, 'images');
  const photo = await pdf.embedJpg(readFileSync(join(images, 'photo.jpg')));
  const clear = await pdf.embedPng(readFileSync(join(images, 'clear.png')));
  pictures.drawImage(photo, { x: 50, y: 592, width: 200, height: 200 });
  pictures.drawImage(clear, { x: 300, y: 592, width: 200, height: 200 });
  resource(pictures, 'XObject', 'Mask', context.register(context.stream(Uint8Array.from({ length: 32 }, (_, i) => (i % 4 < 2 ? 0xf0 : 0x0f)), { Type: 'XObject', Subtype: 'Image', Width: 16, Height: 16, BitsPerComponent: 1, ImageMask: true })));
  stream(pictures, 'q 60 0 0 60 50 382 cm BI /W 2 /H 2 /BPC 8 /CS /RGB /F /AHx ID ff000000ff000000ffffff00> EI Q\n0 0.5 0 rg q 60 0 0 60 310 382 cm /Mask Do Q');

  stream(shapes, [
    '1 0 0 RG 2 w 70 730 m 90 760 110 700 130 750 c 150 730 l S', '0 g 80 735 10 20 re 95 735 10 20 re f', '0.8 0.8 0.8 RG 40 722 m 300 722 l S',
    '1 0.95 0.6 rg 40 600 400 50 re f', '0 g BT /P 14 Tf 60 622 Td (left SECRETII right) Tj ET', '0 0 1 rg 300 742 40 40 re f',
  ].join('\n'));

  // A page that lies on its side, with its own visible part.
  turned.node.set(PDFName.of('MediaBox'), context.obj([0, 0, 900, 700]));
  turned.node.set(PDFName.of('CropBox'), context.obj([20, 30, 862, 625]));
  turned.node.set(PDFName.of('Rotate'), context.obj(90));
  stream(turned, 'q 0 1 -1 0 120 90 cm BT /P 14 Tf 0 0 Td (left SECRETJJ right) Tj ET Q');

  text.node.set(PDFName.of('PieceInfo'), context.obj({ Writer: { Private: PDFString.of('SECRETKK') } }));
  text.node.set(PDFName.of('Annots'), context.obj([
    context.register(context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [500, 780, 520, 800], Contents: PDFHexString.fromText('SECRETLL') })),
    context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [81, 737, 159, 757], A: { S: 'URI', URI: PDFString.of('https://example.org/SECRETMM') } })),
    context.register(context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [300, 737, 371, 757], A: { S: 'URI', URI: PDFString.of('https://example.org/stays') } })),
  ]));
  const outline = context.nextRef();
  const entry = context.register(context.obj({ Title: PDFHexString.fromText('SECRETNN'), Parent: outline, Dest: [text.ref, 'Fit'] }));
  context.assign(outline, context.obj({ Type: 'Outlines', First: entry, Last: entry, Count: 1 }));
  pdf.catalog.set(PDFName.of('Outlines'), outline);
  pdf.catalog.set(PDFName.of('StructTreeRoot'), context.register(context.obj({ Type: 'StructTreeRoot', K: [{ Type: 'StructElem', S: 'P', Alt: PDFString.of('SECRETOO') }] })));
  pdf.setTitle('SECRETPP');
  await pdf.attach(new TextEncoder().encode('SECRETQQ'), 'SECRETRR.txt', { creationDate: new Date(0), modificationDate: new Date(0) });
  return pdf;
}
