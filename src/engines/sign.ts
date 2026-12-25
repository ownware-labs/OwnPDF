import { pdfDate } from '../core/archive/xmp.ts';
import { PdfObjects, isReference, type Dict, type Value } from '../core/archive/objects.ts';
import { Problem } from '../core/errors.ts';
import { wholeArgs, type SourceFile } from '../core/qpdfArgs.ts';
import { readCertificate } from '../core/sign/certificate.ts';
import { roomFor, signatureOf, signedFacts } from '../core/sign/cms.ts';
import { join } from '../core/sign/der.ts';
import { addSignature, signFacts } from '../core/sign/places.ts';
import { readableTime, sealMarks, sealSize } from '../core/sign/seal.ts';
import { closeUpdate, endingOf, openSignature, updateOf, type Ending, type NewObject } from '../core/sign/update.ts';
import type { PageFacts, Plan } from '../core/types.ts';
import { localTime } from './clock.ts';
import { drawMarks } from './draw.ts';
import { publicKeyOf, signing, subtle } from './keys.ts';
import { readJson } from './pageObjects.ts';
import type { JobFile, JobKey, JobPicture, JobReport, OutputFile } from './protocol.ts';
import type { Qpdf } from './qpdf.ts';
import { readForm } from './signatures.ts';
import { checked, eachFile } from './sources.ts';

/** Signs a file with a certificate. The signature comes after the end of the old file, whose bytes stay as they are. */

const [WHOLE, SIGNED, SEAL] = ['/whole.pdf', '/signed.pdf', '/seal.pdf'];

function hasSignature(qpdf: Qpdf, path: string): boolean {
  const { objects, pages } = readForm(qpdf, path);
  return signFacts(objects, pages).signed > 0;
}

/** The file to sign. When nothing can be added to it, it is written again first, and then a signature that it has would break. */
function baseOf(qpdf: Qpdf, source: SourceFile, file: JobFile): { path: string; bytes: Uint8Array<ArrayBuffer>; ending: Ending; same: boolean } {
  const bytes = qpdf.read(source.path);
  const ending = file.guarded ? null : endingOf(bytes);
  // A file that had to be rebuilt has another size.
  const same = bytes.length === file.blob.size;
  if (ending && (qpdf.check(source.path, '') === 'good' || (same && hasSignature(qpdf, source.path)))) return { path: source.path, bytes, ending, same };
  qpdf.run(wholeArgs(source, WHOLE));
  const whole = qpdf.read(WHOLE);
  const end = endingOf(whole);
  if (!end) throw new Problem('check-failed', file.name);
  return { path: WHOLE, bytes: whole, ending: end, same: false };
}

/** Copies the drawing of a small PDF with one page into the file, with its fonts and pictures. */
function takeDrawing(qpdf: Qpdf, layer: Uint8Array, objects: PdfObjects, { width, height }: PageFacts): string {
  qpdf.write('/layer.pdf', layer);
  qpdf.run(['/layer.pdf', '--coalesce-contents', '--object-streams=disable', SEAL]);
  const json = readJson(qpdf, SEAL, ['--json-key=qpdf', '--json-key=pages', '--decode-level=none', '--json-stream-data=file', '--json-stream-prefix=/part']);
  const from = new PdfObjects(json, new Map());
  const taken = new Map<string, string>();
  const copy = (value: Value | undefined): Value => {
    if (isReference(value)) return copyObject(value);
    if (Array.isArray(value)) return value.map(copy);
    return typeof value === 'object' && value !== null ? copyDict(value) : (value ?? null);
  };
  const copyDict = (dict: Dict): Dict => Object.fromEntries(Object.entries(dict).map(([key, value]) => [key, copy(value)]));
  const dataOf = (ref: string): Uint8Array | null => {
    const file = from.all.get(ref)?.stream?.datafile;
    return file ? qpdf.read(file) : null;
  };
  const copyObject = (ref: string): Value => {
    const known = taken.get(ref);
    if (known) return known;
    const dict = from.dict(ref);
    // A list or a number does not need an object of its own.
    if (!dict) return copy(from.get(ref));
    const own = objects.add({});
    taken.set(ref, own);
    objects.fill(own, copyDict(dict), dataOf(ref));
    return own;
  };
  const page = from.dict(json.pages[0]!.object)!;
  const content = page['/Contents'];
  const settings = isReference(content) ? copyDict(from.dict(content) ?? {}) : {};
  return objects.add({ ...settings, '/Type': '/XObject', '/Subtype': '/Form', '/BBox': [0, 0, width, height], '/Resources': copy(page['/Resources'] ?? {}) }, (isReference(content) && dataOf(content)) || new Uint8Array());
}

function newObjects(objects: PdfObjects): { list: NewObject[]; last: number } {
  const { last, objects: changes, data } = objects.changes((ref) => ref);
  const bytes = new Map(data);
  return { last, list: Object.entries(changes as Record<string, { value?: Value; stream?: { dict: Dict } }>).map(([ref, { value, stream }]) => ({ ref, dict: stream ? stream.dict : (value ?? null), data: bytes.get(ref) ?? null })) };
}

const digest = async (bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> => new Uint8Array(await subtle().digest('SHA-256', bytes));

export function signFiles(plan: Extract<Plan, { kind: 'certify' }>, files: JobFile[], keys: JobKey[], pictures: JobPicture[], report: JobReport): Promise<OutputFile[]> {
  const own = keys.find(({ id }) => id === plan.certificate);
  if (!own) throw new Problem('certificate-missing');
  const { chain, key } = own;
  const holder = readCertificate(chain[0]!);
  const kind = holder.key!;
  return eachFile(plan.outputs, files, report, async (qpdf, source, { name, place }, file) => {
    const { path, bytes, ending, same } = baseOf(qpdf, source, file);
    const { objects, pages } = readForm(qpdf, path);
    const before = signFacts(objects, pages);
    if (before.stop) throw new Problem(before.stop);
    if (before.signed && !same) throw new Problem('signed-before');
    const now = localTime();
    const size = sealSize(place);
    const look = plan.look && size ? takeDrawing(qpdf, (await drawMarks(sealMarks(plan.look, size, readableTime(now)), [size], pictures)).bytes, objects, size) : null;
    const signature = addSignature(objects, pages, place, {
      '/Type': '/Sig', '/Filter': '/Adobe.PPKLite', '/SubFilter': '/ETSI.CAdES.detached', '/Name': `u:${holder.name}`, '/M': pdfDate(now),
      ...(plan.reason && { '/Reason': `u:${plan.reason}` }), ...(plan.location && { '/Location': `u:${plan.location}` }), ...openSignature(roomFor(chain, kind)),
    }, look);
    const { list, last } = newObjects(objects);
    const { trailer } = objects;
    const fresh = `b:${Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
    const update = updateOf(bytes.length, ending, list, {
      size: Math.max(last + 1, objects.number(trailer['/Size']) ?? 0), root: trailer['/Root'] ?? null, info: trailer['/Info'] ?? null, id: [objects.list(trailer['/ID'])[0] ?? fresh, fresh],
    }, signature);
    const facts = signedFacts(await digest(join(bytes, update.tail.subarray(0, update.from), update.tail.subarray(update.to))), await digest(chain[0]!));
    const written = new Uint8Array(await subtle().sign(signing(kind), key, facts));
    if (!(await subtle().verify(signing(kind), await publicKeyOf(holder, kind), written, facts))) throw new Problem('check-failed', name);
    const signed = join(bytes, closeUpdate(update, signatureOf(chain, kind, facts, written)));
    // Two other engines must be able to read what was added.
    qpdf.write(SIGNED, signed);
    const after = readForm(qpdf, SIGNED);
    if (signFacts(after.objects, after.pages).signed !== before.signed + 1) throw new Problem('check-failed', name);
    return checked(name, signed, pages.length);
  });
}
