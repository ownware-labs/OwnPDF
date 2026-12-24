import type { ProblemCode } from '../core/errors.ts';
import type { Turn } from '../core/geometry.ts';
import type { GreyMap } from '../core/ocr/greyMap.ts';
import type { OcrLanguage, ReadLine } from '../core/ocr/words.ts';

/** Messages between the job and its OCR engines. */

export interface ReadPicture { lines: ReadLine[]; turn: Turn; /** The page took too long, so it was left out. */ stopped?: boolean }
export type OcrRequest = { type: 'start'; languages: OcrLanguage[] } | { type: 'read'; image: GreyMap; scale: number; canTurn: boolean };
export type OcrReply = { type: 'ready' } | ({ type: 'read' } & ReadPicture) | { type: 'failed'; code: ProblemCode; detail: string };
