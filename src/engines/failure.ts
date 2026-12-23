import { Problem } from '../core/errors.ts';

/** Turns any thrown value into a Problem that the screen can explain. */
export function asProblem(error: unknown): Problem {
  if (error instanceof Problem) return error;
  const text = error instanceof Error ? error.message : String(error);
  if (/out of memory|memory access|allocation failed|Cannot enlarge|Array buffer allocation|Invalid typed array length/i.test(text)) return new Problem('out-of-memory', text);
  return new Problem('job-failed', text);
}
