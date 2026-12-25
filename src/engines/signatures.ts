import { PdfObjects } from '../core/archive/objects.ts';
import { wholeArgs } from '../core/qpdfArgs.ts';
import { signFacts, type SignFacts } from '../core/sign/places.ts';
import { bytesOf } from './bytes.ts';
import { readJson } from './pageObjects.ts';
import { openQpdf, type Qpdf } from './qpdf.ts';

/** Reads what a file says about signatures. */

export function readForm(qpdf: Qpdf, path: string): { objects: PdfObjects; pages: string[] } {
  const json = readJson(qpdf, path, ['--json-key=qpdf', '--json-key=pages']);
  return { objects: new PdfObjects(json, new Map()), pages: json.pages.map((page) => page.object) };
}

/** For the screen. "guarded": the file must be written again before anything can be added, and a signature would not survive that. */
export async function readSignatures(blob: Blob, password: string, guarded: boolean): Promise<SignFacts> {
  const qpdf = await openQpdf();
  qpdf.write('/in.pdf', await bytesOf(blob));
  qpdf.run(wholeArgs({ path: '/in.pdf', password }, '/whole.pdf'));
  const { objects, pages } = readForm(qpdf, '/whole.pdf');
  const facts = signFacts(objects, pages);
  return facts.signed && guarded ? { ...facts, stop: 'signed-before' } : facts;
}
