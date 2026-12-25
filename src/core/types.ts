import type { Level } from './archive/level.ts';
import type { Comparison } from './compare/comparison.ts';
import type { Squeeze } from './compress.ts';
import type { BlockEdit } from './edit/blocks.ts';
import type { ExportTarget } from './export/target.ts';
import type { FileFormat, FileKind } from './fileKinds.ts';
import type { Answer } from './forms.ts';
import type { Box, PageFacts, Turn } from './geometry.ts';
import type { Area } from './layout/page.ts';
import type { Mark } from './marks.ts';
import type { OcrLanguage, OcrPages } from './ocr/words.ts';
import type { SignRequest } from './request/request.ts';
import type { ScanLook } from './scan/looks.ts';
import type { SealLook, SealPlace } from './sign/seal.ts';
import type { Step } from './workflow/workflow.ts';

export type { Box, PageFacts, Turn } from './geometry.ts';
export type { FileFormat, FileKind } from './fileKinds.ts';

/** "restricted": the owner allows reading but not every use. See core/access.ts. */
export type Guard = 'none' | 'password' | 'restricted';

export interface FileFacts {
  kind: FileKind;
  format: FileFormat;
  /** A document has one page of standard size here, because its real pages are not known yet. */
  pages: PageFacts[];
  guard: Guard;
  printable: boolean;
  /** The file is damaged. Its pages come from the parts that are left, and only a tool that mends files can use it. */
  rescued?: boolean;
  /** The file asks people for signatures. "broken": the pages no longer fit the request. */
  request?: SignRequest | 'broken';
}

/** A file that is open and ready for a tool. */
export interface Doc extends FileFacts {
  id: string;
  name: string;
  size: number;
}

/** One page on the mat. The same source page can be there more than once. */
export interface PageItem {
  id: string;
  fileId: string;
  /** Page number in the source file, starting at 1. */
  page: number;
  turn: Turn;
  picked: boolean;
  /** Split only: cut between this page and the next one. */
  cutAfter: boolean;
}

export type PageRef = { fileId: string; page: number; turn: Turn } | { blank: PageFacts };

export interface Bookmark {
  title: string;
  /** Page number in the new file, starting at 1. */
  page: number;
}

export interface OutputDoc {
  name: string;
  pages: PageRef[];
  bookmarks: Bookmark[];
  fitA4: boolean;
  /** Keep title, author, outline and form data of the one source file. */
  keepInfo: boolean;
}

export interface ImagePage {
  fileId: string;
  page: number;
  turn: Turn;
}

export type ImageSize = 'fit' | 'a4' | 'letter';
export type ImageOrientation = 'auto' | 'portrait' | 'landscape';
export type ImageMargin = 'none' | 'small' | 'big';

export interface ImageLayout {
  size: ImageSize;
  orientation: ImageOrientation;
  margin: ImageMargin;
}

export type ImageFormat = 'jpg' | 'png';

/** One source file that becomes one new file. */
export interface FileOutput { fileId: string; name: string }

/** Marks for the pages of one file. "under" puts them below the content of the page. */
export interface StampOutput extends FileOutput { marks: Mark[]; under: boolean }

/** The visible place of a request. The marks lie on a page of its size. */
export interface PlaceStamp extends Box { id: string; page: number; text: string; marks: Mark[] }

/** At least one of the two passwords is not empty. The owner password lifts the limits. */
export interface Lock { open: string; owner: string; print: boolean; copy: boolean; change: boolean }

/** What the user can choose when a document becomes a PDF. */
export interface OfficeSettings {
  /** Headings become bookmarks. */
  bookmarks: boolean;
  /** "print" uses the page breaks and the print areas of the file. "sheet" puts each sheet on one page, however large. */
  sheets: 'print' | 'sheet';
  /** Adds a page with the notes after the slides. */
  notes: boolean;
  hiddenSlides: boolean;
}

/** One new PDF from one or more documents, pictures or PDFs. */
export interface OfficeOutput { name: string; fileIds: string[] }

/** "lang": the language of the report. "every": it also shows the pages without a difference. */
export interface CompareOutput { name: string; old: string; new: string; comparison: Comparison; every: boolean; lang: 'en' | 'ms' | 'zh' }

/** Places to empty on one page, as it is seen. */
export interface PageAreas { page: number; areas: Area[] }

export type Plan =
  | { kind: 'assemble'; outputs: OutputDoc[]; archive: string }
  | { kind: 'split-by-size'; fileId: string; pageCount: number; maxBytes: number; baseName: string; archive: string }
  | { kind: 'images-to-pdf'; outputs: { name: string; pages: ImagePage[] }[]; layout: ImageLayout; archive: string }
  | { kind: 'render'; files: { fileId: string; pages: number[]; baseName: string }[]; format: ImageFormat; dpi: number; archive: string }
  | { kind: 'extract-images'; files: { fileId: string; baseName: string }[]; minSide: number; archive: string }
  | { kind: 'stamp'; outputs: StampOutput[]; archive: string }
  /** One entry for each page: the part to keep, as shares of the page from 0 to 1, or null for the whole page. */
  | { kind: 'crop'; outputs: (FileOutput & { boxes: (Box | null)[] })[]; archive: string }
  | { kind: 'fill'; outputs: (FileOutput & { answers: Record<string, Answer>; lock: boolean })[]; archive: string }
  | { kind: 'flatten'; outputs: FileOutput[]; mode: 'marks' | 'pictures'; dpi: number; archive: string }
  | { kind: 'compress'; outputs: FileOutput[]; goal: { squeeze: Squeeze } | { maxBytes: number }; archive: string }
  | { kind: 'security'; outputs: FileOutput[]; lock: Lock | null; archive: string }
  | { kind: 'office'; outputs: OfficeOutput[]; settings: OfficeSettings; archive: string }
  | { kind: 'export'; outputs: FileOutput[]; target: ExportTarget; archive: string }
  /** "turn": pages that stand on their side are turned upright. */
  | { kind: 'ocr'; outputs: FileOutput[]; languages: OcrLanguage[]; which: OcrPages; turn: boolean; archive: string }
  | { kind: 'archive'; outputs: FileOutput[]; level: Level; archive: string }
  /** "color" is the color of the boxes over the empty places. */
  | { kind: 'redact'; outputs: (FileOutput & { pages: PageAreas[] })[]; color: string; keepBookmarks: boolean; archive: string }
  /** "only": the new file has this page alone, to show it on the screen. */
  | { kind: 'edit-text'; outputs: (FileOutput & { edits: BlockEdit[]; only: number | null })[]; archive: string }
  /** "certificate" names a key that the job gets beside the plan. No look: nobody sees the signature on the page. */
  | { kind: 'certify'; outputs: (FileOutput & { place: SealPlace })[]; certificate: string; look: SealLook | null; reason: string; location: string; archive: string }
  | { kind: 'request'; outputs: (FileOutput & { request: SignRequest; stamps: PlaceStamp[] })[]; archive: string }
  /** "request" is the state before this person signs. */
  | { kind: 'answer'; outputs: (FileOutput & { request: SignRequest; person: string; marks: Mark[] })[]; archive: string }
  | { kind: 'repair'; outputs: FileOutput[]; archive: string }
  | { kind: 'compare'; outputs: [CompareOutput]; archive: string }
  /** "straighten": finds the paper in each photo and makes it a straight page. */
  | { kind: 'scan'; outputs: { name: string; pages: ImagePage[] }[]; layout: ImageLayout; look: ScanLook; straighten: boolean; archive: string }
  /** Several tools, one after another. "suffix" goes behind the names of the last files. */
  | { kind: 'chain'; steps: Step[]; suffix: string; lang: 'en' | 'ms' | 'zh'; archive: string };

/** What one job can do. A chain is a row of jobs. */
export type JobPlan = Exclude<Plan, { kind: 'chain' }>;
