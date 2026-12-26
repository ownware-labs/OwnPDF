import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
// The legacy build also works in browsers that lack the newest functions. The viewer must come second: it finds the library through a global.
import { EventBus, PDFFindController, PDFLinkService, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import 'pdfjs-dist/legacy/web/pdf_viewer.css';

const PRINT_SCALE = 200 / 72;
const files = new URL('vendor/pdfjs/', document.baseURI).href;

export interface ReaderEvents {
  page: (page: number, pages: number) => void;
  zoom: (zoom: number) => void;
  matches: (current: number, total: number) => void;
}

/** A viewer that never drew its first page waits for ever. Then the file closes after this time, in milliseconds. */
const CLOSE_LIMIT = 3000;

/** A pdf.js viewer inside a scrolling box. All its data files come from this app, never from the web. */
export class Reader {
  private readonly bus = new EventBus();
  private readonly links = new PDFLinkService({ eventBus: this.bus, externalLinkTarget: 2 });
  private readonly finder = new PDFFindController({ eventBus: this.bus, linkService: this.links });
  private readonly viewer: PDFViewer;
  private readonly task: pdfjs.PDFDocumentLoadingTask;
  private readonly worker = new PdfWorker();
  private query = '';
  private closed = false;
  readonly ready: Promise<pdfjs.PDFDocumentProxy>;

  constructor(box: HTMLDivElement, data: ArrayBuffer, password: string, events: ReaderEvents) {
    this.viewer = new PDFViewer({ container: box, eventBus: this.bus, linkService: this.links, findController: this.finder, annotationEditorMode: -1, annotationMode: 1 });
    this.links.setViewer(this.viewer);
    this.bus.on('pagesinit', () => {
      // The box is gone then, and the viewer cannot scroll in it.
      if (this.closed) return;
      this.viewer.currentScaleValue = 'auto';
      events.page(1, this.viewer.pagesCount);
    });
    this.bus.on('pagechanging', (event: { pageNumber: number }) => events.page(event.pageNumber, this.viewer.pagesCount));
    this.bus.on('scalechanging', (event: { scale: number }) => events.zoom(event.scale));
    const found = (event: { matchesCount: { current: number; total: number } }) => events.matches(event.matchesCount.current, event.matchesCount.total);
    this.bus.on('updatefindmatchescount', found);
    this.bus.on('updatefindcontrolstate', found);
    this.task = pdfjs.getDocument({
      data, password, worker: pdfjs.PDFWorker.create({ port: this.worker }),
      cMapUrl: `${files}cmaps/`, cMapPacked: true, standardFontDataUrl: `${files}standard_fonts/`, wasmUrl: `${files}wasm/`, iccUrl: `${files}iccs/`,
    });
    this.ready = this.task.promise.then((pdf) => {
      if (this.closed) return pdf;
      this.viewer.setDocument(pdf);
      this.links.setDocument(pdf, null);
      return pdf;
    });
  }

  goTo(page: number): void {
    if (!Number.isInteger(page) || page < 1 || page > this.viewer.pagesCount) return;
    // The last search still waits to scroll to its match when that page has no text yet. It must not pull the reader back.
    this.finder._scrollMatches = false;
    this.viewer.currentPageNumber = page;
  }
  step(by: -1 | 1): void { this.goTo(this.viewer.currentPageNumber + by); }
  zoom(by: -1 | 1): void { if (by > 0) this.viewer.increaseScale(); else this.viewer.decreaseScale(); }
  fitWidth(): void { this.viewer.currentScaleValue = 'page-width'; }
  turn(): void { this.viewer.pagesRotation = (this.viewer.pagesRotation + 90) % 360; }

  find(text: string): void {
    this.query = text;
    this.dispatchFind('', false);
  }
  findAgain(backwards: boolean): void { this.dispatchFind('again', backwards); }
  private dispatchFind(type: string, findPrevious: boolean): void {
    this.bus.dispatch('find', { source: this, type, query: this.query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious, matchDiacritics: false });
  }

  /** Draws each page as a picture for the print dialog. */
  async pictures(progress: (page: number) => void, signal: AbortSignal): Promise<{ url: string; width: number; height: number }[]> {
    const pdf = await this.ready;
    const out: { url: string; width: number; height: number }[] = [];
    for (let number = 1; number <= pdf.numPages && !signal.aborted; number += 1) {
      progress(number);
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: PRINT_SCALE });
      const canvas = new OffscreenCanvas(Math.round(viewport.width), Math.round(viewport.height));
      await page.render({ canvas: null, canvasContext: canvas.getContext('2d') as unknown as CanvasRenderingContext2D, viewport, intent: 'print' }).promise;
      const url = URL.createObjectURL(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
      out.push({ url, width: viewport.width / PRINT_SCALE, height: viewport.height / PRINT_SCALE });
    }
    return out;
  }

  /** The viewer asks for all pages at once and reports each one that a closed file cannot give. So it may finish this first. */
  close(): void {
    this.closed = true;
    const loading: Promise<unknown> = this.viewer.pagesPromise ?? Promise.resolve();
    const limit = new Promise((done) => { setTimeout(done, CLOSE_LIMIT); });
    void Promise.race([loading, limit]).catch(() => {}).then(() => this.task.destroy()).finally(() => this.worker.terminate());
  }
}
