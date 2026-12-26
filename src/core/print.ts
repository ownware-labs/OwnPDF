import type { Doc, JobPlan } from './types.ts';

/** The print window of a phone cannot ask for a password, so a file that needs one goes there as a copy without it. Null: the file can be printed as it is. */
export function printCopy(doc: Pick<Doc, 'id' | 'name' | 'guard'>): JobPlan | null {
  return doc.guard !== 'password' ? null : { kind: 'security', lock: null, archive: doc.name, outputs: [{ fileId: doc.id, name: doc.name }] };
}
