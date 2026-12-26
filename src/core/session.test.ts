import { describe, expect, it } from 'vitest';
import { cutGroups, fileOrder } from './arrange.ts';
import { OPEN_RULES, emptySession, pickedPages, pickFieldProblem, pickFieldText, reduce, sessionDocs, type Action, type Session, type ToolRules } from './session.ts';

const facts = (pages: number) => ({ kind: 'pdf' as const, format: 'pdf' as const, guard: 'none' as const, printable: true, pages: Array.from({ length: pages }, () => ({ width: 595, height: 842 })) });
const run = (session: Session, ...actions: Action[]) => actions.reduce(reduce, session);
const add = (ids: string[]): Action => ({ type: 'add', files: ids.map((id) => ({ id, name: `${id}.pdf`, size: 10 })) });
const use = (rules: Partial<ToolRules>, view: 'files' | 'pages' = 'files'): Action => ({ type: 'use-tool', tool: 'merge', options: {}, view, rules: { ...OPEN_RULES, ...rules } });
const open = (...files: [string, number][]) => run(emptySession, add(files.map(([id]) => id)), ...files.map(([id, n]): Action => ({ type: 'opened', id, facts: facts(n) })));
const ids = (session: Session) => session.items.map((item) => item.id).join(' ');

describe('open files', () => {
  it('keeps the drop order when a later file opens first', () => {
    const session = run(emptySession, add(['a', 'b', 'c']), { type: 'opened', id: 'c', facts: facts(1) }, { type: 'opened', id: 'a', facts: facts(2) }, { type: 'opened', id: 'b', facts: facts(1) });
    expect(ids(session)).toBe('a:1 a:2 b:1 c:1');
    expect(sessionDocs(session).map((doc) => doc.id)).toEqual(['a', 'b', 'c']);
  });
  it('ignores a file that was removed while it opened', () => {
    expect(run(emptySession, add(['a']), { type: 'remove-file', id: 'a' }, { type: 'opened', id: 'a', facts: facts(1) }).items).toHaveLength(0);
  });
  it('replaces the file in a tool for one file and says so', () => {
    const session = run(open(['a', 1]), use({ maxFiles: 1 }), add(['b', 'c']));
    expect(session.files.map((file) => file.id)).toEqual(['b']);
    expect(session.notice).toBe('too-many-files');
  });
  it('keeps page numbers that were typed while the file opened', () => {
    const session = run(emptySession, use({ maxFiles: 1 }), add(['a']), { type: 'pick-text', text: '2-3' }, { type: 'opened', id: 'a', facts: facts(4) });
    expect(pickedPages(session.items)).toEqual([2, 3]);
    expect(pickFieldText(session)).toBe('2-3');
  });
  it('keeps the first file when the next tool takes only one', () => {
    const session = run(open(['a', 1], ['b', 2]), { type: 'shift-file', id: 'b', by: -1 }, use({ maxFiles: 1, writesFile: true }));
    expect(ids(session)).toBe('b:1 b:2');
    expect(session.files).toHaveLength(1);
  });
  it('puts the files of a ZIP file in its place', () => {
    const files = [{ id: 'x', name: 'x.pdf', size: 1 }, { id: 'y', name: 'y.pdf', size: 1 }];
    const session = run(emptySession, add(['a', 'zip', 'b']), { type: 'unpacked', id: 'zip', files, skipped: 0 }, { type: 'opened', id: 'b', facts: facts(1) }, { type: 'opened', id: 'y', facts: facts(1) }, { type: 'opened', id: 'x', facts: facts(1) }, { type: 'opened', id: 'a', facts: facts(1) });
    expect(ids(session)).toBe('a:1 x:1 y:1 b:1');
    expect(session.notice).toBeNull();
    expect(run(emptySession, add(['zip']), { type: 'unpacked', id: 'zip', files, skipped: 2 }).notice).toBe('archive-skipped');
  });
});

describe('work that belongs to one file', () => {
  const fresh = { marks: 0 };
  const session = run(open(['a', 1]), use({ maxFiles: 1, fresh }), { type: 'options', patch: { marks: 3 } });
  it('starts again with a new file, and when the files are closed', () => {
    expect(session.options).toEqual({ marks: 3 });
    expect(run(session, add(['b'])).options).toEqual(fresh);
    expect(run(session, { type: 'clear' }).options).toEqual(fresh);
    const keeping = run(open(['a', 1]), use({ maxFiles: 1, fresh: { marks: 0, pen: 'thin' }, kept: ['pen'] }), { type: 'options', patch: { marks: 3, pen: 'thick' } });
    expect(run(keeping, add(['b'])).options).toEqual({ marks: 0, pen: 'thick' });
    expect(run(keeping, { type: 'clear' }).options).toEqual({ marks: 0, pen: 'thick' });
  });
  it('stays when a tool keeps its options for all files', () => {
    const kept = run(open(['a', 1]), use({ maxFiles: 1 }), { type: 'options', patch: { marks: 3 } }, add(['b']));
    expect(kept.options).toEqual({ marks: 3 });
  });
});

describe('files that a tool cannot use', () => {
  it('keeps an image out of a PDF tool and gives it back later', () => {
    const session = run(emptySession, add(['a']), { type: 'opened', id: 'a', facts: { ...facts(1), kind: 'image' } }, use({ accepts: ['pdf'] }));
    expect(session.files[0]!.problem).toBe('wrong-kind');
    expect(run(session, use({})).items).toHaveLength(1);
  });
});

describe('restricted files', () => {
  const session = run(emptySession, add(['a', 'b']), { type: 'opened', id: 'a', facts: { ...facts(2), guard: 'restricted' } }, { type: 'opened', id: 'b', facts: facts(1) });
  it('opens for reading but not for a tool that writes', () => {
    expect(ids(session)).toBe('a:1 a:2 b:1');
    const blocked = run(session, use({ writesFile: true }));
    expect(blocked.files[0]).toMatchObject({ status: 'problem', problem: 'restricted' });
    expect(ids(blocked)).toBe('b:1');
    expect(ids(run(blocked, use({})))).toBe('a:1 a:2 b:1');
  });
  it('accepts the file after the owner password', () => {
    const unlocked = run(session, use({ writesFile: true }), { type: 'opening', id: 'a' }, { type: 'opened', id: 'a', facts: { ...facts(2), guard: 'password' } });
    expect(ids(unlocked)).toBe('a:1 a:2 b:1');
  });
});

describe('arrange', () => {
  it('moves and sorts files by number', () => {
    const session = open(['file10', 1], ['file2', 1]);
    expect(fileOrder(run(session, { type: 'sort' }).items)).toEqual(['file2', 'file10']);
    expect(fileOrder(run(session, { type: 'shift-file', id: 'file10', by: 1 }).items)).toEqual(['file2', 'file10']);
    expect(fileOrder(run(session, { type: 'shift-file', id: 'file10', by: -1 }).items)).toEqual(['file10', 'file2']);
  });
  it('moves picked pages as a group and stops at the edge', () => {
    const session = run(open(['a', 4]), { type: 'pick-text', text: '2-3' }, { type: 'shift-picked', by: -1 });
    expect(ids(session)).toBe('a:2 a:3 a:1 a:4');
    expect(ids(run(session, { type: 'shift-picked', by: -1 }))).toBe('a:2 a:3 a:1 a:4');
  });
  it('drags all picked pages together', () => {
    const session = run(open(['a', 5]), { type: 'pick-text', text: '1,3' }, { type: 'drop-page', id: 'a:3', before: 'a:5' });
    expect(ids(session)).toBe('a:2 a:4 a:1 a:3 a:5');
  });
  it('copies pages with new ids and picks the copies', () => {
    const session = run(open(['a', 2]), { type: 'pick', id: 'a:1', extend: false }, { type: 'copy-picked' }, { type: 'copy-picked' });
    expect(new Set(session.items.map((item) => item.id)).size).toBe(4);
    expect(session.items.map((item) => item.page)).toEqual([1, 1, 1, 2]);
  });
  it('removes a file when its last page goes, and can bring the pages back', () => {
    const session = run(open(['a', 1], ['b', 1]), { type: 'pick', id: 'a:1', extend: false }, { type: 'remove-picked' });
    expect(session.files.map((file) => file.id)).toEqual(['b']);
    const again = run(open(['a', 3]), { type: 'pick-text', text: '1' }, { type: 'remove-picked' }, { type: 'reset-pages' });
    expect(ids(again)).toBe('a:1 a:2 a:3');
  });
  it('turns pages in quarter steps', () => {
    const session = run(open(['a', 1]), { type: 'turn-all', by: -90 }, { type: 'turn-all', by: 180 });
    expect(session.items[0]!.turn).toBe(90);
  });
  it('cuts between pages and ignores a cut after the last page', () => {
    const session = run(open(['a', 4]), { type: 'cut', id: 'a:2' }, { type: 'cut', id: 'a:4' });
    expect(cutGroups(session.items).map((group) => group.length)).toEqual([2, 2]);
  });
});

describe('pick pages', () => {
  it('keeps the field and the pages in step', () => {
    let session = run(open(['a', 9]), { type: 'pick-text', text: '2-4,' });
    expect(pickedPages(session.items)).toEqual([2, 3, 4]);
    expect(pickFieldText(session)).toBe('2-4,');
    session = run(session, { type: 'pick', id: 'a:3', extend: false });
    expect(pickFieldText(session)).toBe('2, 4');
  });
  it('picks a run of pages with the Shift key', () => {
    const session = run(open(['a', 9]), { type: 'pick', id: 'a:6', extend: false }, { type: 'pick', id: 'a:3', extend: true });
    expect(pickedPages(session.items)).toEqual([3, 4, 5, 6]);
  });
  it('keeps the last good pages while the text is wrong', () => {
    const session = run(open(['a', 9]), { type: 'pick-text', text: '2' }, { type: 'pick-text', text: '2-40' });
    expect(pickedPages(session.items)).toEqual([2]);
    expect(pickFieldProblem(session)?.code).toBe('range-outside');
  });
});

describe('job', () => {
  it('removes an old error after a change, but not when the view changes', () => {
    const failed = run(open(['a', 2]), { type: 'job', done: 0, total: 1 }, { type: 'job-failed', code: 'job-failed', detail: '' });
    expect(run(failed, { type: 'view', view: 'pages' }).failure).not.toBeNull();
    expect(run(failed, { type: 'turn-all', by: 90 }).failure).toBeNull();
  });
});
