import type { ProblemCode } from '../core/errors.ts';
import type { Comparison } from '../core/compare/comparison.ts';
import type { TextBlock } from '../core/edit/blocks.ts';
import type { FormField } from '../core/forms.ts';
import type { Area, Letter } from '../core/layout/page.ts';
import type { Note } from '../core/session.ts';
import type { Certificate } from '../core/sign/certificate.ts';
import type { SignFacts } from '../core/sign/places.ts';
import type { FileFacts, FileFormat, FileKind, JobPlan } from '../core/types.ts';

/** Messages between the page and its two kinds of worker. */

export interface OpenRequest { type: 'open'; call: number; id: string; name: string; blob: Blob; password: string }
export interface ThumbRequest { type: 'thumb'; call: number; id: string; page: number; width: number }
/** Compares the words of two open files, or the pictures of two of their pages. */
export interface CompareRequest { type: 'compare'; call: number; id: string; other: string }
export interface LookRequest { type: 'look'; call: number; id: string; page: number; other: string; otherPage: number }
/** Asks for the letters of a page, with the answers and comments on it, or for its own texts as blocks that can be changed. */
export interface LettersRequest { type: 'letters' | 'blocks'; call: number; id: string; page: number }
/** Opens a certificate file, or makes a new one for a name. */
export type KeyRequest = { type: 'open-key'; call: number; blob: Blob; password: string } | { type: 'make-key'; call: number; name: string; password: string };
/** "guarded": the file has a password or limits, so it must be written again before anything can be added. */
export interface SignaturesRequest { type: 'signatures'; call: number; blob: Blob; password: string; guarded: boolean }
export type ViewRequest = KeyRequest | SignaturesRequest | OpenRequest | ThumbRequest | LettersRequest | CompareRequest | LookRequest | { type: 'close' | 'fields'; call: number; id: string };
/** The files from a ZIP file. "skipped" counts those that nothing here can read. */
export interface Unpacked { files: { name: string; blob: Blob }[]; skipped: number }
export type DifferentAreas = { old: Area[]; new: Area[] };
export interface OpenKey { certificate: Omit<Certificate, 'id'>; chain: JobKey['chain']; key: CryptoKey }
export type ViewValue = SignFacts | OpenKey | Blob | FileFacts | Unpacked | FormField[] | Letter[] | TextBlock[] | Comparison | DifferentAreas | ImageBitmap | null;
export type ViewReply = { call: number; value: ViewValue } | { call: number; problem: ProblemCode; detail: string };

export interface JobFile { id: string; name: string; kind: FileKind; format: FileFormat; blob: Blob; password: string; guarded: boolean }
/** A picture that the user puts on a page. It is always a JPEG or a PNG. */
export interface JobPicture { id: string; blob: Blob }
/** A certificate that the user opened. "chain" starts with the certificate itself. Nobody can read the key out of the browser again. */
export interface JobKey { id: string; chain: Uint8Array<ArrayBuffer>[]; key: CryptoKey }
/** "password" opens the new file. "before" is the size of the original, for a tool that makes files smaller. */
export interface OutputFile { name: string; blob: Blob; pages: number | null; password?: string; before?: number }
/** "home" is the address of the app. The Office pack is below it. */
export type JobRequest = { type: 'run'; plan: JobPlan; files: JobFile[]; pictures: JobPicture[]; keys: JobKey[]; home: string } | { type: 'zip'; files: OutputFile[] };
export type JobReply =
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; files: OutputFile[]; notes: Note[] }
  | { type: 'failed'; problem: ProblemCode; detail: string };

/** What a job reports while it runs. */
export interface JobReport {
  progress: (done: number, total: number) => void;
  note: (code: ProblemCode, detail: string, about?: Pick<Note, 'pages' | 'count'>) => void;
}
