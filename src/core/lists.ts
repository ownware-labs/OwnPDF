import { Problem, type ProblemCode } from './errors.ts';

/** One bad file must not stop a long list. */

const ONLY_THIS_FILE: Record<'office' | 'export' | 'read', (code: ProblemCode) => boolean> = {
  // Without its engine, no other file can work either.
  office: (code) => code !== 'office-start',
  export: (code) => code === 'no-text' || code === 'no-tables',
  read: (code) => code === 'has-text' || code === 'nothing-read',
};

/** True: the other files go on, and a note names this one. With one file, its problem is the answer. */
export const othersGoOn = (work: keyof typeof ONLY_THIS_FILE, error: unknown, files: number): error is Problem =>
  error instanceof Problem && files > 1 && ONLY_THIS_FILE[work](error.code);
