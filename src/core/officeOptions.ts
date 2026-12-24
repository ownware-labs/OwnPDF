import { uniqueNames, withExtension } from './fileNames.ts';
import { defaultName, pdfName, type PlanInput } from './tool.ts';
import type { OfficeSettings, Plan } from './types.ts';

export const PLAIN_OFFICE: OfficeSettings = { bookmarks: true, sheets: 'print', notes: false, hiddenSlides: false };

/** One PDF for each file, or one for all of them. */
export function planOffice(input: PlanInput<Partial<OfficeSettings>>, join = false): Plan {
  const settings = { ...PLAIN_OFFICE, ...input.options };
  const { docs } = input;
  const outputs = join || docs.length === 1 ? [{ name: pdfName(input), fileIds: docs.map((doc) => doc.id) }] : (() => {
    const names = uniqueNames(docs.map((doc) => withExtension(defaultName([doc], input.suffix), 'pdf')));
    return docs.map((doc, i) => ({ name: names[i]!, fileIds: [doc.id] }));
  })();
  return { kind: 'office', outputs, settings: { bookmarks: settings.bookmarks, sheets: settings.sheets, notes: settings.notes, hiddenSlides: settings.hiddenSlides }, archive: 'PDF.zip' };
}

/** The settings in the form that the PDF export of LibreOffice reads. */
export function saveOptions(settings: OfficeSettings): string {
  const on = (value: boolean) => ({ type: 'boolean', value: String(value) });
  return JSON.stringify({
    ExportBookmarks: on(settings.bookmarks), SinglePageSheets: on(settings.sheets === 'sheet'),
    ExportNotesPages: on(settings.notes), ExportHiddenSlides: on(settings.hiddenSlides),
  });
}

/**
 * How LibreOffice must read a file. For CSV: the sign between the columns, the quote, 76 for UTF-8, and the first line.
 * Text files, web pages and CSV files name no paper size. The region gives them A4 and not US Letter.
 */
export const openOptions = (separator?: string): string => `${separator ? `${separator.charCodeAt(0)},34,76,1,` : ''}Language=en-GB`;
