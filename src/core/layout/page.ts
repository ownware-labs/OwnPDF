/** What a PDF page really holds: letters at places, thin lines and pictures. There are no words, paragraphs or tables in it. */

/** "hidden": the letter is there for search and copy only, as over a scan. */
export interface Style { size: number; font: string; bold: boolean; italic: boolean; color: string; hidden: boolean }

/** All places are in points from the upper left corner of the page as it is seen. "base" is the line that the letter stands on. For turned text, "right" is "x" and the length along its line. */
/** "origin" is the place where the font starts the letter. It is there only when that is not "x". */
export interface Letter { text: string; x: number; right: number; base: number; angle: number; style: Style; origin?: number }

export interface Area { x: number; y: number; right: number; bottom: number }

/** A thin line, level or upright. */
export type Rule = Area;

export interface Link extends Area { url: string }
/** Other addresses lead to a place in the file, or to a file on the computer of the author. */
export const leadsOut = (url: string): boolean => /^(https?|mailto|tel):/i.test(url);

/** "spot" is the number of the picture in the list that the engine gives for this page. */
export interface PlacedPicture extends Area { spot: number }

export interface PageText { width: number; height: number; letters: Letter[]; rules: Rule[]; links: Link[]; pictures: PlacedPicture[] }

/** Text that leans less than this many degrees is read as level text. */
const UPRIGHT = 5;
export const leaning = (angle: number): number => (Math.min(angle, 360 - angle) <= UPRIGHT ? 0 : angle);

export const within = (area: Area, x: number, y: number): boolean => x >= area.x && x <= area.right && y >= area.y && y <= area.bottom;
export const around = (areas: Area[]): Area => ({
  x: areas.reduce((least, area) => Math.min(least, area.x), Infinity), y: areas.reduce((least, area) => Math.min(least, area.y), Infinity),
  right: areas.reduce((most, area) => Math.max(most, area.right), -Infinity), bottom: areas.reduce((most, area) => Math.max(most, area.bottom), -Infinity),
});

/** The middle value, or the smaller one of two in the middle. It ignores a few strange ones. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[(sorted.length - 1) >> 1] ?? 0;
}

/** Chinese, Japanese and Korean text has no spaces between words. */
export const isWide = (char: string): boolean => /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]|[\u{20000}-\u{3ffff}]/u.test(char);
