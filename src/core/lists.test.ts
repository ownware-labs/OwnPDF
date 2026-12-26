import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { nextPictures } from './drawnPages.ts';
import { Problem, asProblem, isHint, type ProblemCode } from './errors.ts';
import { comesAlong, mustHaveSize, userFiles } from './intake.ts';
import { othersGoOn } from './lists.ts';
import { isPress, keyStep } from './pointing.ts';

const code = (value: ProblemCode) => expect.objectContaining({ code: value });
const zip = (...names: string[]) => zipSync(Object.fromEntries(names.map((name) => [name, strToU8('x')])));

describe('a problem', () => {
  it('has a text for every thrown value', () => {
    expect(asProblem(new Problem('locked', 'a.pdf'))).toEqual(code('locked'));
    expect(asProblem(new RangeError('Array buffer allocation failed'))).toEqual(code('out-of-memory'));
    expect(asProblem('odd')).toMatchObject({ code: 'job-failed', detail: 'odd' });
  });
  it('is only a hint while something is still missing', () => expect([isHint('pick-pages'), isHint('step-missing'), isHint('bad-range')]).toEqual([true, true, false]));
  it('of one file stops a list only when no other file can work', () => {
    const goesOn = (work: 'office' | 'export' | 'read', value: ProblemCode, files: number) => othersGoOn(work, new Problem(value), files);
    expect([goesOn('office', 'office-refused', 2), goesOn('export', 'no-text', 2), goesOn('read', 'has-text', 2)]).toEqual([true, true, true]);
    expect([goesOn('office', 'office-start', 2), goesOn('export', 'damaged', 2), goesOn('read', 'has-text', 1)]).toEqual([false, false, false]);
    expect(othersGoOn('office', new Error('odd'), 2)).toBe(false);
  });
});

describe('files that come in', () => {
  it('have a size that the browser can hold', () => {
    expect(() => mustHaveSize(0)).toThrow(code('empty-file'));
    expect(() => mustHaveSize(2_000_000_001)).toThrow(code('too-large'));
    expect(() => mustHaveSize(2_000_000_000)).not.toThrow();
  });
  it('leave a ZIP file in the order of their names, without hidden files', () => {
    expect(userFiles(zip('b/10.pdf', 'b/2.pdf', 'a.pdf', '__MACOSX/a.pdf', 'b/.DS_Store', 'Thumbs.db')).map((entry) => entry.name)).toEqual(['a.pdf', 'b/2.pdf', 'b/10.pdf']);
    expect(() => userFiles(zip('.hidden'))).toThrow(code('empty-archive'));
    expect(() => userFiles(zip(...Array.from({ length: 501 }, (_, i) => `${i}.pdf`)))).toThrow(code('archive-large'));
    expect([comesAlong('pdf'), comesAlong('damaged'), comesAlong('zip'), comesAlong(null)]).toEqual([true, true, false, false]);
  });
});

describe('pages that become pictures', () => {
  it('are drawn as long as that helps', () => {
    expect(nextPictures(new Set([1]), [3, 1], 1)).toEqual(new Set([1, 3]));
    expect(nextPictures(new Set([1, 3]), [3], 2)).toBeNull();
    expect(nextPictures(new Set([1]), [2], 4)).toBeNull();
  });
});

describe('keys and the pointer', () => {
  it('move one point, or ten with Shift', () => expect([keyStep('ArrowUp', false), keyStep('ArrowRight', true), keyStep('Enter', false)]).toEqual([[0, -1], [10, 0], null]));
  it('do not take a small move for a drag', () => expect([isPress([0, 0], [2, 2]), isPress([0, 0], [2, 2], 2), isPress([0, 0], [4, 0])]).toEqual([true, false, false]));
});
