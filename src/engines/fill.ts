import { PDFCheckBox, PDFDocument, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, type PDFField } from '@cantoo/pdf-lib';
import { Problem } from '../core/errors.ts';
import { fitSize, type Answer } from '../core/forms.ts';
import type { Plan } from '../core/types.ts';
import { flattenMarks } from './flatten.ts';
import { Fonts } from './fonts.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { checked, eachWhole } from './sources.ts';

/** Zero in a form means: the reader chooses the letter size. */
const fontSize = (field: PDFTextField): number => Number(/([\d.]+)\s+Tf/.exec(field.acroField.getDefaultAppearance() ?? '')?.[1] ?? 0);

async function answer(field: PDFField, value: Answer, fonts: Fonts): Promise<void> {
  if (field instanceof PDFTextField) {
    const text = String(value);
    const limit = field.getMaxLength();
    if (limit !== undefined && text.length > limit) throw new Problem('answer-long', field.getName());
    field.setText(text);
    const font = await fonts.single(text);
    const box = field.acroField.getWidgets()[0]?.getRectangle();
    if (box && field.isMultiline() && !fontSize(field)) field.setFontSize(fitSize(text, box, (part, size) => font.widthOfTextAtSize(part, size)));
    field.updateAppearances(font);
  } else if (field instanceof PDFCheckBox) {
    if (value) field.check();
    else field.uncheck();
  } else if (field instanceof PDFRadioGroup) {
    const option = field.getOptions()[Number(value)];
    if (option === undefined) field.clear();
    else field.select(option);
  } else if (field instanceof PDFDropdown) {
    const text = String(value);
    if (text) field.select(text);
    else field.clear();
    field.updateAppearances(await fonts.single(text));
  } else if (field instanceof PDFOptionList) {
    const lines = value as string[];
    if (lines.length) field.select(lines);
    else field.clear();
    field.updateAppearances(await fonts.single(field.getOptions().join('')));
  }
}

export function fillForms({ outputs }: Extract<Plan, { kind: 'fill' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachWhole(outputs, files, report, async (qpdf, path, output) => {
    const pdf = await PDFDocument.load(qpdf.read(path), { updateMetadata: false });
    const form = pdf.getForm();
    const fonts = new Fonts(pdf);
    for (const [name, value] of Object.entries(output.answers)) await answer(form.getField(name), value, fonts);
    const bytes = new Uint8Array(await pdf.save({ updateFieldAppearances: false }));
    if (!output.lock) return checked(output.name, bytes, pdf.getPageCount());
    qpdf.write('/filled.pdf', bytes);
    return checked(output.name, flattenMarks(qpdf, '/filled.pdf'), pdf.getPageCount());
  });
}
