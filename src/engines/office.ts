import hanUrl from '../../node_modules/@embedpdf/fonts-sc/fonts/NotoSansHans-Regular.otf?url';
import { readBook } from '../core/epub.ts';
import { Problem } from '../core/errors.ts';
import { hasPages } from '../core/fileKinds.ts';
import { baseName, withExtension } from '../core/fileNames.ts';
import { openOptions, saveOptions } from '../core/officeOptions.ts';
import { PACK_FOLDER } from '../core/officePack.ts';
import { wholeArgs } from '../core/qpdfArgs.ts';
import { asUtf8Page, csvSeparator, declaredCharset, decodeText } from '../core/textFile.ts';
import type { OfficeSettings, Plan } from '../core/types.ts';
import { bytesOf } from './bytes.ts';
import { imageToPdf } from './imagePdf.ts';
import { PdfiumDoc } from './pdfium.ts';
import type { JobFile, JobReport, OutputFile } from './protocol.ts';
import { openQpdf, type Qpdf } from './qpdf.ts';
import { appleContent, unpackAll } from './unpack.ts';
import { end, keep } from './workers.ts';

type Reply = { type: 'started' } | { type: 'converted'; bytes: ArrayBuffer } | { type: 'failed'; refused: boolean; detail: string };

const START_LIMIT = 90_000;

/** LibreOffice in its own worker. It starts at the first document and again after a crash. */
class Office {
  private worker: Worker | null = null;
  private readonly address: string;
  constructor(home: string) {
    this.address = new URL(`${PACK_FOLDER}worker.js`, home).href;
  }

  private ask(worker: Worker, message: object, moved: Transferable[], limit?: number): Promise<Reply> {
    return new Promise((resolve) => {
      const failed = (detail: string) => resolve({ type: 'failed', refused: false, detail });
      const timer = limit ? setTimeout(() => failed('no answer'), limit) : 0;
      worker.onmessage = (event: MessageEvent<Reply>) => { clearTimeout(timer); resolve(event.data); };
      worker.onerror = (event) => { clearTimeout(timer); failed(event.message); };
      worker.postMessage(message, moved);
    });
  }

  private async start(): Promise<Worker> {
    const worker = keep(new Worker(this.address));
    const font = await fetch(hanUrl);
    if (!font.ok) throw new Problem('job-failed', `font ${font.status}`);
    // Without this font, Chinese text would become empty boxes.
    const bytes = await font.arrayBuffer();
    const reply = await this.ask(worker, { type: 'start', fonts: [{ name: 'NotoSansHans-Regular.otf', bytes }] }, [bytes], START_LIMIT);
    if (reply.type === 'started') return worker;
    end(worker);
    throw new Problem('office-start', reply.type === 'failed' ? reply.detail : '');
  }

  async convert(bytes: Uint8Array<ArrayBuffer>, extension: string, open: string, save: string, original: string): Promise<Uint8Array<ArrayBuffer>> {
    this.worker ??= await this.start();
    const reply = await this.ask(this.worker, { type: 'convert', bytes: bytes.buffer, name: withExtension(baseName(original).replaceAll('/', ' ').slice(0, 80), extension), open, save }, [bytes.buffer]);
    if (reply.type === 'converted') return new Uint8Array(reply.bytes);
    if (reply.type === 'failed' && !reply.refused) this.end();
    throw new Problem('office-refused', original);
  }

  end(): void {
    if (this.worker) end(this.worker);
    this.worker = null;
  }
}

const utf8 = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text);

/** Makes a PDF from one file of any kind. */
async function toPdf(office: Office, qpdf: Qpdf, file: JobFile, settings: OfficeSettings): Promise<Uint8Array<ArrayBuffer>> {
  // A copy: the engine takes the memory with it.
  const bytes = new Uint8Array(await bytesOf(file.blob));
  const save = saveOptions(settings);
  const convert = (content: Uint8Array<ArrayBuffer>, extension: string, open = openOptions()) => office.convert(content, extension, open, save, file.name);
  switch (file.format) {
    case 'pdf':
      if (!file.password && !file.guarded) return bytes;
      qpdf.write('/locked.pdf', bytes);
      qpdf.run(wholeArgs({ path: '/locked.pdf', password: file.password }, '/open.pdf'));
      return qpdf.read('/open.pdf');
    case 'jpg': case 'png': case 'gif': case 'bmp': case 'webp': case 'tiff': return imageToPdf(bytes);
    case 'pages': case 'numbers': case 'key': return appleContent(bytes);
    // The mark at the start says "UTF-8".
    case 'txt': return convert(utf8(`\uFEFF${decodeText(bytes)}`), 'txt');
    case 'csv': {
      const text = decodeText(bytes);
      return convert(utf8(text), 'csv', openOptions(csvSeparator(text)));
    }
    case 'html': return convert(utf8(asUtf8Page(decodeText(bytes, declaredCharset(bytes)))), 'html');
    case 'epub': {
      const book = readBook(unpackAll(bytes));
      if ('problem' in book) throw new Problem(book.problem, file.name);
      return convert(utf8(asUtf8Page(book.html)), 'html');
    }
    case 'odt': case 'ods': case 'odp': return convert(bytes, bytes[0] === 0x3c ? `f${file.format}` : file.format);
    default: return convert(bytes, file.format);
  }
}

/** Opens a new PDF with a second engine, counts its pages and looks if there is anything on them. */
async function look(name: string, bytes: Uint8Array<ArrayBuffer>): Promise<{ pages: number; blank: boolean }> {
  const doc = await PdfiumDoc.open(bytes, '').catch(() => { throw new Problem('check-failed', name); });
  const facts = { pages: doc.pageCount, blank: doc.isBlank() };
  doc.close();
  if (!facts.pages) throw new Problem('check-failed', name);
  return facts;
}

export async function documentsToPdf(plan: Extract<Plan, { kind: 'office' }>, files: JobFile[], home: string, report: JobReport): Promise<OutputFile[]> {
  const office = new Office(home);
  const qpdf = await openQpdf();
  const total = plan.outputs.reduce((sum, output) => sum + output.fileIds.length, 0);
  const out: OutputFile[] = [];
  let done = 0;
  let refused: Problem | null = null;
  try {
    for (const { name, fileIds } of plan.outputs) {
      const parts: { bytes: Uint8Array<ArrayBuffer>; pages: number }[] = [];
      for (const id of fileIds) {
        report.progress(done, total);
        const file = files.find((entry) => entry.id === id)!;
        try {
          const bytes = await toPdf(office, qpdf, file, plan.settings);
          const { pages, blank } = await look(name, bytes);
          // LibreOffice opens some broken documents as empty ones.
          if (blank && !hasPages(file.kind)) report.note('office-blank', file.name);
          parts.push({ bytes, pages });
        } catch (error) {
          // One bad file must not stop a long list. A joined PDF without one of its parts would be wrong.
          if (!(error instanceof Problem) || error.code === 'office-start' || fileIds.length > 1 || total === 1) throw error;
          refused = error;
          report.note('office-refused', file.name);
        }
        done += 1;
      }
      if (!parts.length) continue;
      const pages = parts.reduce((sum, part) => sum + part.pages, 0);
      let bytes = parts[0]!.bytes;
      if (parts.length > 1) {
        parts.forEach((part, i) => qpdf.write(`/part-${i}.pdf`, part.bytes));
        qpdf.run(['--empty', '--pages', ...parts.flatMap((_, i) => [`/part-${i}.pdf`, '1-z']), '--', '/joined.pdf']);
        bytes = qpdf.read('/joined.pdf');
        if ((await look(name, bytes)).pages !== pages) throw new Problem('check-failed', name);
      }
      out.push({ name, blob: new Blob([bytes], { type: 'application/pdf' }), pages });
    }
  } finally {
    office.end();
  }
  if (!out.length && refused) throw refused;
  return out;
}
