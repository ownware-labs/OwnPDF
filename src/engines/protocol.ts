import type { ProblemCode } from '../core/errors.ts';
import type { FormField } from '../core/forms.ts';
import type { FileFacts, FileKind, Plan } from '../core/types.ts';

/** Messages between the page and its two kinds of worker. */

export interface OpenRequest { type: 'open'; call: number; id: string; blob: Blob; password: string }
export interface ThumbRequest { type: 'thumb'; call: number; id: string; page: number; width: number }
export type ViewRequest = OpenRequest | ThumbRequest | { type: 'close' | 'fields'; call: number; id: string };
export type ViewValue = FileFacts | FormField[] | ImageBitmap | null;
export type ViewReply = { call: number; value: ViewValue } | { call: number; problem: ProblemCode; detail: string };

export interface JobFile { id: string; name: string; kind: FileKind; blob: Blob; password: string; guarded: boolean }
/** A picture that the user puts on a page. It is always a JPEG or a PNG. */
export interface JobPicture { id: string; blob: Blob }
/** "password" opens the new file. "before" is the size of the original, for a tool that makes files smaller. */
export interface OutputFile { name: string; blob: Blob; pages: number | null; password?: string; before?: number }
export interface JobNote { code: ProblemCode; detail: string }
export type JobRequest = { type: 'run'; plan: Plan; files: JobFile[]; pictures: JobPicture[] } | { type: 'zip'; files: OutputFile[] };
export type JobReply =
  | { type: 'progress'; done: number; total: number }
  | { type: 'done'; files: OutputFile[]; notes: JobNote[] }
  | { type: 'failed'; problem: ProblemCode; detail: string };

/** What a job reports while it runs. */
export interface JobReport {
  progress: (done: number, total: number) => void;
  note: (code: ProblemCode, detail: string) => void;
}
