/** Every problem a user can meet. The text for each code lives in src/i18n. */

export const PROBLEMS = [
  'unsupported', 'wrong-kind', 'empty-file', 'damaged', 'needs-repair', 'locked', 'wrong-password', 'restricted', 'too-large',
  'no-files', 'one-more-file', 'files-need-attention', 'files-opening',
  'pick-pages', 'cannot-remove-all', 'bad-range', 'range-outside', 'no-cuts', 'bad-number',
  'nothing-turned', 'nothing-changed', 'no-images', 'unprotected', 'rebuilt', 'page-over-limit', 'page-too-big', 'job-failed', 'check-failed', 'out-of-memory',
  'password-missing', 'password-mismatch', 'password-long', 'owner-missing', 'owner-same', 'limits-missing', 'not-protected',
  'write-text', 'pick-picture', 'no-letter', 'nothing-added', 'nothing-cropped', 'field-options',
  'office-locked', 'apple-file', 'copy-protected', 'empty-archive', 'archive-large', 'archive-locked', 'office-refused', 'office-blank', 'office-start',
  'reading-fields', 'no-fields', 'nothing-filled', 'answer-long', 'already-small', 'over-target',
  'no-text', 'some-no-text', 'no-tables', 'slides-pictures',
  'pick-language', 'has-text', 'nothing-read', 'hard-to-read',
  'no-fault', 'repaired', 'pages-lost', 'pages-weak',
  'comparing', 'no-changes',
  'pages-drawn', 'files-dropped', 'archive-failed',
  'nothing-marked', 'redact-drawn', 'redact-failed',
  'no-text-changed', 'text-stuck', 'font-replaced',
  'certificate-missing', 'certificate-broken', 'certificate-password', 'certificate-no-key', 'certificate-expired', 'certificate-not-for-signing', 'certificate-key', 'signature-place', 'signed-final', 'signed-before', 'needs-https',
  'step-missing', 'step-order', 'step-unknown', 'name-missing', 'workflow-broken', 'storage-blocked',
  'person-name', 'person-same', 'person-place', 'places-many', 'request-there', 'no-request', 'request-broken', 'choose-person', 'places-left', 'request-ready', 'request-next', 'request-done',
  'no-paper', 'camera-refused', 'camera-missing', 'camera-busy',
] as const;

export type ProblemCode = (typeof PROBLEMS)[number];

/** A step of a workflow: "2 of 3". */
export interface StepPlace { at: number; of: number }

export class Problem extends Error {
  readonly code: ProblemCode;
  readonly detail: string;
  /** The step in which it happened, in a workflow. */
  readonly step: StepPlace | null;
  constructor(code: ProblemCode, detail = '', step: StepPlace | null = null) {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.detail = detail;
    this.step = step;
  }
}

export const isProblemCode = (value: unknown): value is ProblemCode =>
  typeof value === 'string' && (PROBLEMS as readonly string[]).includes(value);
