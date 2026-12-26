import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Problem } from '../errors.ts';
import type { Doc } from '../types.ts';
import type { AnyTool, FindTool } from './steps.ts';
import { assumeSecrets, canFollow, chainNotes, checkSteps, hideSecrets, newStep, stepJobs, stepProblem, suffixAt } from './steps.ts';
import { chainLogic, type RunOptions } from './chain.ts';
import { changeDraft, draftChecks, draftOf, draftProblem, emptyDraft, finishDraft, fitsNext, type DraftAction } from './draft.ts';
import { readStored, readWorkflow, workflowFileName, writeWorkflow } from './file.ts';
import { byName, type Step, type Workflow } from './workflow.ts';

const tools = new Map<string, AnyTool>();
for (const entry of readdirSync('src/tools', { withFileTypes: true }).filter((item) => item.isDirectory())) {
  const parts = Object.values(await import(`../../tools/${entry.name}/tool.ts`)) as Partial<AnyTool>[];
  tools.set(entry.name, parts.find((part) => part?.manifest) as AnyTool);
}
const find: FindTool = (id) => tools.get(id) ?? null;
const tool = (id: string) => find(id)!;
const step = (id: string, options: object = {}, extra: Partial<Step> = {}): Step => { const made = newStep(tool(id)); return { ...made, ...extra, options: { ...made.options, ...options } }; };
const doc = (id: string, pages: number, extra: Partial<Doc> = {}): Doc => ({ id, name: `${id}.pdf`, size: 1, kind: 'pdf', format: 'pdf', guard: 'none', printable: true, pages: Array.from({ length: pages }, () => ({ width: 595, height: 842 })), ...extra });
const code = (value: string) => expect.objectContaining({ code: value });
const follows = (next: string, before: string | null) => canFollow(tool(next).manifest, before ? tool(before).manifest : null);
const problems = (...steps: Step[]) => checkSteps(steps, find, 'en');
const jobs = (id: string, docs: Doc[], options: object = {}, extra: Partial<Step> = {}) => stepJobs(tool(id), step(id, options, extra), docs, '', 'en');
const names = (list: ReturnType<typeof jobs>) => list.flatMap(({ plan }) => (plan && 'outputs' in plan ? plan.outputs.map((out) => out.name) : []));

describe('which tool can follow which', () => {
  it('takes only what the step before makes', () => {
    expect(follows('compress', 'merge')).toBe(true);
    expect(follows('images-to-pdf', 'pdf-to-images')).toBe(true);
    expect(follows('compress', 'pdf-to-images')).toBe(false);
    expect(follows('compress', 'pdf-to-word')).toBe(false);
  });
  it('keeps the tools for documents at the start, and protection and PDF/A at the end', () => {
    expect([follows('word-to-pdf', null), follows('word-to-pdf', 'merge'), follows('compress', 'word-to-pdf')]).toEqual([true, false, true]);
    expect([follows('protect', 'compress'), follows('compress', 'protect'), follows('compress', 'pdf-to-pdfa')]).toEqual([true, false, false]);
  });
  it('leaves out every tool that needs a person for each file', () => {
    const never = [...tools.values()].filter(({ manifest }) => !manifest.step).map(({ manifest }) => manifest.id);
    expect(never.sort()).toEqual(['compare', 'create-forms', 'crop', 'edit', 'edit-text', 'fill-forms', 'organize', 'read', 'redact', 'request-signatures', 'sign', 'sign-certificate', 'sign-request', 'unlock', 'workflow']);
  });
});

describe('the settings of every step', () => {
  const FREE = ['text', 'format', 'range', 'ranges', 'pages', 'color', 'password', 'repeat', 'owner'];
  it('say which values a setting with a fixed list can have', () => {
    for (const { manifest, defaults } of tools.values()) {
      if (!manifest.step) continue;
      const usual = { ...defaults, ...manifest.step.start };
      for (const [name, value] of Object.entries(usual)) {
        const list = manifest.step.choices?.[name];
        if (typeof value === 'string' && !FREE.includes(name)) expect(list, `${manifest.id} ${name}`).toContain(value);
      }
    }
  });
  it('are complete at the start, apart from what only the user knows', () => {
    const missing = [...tools.values()].filter(({ manifest }) => manifest.step).flatMap((next) => { const found = stepProblem(next, assumeSecrets(newStep(next), find), 'en'); return found ? [`${next.manifest.id}: ${found}`] : []; });
    expect(missing.sort()).toEqual(['delete: pick-pages', 'extract: pick-pages', 'watermark: write-text']);
  });
});

describe('checking', () => {
  it('finds a wrong order, a missing setting and an unknown tool', () => {
    expect(problems(step('merge'), step('compress'))).toEqual([null, null]);
    expect(problems(step('protect'), step('merge'))).toEqual(['password-missing', 'step-order']);
    expect(problems(assumeSecrets(step('protect'), find))).toEqual([null]);
    expect(problems({ ...step('merge'), tool: 'gone' })).toEqual(['step-unknown']);
    expect(problems(step('sign'))).toEqual(['step-unknown']);
  });
  it('reads the page numbers, but does not guess how long the files are', () => {
    const wrong = (pages: string) => problems(step('delete', {}, { pages }))[0];
    expect(['', 'x', '1-', '3-', '1, 5000'].map(wrong)).toEqual(['pick-pages', 'bad-range', 'cannot-remove-all', null, null]);
  });
});

describe('the jobs of a step', () => {
  it('runs a tool for one file once for each file', () => {
    const made = jobs('delete', [doc('a', 3), doc('b', 4)], {}, { pages: '2-' });
    expect(made.map(({ docs, plan }) => [docs[0]!.id, plan?.kind === 'assemble' && plan.outputs[0]!.pages.length])).toEqual([['a', 1], ['b', 1]]);
    expect(names(made)).toEqual(['a.pdf', 'b.pdf']);
  });
  it('turns all pages, or only some', () => {
    const turns = (pages: string) => { const [{ plan }] = jobs('rotate', [doc('a', 3)], {}, { pages, turn: 270 }) as [ReturnType<typeof jobs>[0]]; return plan?.kind === 'assemble' && plan.outputs[0]!.pages.map((page) => 'turn' in page && page.turn); };
    expect(turns('')).toEqual([270, 270, 270]);
    expect(turns('2')).toEqual([0, 270, 0]);
  });
  it('lets a file go on when there is nothing to do', () => {
    expect(jobs('merge', [doc('a', 3)])).toMatchObject([{ docs: [{ id: 'a' }], plan: null }]);
    expect(() => jobs('merge', [doc('a', 1, { kind: 'image' })])).toThrow(code('one-more-file'));
    expect(jobs('split', [doc('a', 1), doc('b', 2)]).map(({ plan }) => plan?.kind ?? null)).toEqual([null, 'assemble']);
  });
  it('stops when the file does not have the pages', () => expect(() => jobs('extract', [doc('a', 3)], {}, { pages: '9' })).toThrow(code('range-outside')));
});

describe('a saved workflow as a tool', () => {
  const workflow = (...steps: Step[]): Workflow => ({ id: 'x1', name: 'Month: end', steps });
  const plan = (saved: Workflow, docs: Doc[], options?: RunOptions) => { const logic = chainLogic(saved, find)!; return logic.plan({ docs, items: [], options: options ?? logic.defaults, outName: null, suffix: 'done', lang: 'en' }); };
  it('takes the files of its first step', () => {
    const { manifest } = chainLogic(workflow(step('scan'), step('ocr')), find)!;
    expect(manifest).toMatchObject({ id: 'workflow/x1', accepts: ['image'], camera: true, pageMode: 'order' });
    expect(chainLogic(workflow(step('word-to-pdf'), step('compress')), find)!.manifest).toMatchObject({ needsOffice: true, pageMode: 'show' });
  });
  it('asks for a password at each run', () => {
    const saved = workflow(step('merge'), step('protect'));
    expect(() => plan(saved, [doc('a', 1)])).toThrow(code('password-missing'));
    const done = plan(saved, [doc('a', 1)], { steps: { 1: step('protect', { password: 'k', repeat: 'k' }).options } });
    expect(done).toMatchObject({ kind: 'chain', archive: 'Month end.zip', steps: [{ tool: 'merge' }, { options: { password: 'k' } }] });
  });
  it('tries the first step with the real files', () => expect(() => plan(workflow(step('extract', {}, { pages: '7' })), [doc('a', 3)])).toThrow(code('range-outside')));
  it('is not there when a step is unknown', () => expect(chainLogic(workflow(step('merge'), { ...step('merge'), tool: 'gone' }), find)).toBeNull());
  it('shows each note once, and no lost password when the last step sets a new one', () => {
    const notes = [{ code: 'unprotected', detail: 'a' }, { code: 'already-small', detail: 'a' }, { code: 'already-small', detail: 'a' }] as const;
    expect(chainNotes([step('compress')], find, [...notes])).toHaveLength(2);
    expect(chainNotes([step('compress'), step('protect')], find, [...notes])).toEqual([notes[1]]);
  });
});

describe('making a workflow', () => {
  const run = (...actions: DraftAction[]) => actions.reduce(changeDraft, emptyDraft);
  const add = (id: string): DraftAction => ({ type: 'add', tool: tool(id) });
  const list = (draft: { steps: Step[]; at: number }) => `${draft.steps.map((item) => item.tool).join(' ')} @${draft.at}`;
  it('adds, moves and removes steps, and keeps the open step open', () => {
    expect(list(run(add('merge'), add('compress'), add('protect')))).toBe('merge compress protect @2');
    expect(list(run(add('merge'), add('compress'), { type: 'shift', at: 1, by: -1 }))).toBe('compress merge @0');
    expect(list(run(add('merge'), add('compress'), { type: 'shift', at: 0, by: 1 }))).toBe('compress merge @0');
    expect(list(run(add('merge'), { type: 'shift', at: 0, by: -1 }))).toBe('merge @0');
    expect(list(run(add('merge'), add('compress'), add('protect'), { type: 'remove', at: 0 }))).toBe('compress protect @1');
    expect(list(run(add('merge'), { type: 'remove', at: 0 }))).toBe(' @0');
  });
  it('changes only the open step', () => {
    const draft = run(add('delete'), add('rotate'), { type: 'turn', turn: 180 }, { type: 'open', at: 0 }, { type: 'pages', pages: '1' }, add('split'), { type: 'set', patch: { every: 3 } }, { type: 'name', name: 'N' });
    expect(draft).toMatchObject({ name: 'N', steps: [{ pages: '1', turn: 0 }, { pages: '', turn: 180 }, { options: { mode: 'every', every: 3 } }] });
    expect(draftOf({ id: 'q', name: 'N', steps: draft.steps })).toMatchObject({ id: 'q', at: 0 });
  });
  it('can be saved when it has steps without a problem and a name', () => {
    const why = (...actions: DraftAction[]) => { const draft = run(...actions); return draftProblem(draft, draftChecks(draft, find, 'en')); };
    expect(why({ type: 'name', name: 'N' })).toBe('step-missing');
    expect(why(add('delete'))).toBe('pick-pages');
    expect(why(add('merge'), { type: 'name', name: ' ' })).toBe('name-missing');
    expect(why(add('merge'), add('protect'), { type: 'name', name: 'N' })).toBeNull();
    const draft = run(add('protect'), { type: 'set', patch: { password: 'k' } }, { type: 'name', name: ` ${'n'.repeat(300)}` });
    expect(finishDraft(draft, 'z', find)).toMatchObject({ id: 'z', name: 'n'.repeat(200), steps: [{ options: { password: '' } }] });
  });
  it('offers only the tools that fit after the last step', () => {
    const offered = (...actions: DraftAction[]) => [...tools.values()].filter(({ manifest }) => fitsNext(run(...actions), manifest, find)).map(({ manifest }) => manifest.id).sort();
    expect(offered()).toHaveLength(27);
    expect(offered(add('pdf-to-images'))).toEqual(['images-to-pdf', 'merge', 'ocr', 'scan']);
    expect(offered(add('protect'))).toEqual([]);
    expect(offered(...Array.from({ length: 20 }, () => add('compress')))).toEqual([]);
  });
});

describe('the file of a workflow', () => {
  const picture = { asset: 'p9', src: 'data:image/png;base64,iVBORw0KGgo=', width: 20, height: 10 };
  const saved: Workflow = { id: 'x', name: '每月 / 报告', steps: [step('rotate', {}, { pages: '2-', turn: 180 }), step('watermark', { kind: 'picture', picture }), step('protect', { password: 'secret', repeat: 'secret', limit: true, owner: 'boss' })] };
  const text = writeWorkflow(saved, find);
  const change = (edit: (value: { steps: { tool: string; options: Record<string, unknown>; pages?: unknown; turn?: unknown }[] } & Record<string, unknown>) => void) => { const value = JSON.parse(text); edit(value); return JSON.stringify(value); };

  it('comes back as it was, without passwords', () => {
    expect(text).not.toMatch(/secret|boss/);
    const read = readWorkflow(text, find);
    expect(read).toEqual({ name: saved.name, steps: saved.steps.map((item, i) => (i === 1 ? { ...item, options: { ...item.options, picture: { ...picture, asset: 'picture' } } } : hideSecrets(item, find))) });
    expect(workflowFileName(saved.name)).toBe('每月 报告.workflow.json');
  });
  it('is not shown when this version cannot read it from the store', () => {
    const good: Workflow = { id: 'a', name: 'Step 10', steps: [step('merge')] };
    const values = [good, { ...good, id: 'b', name: 'step 2' }, { ...good, id: 'c', steps: [{ ...step('merge'), tool: 'shred' }] }, { ...good, id: 4 }, null];
    expect(byName(readStored(values, find)).map(({ id }) => id)).toEqual(['b', 'a']);
  });
  it('gets the usual value for a setting that is new, and loses a setting that is unknown', () => {
    const read = readWorkflow(change(({ steps }) => { delete steps[1]!.options.angle; steps[1]!.options.extra = 1; }), find);
    expect(read.steps[1]!.options).toMatchObject({ angle: 45 });
    expect(read.steps[1]!.options).not.toHaveProperty('extra');
  });
  it('refuses a tool that this version does not have', () => {
    expect(() => readWorkflow(change(({ steps }) => { steps[0]!.tool = 'shred'; }), find)).toThrow(code('step-unknown'));
    expect(() => readWorkflow(change(({ steps }) => { steps[0]!.tool = 'sign'; }), find)).toThrow(code('step-unknown'));
  });
  it.each<[string, Parameters<typeof change>[0]]>([
    ['format', (v) => { v.format = 'x'; }], ['version', (v) => { v.version = 2; }], ['no name', (v) => { v.name = ' '; }], ['no steps', (v) => { v.steps = []; }],
    ['too many steps', (v) => { v.steps = Array.from({ length: 21 }, () => v.steps[0]!); }], ['steps that are not steps', (v) => { v.steps = [null] as never; }],
    ['a turn between', (v) => { v.steps[0]!.turn = 45; }], ['pages that are not text', (v) => { v.steps[0]!.pages = 3; }],
    ['a value outside the list', (v) => { v.steps[1]!.options.font = 'x'; }], ['another type', (v) => { v.steps[1]!.options.size = '60'; }], ['no real number', (v) => { v.steps[1]!.options.size = 1e99; }],
    ['a color with more in it', (v) => { v.steps[1]!.options.color = '#ffffff;x'; }], ['a list where none belongs', (v) => { v.steps[1]!.options.text = ['a']; }], ['a very long text', (v) => { v.steps[1]!.options.text = 'a'.repeat(1001); }],
    ['a picture from the internet', (v) => { v.steps[1]!.options.picture = { ...picture, src: 'https://example.com/a.png' }; }], ['a picture with a script', (v) => { v.steps[1]!.options.picture = { ...picture, src: 'data:image/svg+xml;base64,AAAA' }; }],
    ['a picture without a size', (v) => { v.steps[1]!.options.picture = { ...picture, width: -1 }; }],
  ])('refuses %s', (_, edit) => expect(() => readWorkflow(change(edit), find)).toThrow(code('workflow-broken')));
  it.each(['', '{', 'null', '[]', '"x"'])('refuses the text %j', (wrong) => expect(() => readWorkflow(wrong, find)).toThrow(Problem));
});

it('only the last step adds its ending to the names', () => expect([suffixAt({ at: 1, of: 2 }, 'small'), suffixAt({ at: 2, of: 2 }, 'small')]).toEqual(['', 'small']));
