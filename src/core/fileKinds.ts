import type { PageFacts } from './geometry.ts';
import { isOle, oleLocked, oleStreams } from './oleList.ts';
import { decodeText, isPlainText } from './textFile.ts';
import { isZip, zipEntries, type ZipEntry } from './zipList.ts';

/** "text", "sheet", "slides" and "web" are documents that only the Office engine can read. */
export type FileKind = 'pdf' | 'image' | 'text' | 'sheet' | 'slides' | 'web';
export const FILE_KINDS: FileKind[] = ['pdf', 'image', 'text', 'sheet', 'slides', 'web'];
export type ImageFileFormat = 'jpg' | 'png' | 'gif' | 'bmp' | 'webp' | 'tiff';
export type OfficeFormat = 'docx' | 'doc' | 'odt' | 'rtf' | 'txt' | 'pages' | 'xlsx' | 'xls' | 'ods' | 'csv' | 'numbers' | 'pptx' | 'ppt' | 'odp' | 'key' | 'html' | 'epub';
export type FileFormat = 'pdf' | ImageFileFormat | OfficeFormat;

const KINDS: Record<FileFormat, FileKind> = {
  pdf: 'pdf', jpg: 'image', png: 'image', gif: 'image', bmp: 'image', webp: 'image', tiff: 'image',
  docx: 'text', doc: 'text', odt: 'text', rtf: 'text', txt: 'text', pages: 'text',
  xlsx: 'sheet', xls: 'sheet', ods: 'sheet', csv: 'sheet', numbers: 'sheet', pptx: 'slides', ppt: 'slides', odp: 'slides', key: 'slides', html: 'web', epub: 'web',
};
const ending = (name: string): string => /\.(\w+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
export const kindOf = (format: FileFormat): FileKind => KINDS[format];

/** Only a PDF or a picture has pages before the work starts. A document gets its pages from the engine. */
export const hasPages = (kind: FileKind): boolean => kind === 'pdf' || kind === 'image';

/** The size that a document gets on the screen before its real pages are known: a slide or A4. */
export const documentPage = (kind: FileKind): PageFacts => (kind === 'slides' ? { width: 720, height: 405 } : { width: 595.28, height: 841.89 });

/** The kind of a file that OwnPDF made itself. Its name is right. */
export const kindOfOwn = (name: string): FileKind => {
  const end = ending(name);
  return end in KINDS ? KINDS[end as FileFormat] : end === 'md' ? 'text' : 'pdf';
};

/** The endings that the file window of the system offers for each kind. */
export const ENDINGS: Record<FileKind, string> = {
  pdf: '.pdf,application/pdf', image: '.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff',
  text: '.docx,.doc,.docm,.dotx,.dot,.odt,.ott,.fodt,.rtf,.txt,.md,.log,.pages', sheet: '.xlsx,.xls,.xlsm,.xlsb,.xltx,.ods,.ots,.fods,.csv,.tsv,.numbers',
  slides: '.pptx,.ppt,.pptm,.ppsx,.pps,.potx,.odp,.otp,.fodp,.key', web: '.html,.htm,.xhtml,.epub',
};

/** The pictures that a page can take. No browser but Safari can read a TIFF by itself. */
export const PAGE_PICTURES = '.jpg,.jpeg,.png,.webp,.gif,.bmp';

const starts = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((value, i) => bytes[at + i] === value);
const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

/** Reads the format of a PDF or a picture from the first bytes. The file name is never trusted. */
export function sniffFormat(head: Uint8Array): 'pdf' | ImageFileFormat | null {
  if (starts(head, [0xff, 0xd8, 0xff])) return 'jpg';
  if (starts(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (starts(head, ascii('GIF87a')) || starts(head, ascii('GIF89a'))) return 'gif';
  if (starts(head, ascii('RIFF')) && starts(head, ascii('WEBP'), 8)) return 'webp';
  if (starts(head, [0x49, 0x49, 0x2a, 0x00]) || starts(head, [0x4d, 0x4d, 0x00, 0x2a])) return 'tiff';
  // The PDF header may sit anywhere in the first 1024 bytes.
  const mark = ascii('%PDF-');
  for (let i = 0; i <= Math.min(head.length, 1024) - mark.length; i += 1) if (starts(head, mark, i)) return 'pdf';
  if (starts(head, ascii('BM')) && head.length >= 18 && starts(head, [0, 0, 0, 0], 6)) return 'bmp';
  return null;
}

/** What a file is. "zip": files in a folder. "locked": Office put a password on it. "damaged": the type is clear, but the file is cut. */
export type FoundFormat = FileFormat | 'zip' | 'locked' | 'damaged' | null;

const OPEN_DOCUMENT: [RegExp, FileFormat][] = [[/opendocument\.text/, 'odt'], [/opendocument\.spreadsheet/, 'ods'], [/opendocument\.presentation/, 'odp']];
const openDocument = (type: string): FileFormat | null => OPEN_DOCUMENT.find(([pattern]) => pattern.test(type))?.[1] ?? null;

/** Apple keeps the content in its own format. Only the PDF that some older files carry can be read. */
export const applePdf = (entries: ZipEntry[]): ZipEntry | null => entries.find((entry) => /^(QuickLook\/)?Preview\.pdf$/i.test(entry.name)) ?? null;

function zipFormat(bytes: Uint8Array, name: string): FoundFormat {
  const entries = zipEntries(bytes);
  if (!entries) return 'damaged';
  const has = (pattern: RegExp) => entries.some((entry) => pattern.test(entry.name));
  if (has(/^\[Content_Types\]\.xml$/i)) {
    if (has(/^word\//)) return 'docx';
    if (has(/^xl\//)) return 'xlsx';
    if (has(/^ppt\//)) return 'pptx';
  }
  // OpenDocument and EPUB put their type first and do not pack it, so it can be read here.
  if (entries.some((entry) => entry.name === 'mimetype')) {
    const type = new TextDecoder().decode(bytes.subarray(30, 160));
    if (type.includes('application/epub+zip')) return 'epub';
    return openDocument(type);
  }
  if (has(/^Index\/.*\.iwa$|^Index\.zip$|^index\.(xml|apxl)(\.gz)?$/)) return ending(name) === 'numbers' ? 'numbers' : ending(name) === 'key' ? 'key' : 'pages';
  return 'zip';
}

function oleFormat(bytes: Uint8Array): FoundFormat {
  const streams = oleStreams(bytes);
  if (oleLocked(bytes, streams)) return 'locked';
  const has = (...names: string[]) => streams.some((stream) => names.includes(stream.name));
  return has('WordDocument') ? 'doc' : has('Workbook', 'Book') ? 'xls' : has('PowerPoint Document') ? 'ppt' : null;
}

const TEXT_ENDINGS: Record<string, FileFormat> = { txt: 'txt', text: 'txt', md: 'txt', log: 'txt', csv: 'csv', tsv: 'csv', tab: 'csv', html: 'html', htm: 'html', xhtml: 'html' };

/** Reads the format of any file. The name decides only between kinds of plain text, which have no other sign. */
export function fileFormat(bytes: Uint8Array, name: string): FoundFormat {
  const simple = sniffFormat(bytes.subarray(0, 1100));
  if (simple) return simple;
  if (isZip(bytes)) return zipFormat(bytes, name);
  if (isOle(bytes)) return oleFormat(bytes);
  if (starts(bytes, ascii('{\\rtf'))) return 'rtf';
  if (!isPlainText(bytes)) return null;
  const head = decodeText(bytes.subarray(0, 4096)).trimStart();
  if (/^<\?xml/.test(head) && /<office:document[\s>]/.test(head)) return openDocument(/office:mimetype="([^"]+)"/.exec(decodeText(bytes))?.[1] ?? '');
  return TEXT_ENDINGS[ending(name)] ?? (/^(<\?xml[^>]*>\s*)?(<!doctype html|<html[\s>])/i.test(head) ? 'html' : null);
}
