import { withExtension } from './fileNames.ts';
import { rangesToPages, parseRanges } from './ranges.ts';
import type { Mark, NewMark } from './marks.ts';
import { eachPdfName, type PlanInput } from './tool.ts';
import type { Doc, Plan } from './types.ts';

/** Shared by the tools that write the same kind of mark on many pages. */

/** Page numbers from a text field, in page order. An empty field means every page. */
export function pagesInRange(range: string, count: number): number[] {
  if (!range.trim()) return Array.from({ length: count }, (_, i) => i + 1);
  return [...new Set(rangesToPages(parseRanges(range, count)))].sort((a, b) => a - b);
}

const named = (marks: NewMark[]): Mark[] => marks.map((mark, i) => ({ ...mark, id: `m${i + 1}` }) as Mark);

export function stampEach<O extends object>(input: PlanInput<O>, under: boolean, marksFor: (doc: Doc) => NewMark[]): Plan {
  const names = eachPdfName(input);
  return {
    kind: 'stamp', archive: withExtension(input.suffix, 'zip'),
    outputs: input.docs.map((doc, i) => ({ fileId: doc.id, name: names[i]!, marks: named(marksFor(doc)), under })),
  };
}

/** The marks by page item, for the pictures on the mat. */
export function previewOf(docs: Doc[], marksFor: (doc: Doc) => NewMark[]): Map<string, Mark[]> {
  const out = new Map<string, Mark[]>();
  for (const doc of docs) {
    for (const mark of named(marksFor(doc))) {
      const key = `${doc.id}:${mark.page}`;
      out.set(key, [...(out.get(key) ?? []), mark]);
    }
  }
  return out;
}

/** The ids of the pictures that a plan needs. */
export function picturesIn(plan: Plan): Set<string> {
  if (plan.kind === 'certify') return new Set(plan.look?.signature?.kind === 'picture' ? [plan.look.signature.picture.asset] : []);
  return new Set(plan.kind === 'stamp' || plan.kind === 'answer' ? plan.outputs.flatMap((output) => output.marks.flatMap((mark) => (mark.kind === 'picture' ? [mark.asset] : []))) : []);
}
