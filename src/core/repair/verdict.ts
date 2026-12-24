import type { Salvage } from './salvage.ts';

/** Decides which copy of a damaged file is the best one, and what the user must know about it. */

export interface Finding { code: 'no-fault' | 'repaired' | 'pages-lost' | 'pages-weak'; pages?: number[]; count?: number }
export interface Verdict {
  /** "whole": the engine can open the file itself. "parts": the new file is built from the parts that are left. */
  use: 'whole' | 'parts';
  findings: Finding[];
}

/**
 * "sound": the structure of the file has no fault. "opened" is the number of pages that the engine sees, or null when it
 * cannot open the file. "saved" tells what the parts of the file look like. Null means that nothing can be saved.
 */
export function judge(sound: boolean, opened: number | null, saved: Pick<Salvage, 'pages' | 'lost' | 'weak'> | null): Verdict | null {
  if (opened !== null && sound && !saved?.weak.length) return { use: 'whole', findings: [{ code: 'no-fault' }] };
  if (opened === null && !saved) return null;
  // The engine can count pages that are named in the file but are not there. It can also miss pages.
  const parts = saved !== null && !(sound && opened !== null) && (opened === null || saved.pages > opened || (saved.pages < opened && saved.lost > 0));
  const same = saved !== null && (parts || saved.pages === opened);
  const findings: Finding[] = [];
  if (same && !sound && saved.lost) findings.push({ code: 'pages-lost', count: saved.lost });
  if (same && saved.weak.length) findings.push({ code: 'pages-weak', pages: saved.weak });
  return { use: parts ? 'parts' : 'whole', findings: findings.length ? findings : [{ code: 'repaired' }] };
}
