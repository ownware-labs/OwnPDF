import { describe, expect, it } from 'vitest';
import { openOptions, planOffice, saveOptions } from './officeOptions.ts';
import type { PlanInput } from './tool.ts';
import type { Doc, OfficeSettings } from './types.ts';

const doc = (id: string, name: string): Doc => ({ id, name, size: 1, kind: 'text', format: 'docx', pages: [{ width: 595, height: 842 }], guard: 'none', printable: true });
const input = (docs: Doc[], options: Partial<OfficeSettings> = {}, outName: string | null = null): PlanInput<Partial<OfficeSettings>> => ({ docs, items: [], options, outName, suffix: '', lang: 'en' });
const names = (plan: ReturnType<typeof planOffice>) => (plan.kind === 'office' ? plan.outputs.map((output) => [output.name, ...output.fileIds].join(' ')) : []);

describe('documents to PDF', () => {
  it('makes one PDF for each file, and never two with the same name', () => {
    expect(names(planOffice(input([doc('a', 'plan.docx'), doc('b', 'plan.odt'), doc('c', 'v1.2 final.rtf')])))).toEqual(['plan.pdf a', 'plan (2).pdf b', 'v1.2 final.pdf c']);
  });
  it('uses the name from the user for one new file', () => {
    expect(names(planOffice(input([doc('a', 'plan.docx')], {}, 'Offer')))).toEqual(['Offer.pdf a']);
    expect(names(planOffice(input([doc('a', 'plan.docx'), doc('b', 'x.txt')], {}, 'Offer'), true))).toEqual(['Offer.pdf a b']);
  });
  it('writes the settings in the words of LibreOffice', () => {
    const settings = JSON.parse(saveOptions({ bookmarks: true, sheets: 'sheet', notes: false, hiddenSlides: true })) as Record<string, { type: string; value: string }>;
    expect(Object.fromEntries(Object.entries(settings).map(([key, { value }]) => [key, value]))).toEqual({ ExportBookmarks: 'true', SinglePageSheets: 'true', ExportNotesPages: 'false', ExportHiddenSlides: 'true' });
  });
  it('tells LibreOffice the sign between the columns', () => {
    expect(openOptions(';')).toBe('59,34,76,1,Language=en-GB');
    expect(openOptions()).toBe('Language=en-GB');
  });
});
