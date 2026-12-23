/** Shared shapes. Every size is in PDF points (1/72 inch) as the page is seen, after its own rotation. */

export type Turn = 0 | 90 | 180 | 270;
export type FileKind = 'pdf' | 'image';

export interface PageFacts {
  width: number;
  height: number;
}

/** "restricted": the owner allows reading but not every use. See core/access.ts. */
export type Guard = 'none' | 'password' | 'restricted';

export interface FileFacts {
  kind: FileKind;
  pages: PageFacts[];
  guard: Guard;
  printable: boolean;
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

export type Plan =
  | { kind: 'assemble'; outputs: OutputDoc[]; archive: string }
  | { kind: 'split-by-size'; fileId: string; pageCount: number; maxBytes: number; baseName: string; archive: string }
  | { kind: 'images-to-pdf'; outputs: { name: string; pages: ImagePage[] }[]; layout: ImageLayout; archive: string }
  | { kind: 'render'; files: { fileId: string; pages: number[]; baseName: string }[]; format: ImageFormat; dpi: number; archive: string }
  | { kind: 'extract-images'; files: { fileId: string; baseName: string }[]; minSide: number; archive: string };
