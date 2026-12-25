import { PDFDocument, PDFHexString, type PDFEmbeddedPage } from '@cantoo/pdf-lib';
import { PdfObjects } from '../core/archive/objects.ts';
import { seenSize } from '../core/boxes.ts';
import { Problem } from '../core/errors.ts';
import { writeRequest } from '../core/request/file.ts';
import { REQUEST_FILE, afterSigning, nextPeople, placesOf, stampName, type SignRequest } from '../core/request/request.ts';
import { dropEmptyFileList, keepStartView, removeStamps } from '../core/request/objects.ts';
import type { PageFacts, PlaceStamp, Plan } from '../core/types.ts';
import { localTime } from './clock.ts';
import { drawMarks } from './draw.ts';
import { layOver } from './layOver.ts';
import { writeObjects } from './objects.ts';
import { readJson, readPages } from './pageObjects.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobPicture, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { OUT, checked, eachWhole } from './sources.ts';

/** Writes a signature request into a PDF, and the answers of one person. */

const [DATA, NEXT, CLEAN] = ['/request.json', '/next.pdf', '/clean.pdf'];
/** Print it, and let nobody move or change it by accident. */
const PRINT_AND_LOCKED = 196;

/** A PDF with one page for each page that has places. Each place is a stamp that brings its own picture. */
async function drawStamps(stamps: PlaceStamp[], sizes: PageFacts[]): Promise<{ bytes: Uint8Array; pages: number[] }> {
  const looks = await drawMarks(stamps.flatMap(({ marks }, i) => marks.map((mark) => ({ ...mark, page: i + 1 }))), stamps, [], '?');
  const pdf = await PDFDocument.create();
  const forms: PDFEmbeddedPage[] = await pdf.embedPdf(looks.bytes, stamps.map((_, i) => i));
  for (const form of forms) await form.embed();
  const pages = [...new Set(stamps.map(({ page }) => page))].sort((a, b) => a - b);
  for (const number of pages) {
    const { width, height } = sizes[number - 1]!;
    const page = pdf.addPage([width, height]);
    for (const [i, stamp] of stamps.entries()) {
      if (stamp.page !== number) continue;
      const bottom = height - stamp.y - stamp.height;
      page.node.addAnnot(pdf.context.register(pdf.context.obj({
        Type: 'Annot', Subtype: 'Stamp', F: PRINT_AND_LOCKED, NM: PDFHexString.fromText(stampName(stamp.id)), Contents: PDFHexString.fromText(stamp.text),
        Rect: [stamp.x, bottom, stamp.x + stamp.width, bottom + stamp.height], AP: { N: forms[i]!.ref },
      })));
    }
  }
  return { bytes: await pdf.save({ updateFieldAppearances: false }), pages };
}

/** Changes objects of the file and writes it again. */
function change(qpdf: Qpdf, from: string, to: string, work: (objects: PdfObjects, pages: string[]) => void): void {
  const json = readJson(qpdf, from, ['--json-key=qpdf', '--json-key=pages']);
  const objects = new PdfObjects(json, new Map());
  work(objects, json.pages.map((page) => page.object));
  qpdf.write(to, writeObjects(qpdf, from, objects));
}

/** Puts the data into the file, or takes it out when nobody has to sign any more. */
function withData(qpdf: Qpdf, path: string, request: SignRequest, isDone: boolean): Uint8Array<ArrayBuffer> {
  if (isDone) {
    qpdf.run([path, `--remove-attachment=${REQUEST_FILE}`, CLEAN]);
    change(qpdf, CLEAN, OUT, dropEmptyFileList);
  } else {
    qpdf.write(DATA, new TextEncoder().encode(writeRequest(request)));
    qpdf.run([path, '--add-attachment', DATA, `--key=${REQUEST_FILE}`, `--filename=${REQUEST_FILE}`, '--mimetype=application/json', '--replace', '--', '--object-streams=generate', OUT]);
  }
  return qpdf.read(OUT);
}

/** The next person must be able to use the file, so it is opened again in the same way as on their screen. */
async function confirm(name: string, bytes: Uint8Array<ArrayBuffer>, isDone: boolean): Promise<void> {
  const doc = await PdfiumDoc.open(bytes, '');
  const { request } = doc.facts();
  doc.close();
  if (request === 'broken' || Boolean(request) === isDone) throw new Problem('check-failed', name);
}

const names = (request: SignRequest): string => nextPeople(request).map((person) => person.name).join(', ');

export function writeRequests({ outputs }: Extract<Plan, { kind: 'request' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, { name, request, stamps }) => {
    change(qpdf, path, NEXT, keepStartView);
    const { pages } = readPages(qpdf, NEXT);
    const layer = await drawStamps(stamps, pages.map((page) => seenSize(page.value)));
    qpdf.write(NEXT, layOver(qpdf, NEXT, layer.bytes, layer.pages, false));
    const bytes = withData(qpdf, NEXT, request, false);
    await confirm(name, bytes, false);
    report.note('request-ready', names(request));
    return checked(name, bytes, pages.length);
  });
}

export function writeAnswers({ outputs }: Extract<Plan, { kind: 'answer' }>, files: JobFile[], pictures: JobPicture[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, { name, request, person, marks }) => {
    change(qpdf, path, NEXT, (objects, refs) => {
      keepStartView(objects);
      removeStamps(objects, refs, placesOf(request, person).map(({ id }) => id));
    });
    const { pages } = readPages(qpdf, NEXT);
    // A person can leave all places empty when none of them is required.
    if (marks.length) {
      const layer = await drawMarks(marks, pages.map((page) => seenSize(page.value)), pictures);
      qpdf.write(NEXT, layOver(qpdf, NEXT, layer.bytes, layer.pages, false));
    }
    const next = afterSigning(request, person, localTime());
    const isDone = !nextPeople(next).length;
    const bytes = withData(qpdf, NEXT, next, isDone);
    await confirm(name, bytes, isDone);
    report.note(isDone ? 'request-done' : 'request-next', names(next));
    return checked(name, bytes, pages.length);
  });
}
