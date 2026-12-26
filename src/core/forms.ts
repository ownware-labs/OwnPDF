import type { Box } from './geometry.ts';

/** Text and choice: the text. Check box: on or off. Radio: the number of the button, or -1. List: the chosen lines. */
export type Answer = string | boolean | number | string[];
export type FormKind = 'text' | 'check' | 'radio' | 'choice' | 'list';

/** One place on a page where the user can answer. Radio buttons with the same name are one question. */
export interface FormField extends Box {
  key: string;
  name: string;
  label: string;
  type: FormKind;
  page: number;
  answer: Answer;
  options: string[];
  /** Radio only: the number of this button. */
  index: number;
  multiline: boolean;
  secret: boolean;
  /** Choice: other text is allowed. List: several lines are allowed. */
  open: boolean;
  readOnly: boolean;
  required: boolean;
}

export type Answers = Record<string, Answer>;
const same = (a: Answer, b: Answer): boolean => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((line, i) => line === b[i]) : a === b);

export const answerOf = (field: FormField, answers: Answers): Answer => answers[field.name] ?? field.answer;

/** Only the answers that are different from the ones in the file. */
export function changedAnswers(fields: FormField[], answers: Answers): Answers {
  const before = new Map(fields.map((field) => [field.name, field.answer]));
  return Object.fromEntries(Object.entries(answers).filter(([name, answer]) => before.has(name) && !same(before.get(name)!, answer)));
}

/** The number of lines that a text needs, when words move to the next line at the given width. */
export function countLines(text: string, width: number, measure: (text: string) => number): number {
  return text.split('\n').reduce((sum, line) => {
    let lines = 1;
    let current = '';
    // Chinese text has no spaces, so it can break after each letter.
    for (const word of line.match(/[\u2e80-\uffef]|[^\s\u2e80-\uffef]+\s*|\s+/g) ?? []) {
      if (current && measure((current + word).trimEnd()) > width) {
        lines += 1;
        current = word;
      } else current += word;
    }
    return sum + lines;
  }, 0);
}

/** Letters of a form are never larger than this, even in a high field. */
const LARGEST = 12;
/** The letter size that suits a field with one line, or with several. */
export const letterSize = (height: number, multiline = false): number => (multiline ? LARGEST : Math.max(6, Math.min(LARGEST, height * 0.62)));
/** A text place that is this high has room for a second line. */
export const hasSecondLine = (height: number): boolean => height >= 32;

/** The largest letter size, up to 12, that lets the whole text fit in a field with several lines. */
export function fitSize(text: string, box: { width: number; height: number }, measure: (text: string, size: number) => number): number {
  for (let size = LARGEST; size > 4; size -= 0.5) {
    if (countLines(text, box.width - 6, (part) => measure(part, size)) * size * 1.25 <= box.height - 4) return size;
  }
  return 4;
}

/** "fields" is null while the file is still being read. "lock" makes the answers a fixed part of the page. */
export interface FillOptions { page: number; fields: FormField[] | null; answers: Answers; lock: boolean }
