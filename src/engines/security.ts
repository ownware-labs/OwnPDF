import { securityArgs } from '../core/qpdfArgs.ts';
import type { Plan } from '../core/types.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { OUT, checked, eachFile } from './sources.ts';
import { bytesOf } from './bytes.ts';

/** Sets or removes the password of each file. */
export function secure({ outputs, lock }: Extract<Plan, { kind: 'security' }>, files: JobFile[], report: JobReport): Promise<OutputFile[]> {
  return eachFile(outputs, files, report, async (qpdf, source, output, file) => {
    const original = await PdfiumDoc.open(await bytesOf(file.blob), file.password);
    const pages = original.pageCount;
    original.close();
    qpdf.run(securityArgs(source, lock, OUT));
    return checked(output.name, qpdf.read(OUT), pages, lock?.open ?? '');
  });
}
